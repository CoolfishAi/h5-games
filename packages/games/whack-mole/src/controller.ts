import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

export type MoleKind = "normal" | "golden" | "hazard";

export interface HoleSnapshot {
  readonly index: number;
  readonly moleKind: MoleKind | null;
  readonly hitFeedback: string | null;
}

export interface WhackMoleState {
  readonly status: "idle" | "running" | "paused" | "finished";
  readonly score: number;
  readonly combo: number;
  readonly remainingMs: number;
  readonly holes: readonly HoleSnapshot[];
}

const MAX_SCORE = 2000;
const TICK_MS = 100;
const MIN_DURATION_MS = 5000;
const HOLE_COUNT = 9;

function mapTimerPhaseToStatus(
  phase: ScoreTimerPhase,
): WhackMoleState["status"] {
  if (phase === "idle") {
    return "idle";
  }
  if (phase === "paused") {
    return "paused";
  }
  if (phase === "ended") {
    return "finished";
  }
  return "running";
}

export interface WhackMoleControllerOptions {
  readonly durationSec?: number;
  readonly molePoints?: number;
  readonly goldenPoints?: number;
  readonly hazardPenalty?: number;
  readonly spawnIntervalMs?: number;
  readonly rng?: () => number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: WhackMoleState) => void;
}

interface InternalHole {
  moleKind: MoleKind | null;
  ttlMs: number;
  hitFeedback: string | null;
  feedbackTtlMs: number;
}

export class WhackMoleController {
  private readonly molePoints: number;
  private readonly goldenPoints: number;
  private readonly hazardPenalty: number;
  private readonly spawnIntervalMs: number;
  private readonly rng: () => number;
  private readonly onStateChange: ((state: WhackMoleState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private maxCombo = 0;
  private hits = 0;
  private spawnAccumMs = 0;
  private holes: InternalHole[] = Array.from({ length: HOLE_COUNT }, () => ({
    moleKind: null,
    ttlMs: 0,
    hitFeedback: null,
    feedbackTtlMs: 0,
  }));

  constructor(options: WhackMoleControllerOptions) {
    this.molePoints = options.molePoints ?? 10;
    this.goldenPoints = options.goldenPoints ?? 25;
    this.hazardPenalty = options.hazardPenalty ?? 15;
    this.spawnIntervalMs = options.spawnIntervalMs ?? 650;
    this.rng = options.rng ?? Math.random;
    this.onStateChange = options.onStateChange;
    this.timer = createScoreTimer({
      durationSec: options.durationSec ?? 20,
      minDurationMs: MIN_DURATION_MS,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      onTick: (snap, deltaMs) => {
        if (snap.phase === "ended") {
          for (const h of this.holes) {
            h.moleKind = null;
            h.ttlMs = 0;
          }
          this.notify();
          return;
        }
        if (deltaMs > 0 && snap.phase === "playing") {
          this.spawnAccumMs += deltaMs;
          for (const hole of this.holes) {
            if (hole.moleKind !== null) {
              hole.ttlMs -= deltaMs;
              if (hole.ttlMs <= 0) {
                hole.moleKind = null;
                hole.ttlMs = 0;
              }
            }
            if (hole.feedbackTtlMs > 0) {
              hole.feedbackTtlMs -= deltaMs;
              if (hole.feedbackTtlMs <= 0) {
                hole.hitFeedback = null;
                hole.feedbackTtlMs = 0;
              }
            }
          }
          if (this.spawnAccumMs >= this.spawnIntervalMs) {
            this.spawnAccumMs -= this.spawnIntervalMs;
            if (this.spawnAccumMs >= this.spawnIntervalMs) {
              this.spawnAccumMs = 0;
            }
            this.spawnRandomMole();
          }
        }
        this.notify();
      },
      getFinishMetrics: () => ({
        hits: this.hits,
        maxCombo: this.maxCombo,
      }),
    });
  }

  getState(): WhackMoleState {
    const snap = this.timer.getSnapshot();
    return {
      status: mapTimerPhaseToStatus(snap.phase),
      score: snap.score,
      combo: snap.combo,
      remainingMs: snap.remainingMs,
      holes: this.holes.map((h, index) => ({
        index,
        moleKind: h.moleKind,
        hitFeedback: h.hitFeedback,
      })),
    };
  }

  start(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.maxCombo = 0;
    this.hits = 0;
    this.spawnAccumMs = 0;
    for (const h of this.holes) {
      h.moleKind = null;
      h.ttlMs = 0;
      h.hitFeedback = null;
      h.feedbackTtlMs = 0;
    }
    this.spawnRandomMole();
    this.timer.start();
  }

  pause(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    const before = this.timer.getSnapshot().phase;
    this.timer.pause();
    if (this.timer.getSnapshot().phase !== before) {
      this.notify();
    }
  }

  resume(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    const before = this.timer.getSnapshot().phase;
    this.timer.resume();
    if (this.timer.getSnapshot().phase !== before) {
      this.notify();
    }
  }

  reset(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.maxCombo = 0;
    this.hits = 0;
    this.spawnAccumMs = 0;
    for (const h of this.holes) {
      h.moleKind = null;
      h.ttlMs = 0;
      h.hitFeedback = null;
      h.feedbackTtlMs = 0;
    }
    this.timer.reset();
  }

  destroy(): void {
    this.timer.destroy();
  }

  forceSpawnForTest(holeIndex: number, kind: MoleKind): void {
    const hole = this.holes[holeIndex];
    if (!hole) {
      return;
    }
    hole.moleKind = kind;
    hole.ttlMs = 1800;
    hole.hitFeedback = null;
    hole.feedbackTtlMs = 0;
    this.notify();
  }

  whackHole(holeIndex: number): number {
    if (!this.timer.syncClock()) {
      return 0;
    }
    const hole = this.holes[holeIndex];
    if (!hole || hole.moleKind === null) {
      return 0;
    }

    const kind = hole.moleKind;
    hole.moleKind = null;
    hole.ttlMs = 0;

    let rawDelta = 0;
    let nextCombo = this.timer.getSnapshot().combo;
    if (kind === "normal") {
      rawDelta = this.molePoints;
      nextCombo += 1;
      this.hits += 1;
      this.maxCombo = Math.max(this.maxCombo, nextCombo);
    } else if (kind === "golden") {
      rawDelta = this.goldenPoints;
      nextCombo += 1;
      this.hits += 1;
      this.maxCombo = Math.max(this.maxCombo, nextCombo);
    } else {
      rawDelta = -this.hazardPenalty;
      nextCombo = 0;
    }

    hole.hitFeedback = rawDelta > 0 ? `+${rawDelta}` : `${rawDelta}`;
    hole.feedbackTtlMs = 450;

    this.timer.addScore(rawDelta, nextCombo, { syncClock: false });
    this.notify();
    return rawDelta;
  }

  private spawnRandomMole(): void {
    const emptyIndices: number[] = [];
    for (let i = 0; i < this.holes.length; i += 1) {
      if (this.holes[i]!.moleKind === null) {
        emptyIndices.push(i);
      }
    }
    if (emptyIndices.length === 0) {
      return;
    }
    const chosen =
      emptyIndices[Math.floor(this.rng() * emptyIndices.length)] ?? emptyIndices[0]!;
    const roll = this.rng();
    const kind: MoleKind =
      roll < 0.2 ? "golden" : roll < 0.36 ? "hazard" : "normal";
    const hole = this.holes[chosen]!;
    hole.moleKind = kind;
    hole.ttlMs = kind === "golden" ? 950 : 1250;
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
