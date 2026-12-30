import type { GameEvent } from "@h5-games/contract";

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
const HOLE_COUNT = 9;

export interface WhackMoleControllerOptions {
  readonly durationSec?: number;
  readonly molePoints?: number;
  readonly goldenPoints?: number;
  readonly hazardPenalty?: number;
  readonly spawnIntervalMs?: number;
  readonly rng?: () => number;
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
  private readonly totalDurationMs: number;
  private readonly molePoints: number;
  private readonly goldenPoints: number;
  private readonly hazardPenalty: number;
  private readonly spawnIntervalMs: number;
  private readonly rng: () => number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: WhackMoleState) => void) | undefined;

  private status: WhackMoleState["status"] = "idle";
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private hits = 0;
  private elapsedMs = 0;
  private spawnAccumMs = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private holes: InternalHole[] = Array.from({ length: HOLE_COUNT }, () => ({
    moleKind: null,
    ttlMs: 0,
    hitFeedback: null,
    feedbackTtlMs: 0,
  }));

  constructor(options: WhackMoleControllerOptions) {
    this.totalDurationMs = Math.max(5000, Math.round((options.durationSec ?? 20) * 1000));
    this.molePoints = options.molePoints ?? 10;
    this.goldenPoints = options.goldenPoints ?? 25;
    this.hazardPenalty = options.hazardPenalty ?? 15;
    this.spawnIntervalMs = options.spawnIntervalMs ?? 650;
    this.rng = options.rng ?? Math.random;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): WhackMoleState {
    return {
      status: this.status,
      score: this.score,
      combo: this.combo,
      remainingMs: Math.max(0, this.totalDurationMs - this.elapsedMs),
      holes: this.holes.map((h, index) => ({
        index,
        moleKind: h.moleKind,
        hitFeedback: h.hitFeedback,
      })),
    };
  }

  start(): void {
    this.clearTimer();
    this.status = "running";
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hits = 0;
    this.elapsedMs = 0;
    this.spawnAccumMs = 0;
    for (const h of this.holes) {
      h.moleKind = null;
      h.ttlMs = 0;
      h.hitFeedback = null;
      h.feedbackTtlMs = 0;
    }
    this.spawnRandomMole();
    this.emitProgress();
    this.notify();
    this.tickTimer = setInterval(() => this.step(TICK_MS), TICK_MS);
  }

  pause(): void {
    if (this.status === "running") {
      this.status = "paused";
      this.notify();
    }
  }

  resume(): void {
    if (this.status === "paused") {
      this.status = "running";
      this.notify();
    }
  }

  reset(): void {
    this.clearTimer();
    this.status = "idle";
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.spawnAccumMs = 0;
    for (const h of this.holes) {
      h.moleKind = null;
      h.ttlMs = 0;
      h.hitFeedback = null;
      h.feedbackTtlMs = 0;
    }
    this.notify();
  }

  destroy(): void {
    this.clearTimer();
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
    if (this.status !== "running") {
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
    if (kind === "normal") {
      rawDelta = this.molePoints;
      this.combo += 1;
      this.hits += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
    } else if (kind === "golden") {
      rawDelta = this.goldenPoints;
      this.combo += 1;
      this.hits += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
    } else {
      rawDelta = -this.hazardPenalty;
      this.combo = 0;
    }

    const prevScore = this.score;
    this.score = Math.max(0, Math.min(MAX_SCORE, prevScore + rawDelta));
    const appliedDelta = this.score - prevScore;
    hole.hitFeedback =
      rawDelta > 0 ? `+${rawDelta}` : `${rawDelta}`;
    hole.feedbackTtlMs = 450;

    this.onEmit({
      kind: "score",
      score: this.score,
      delta: appliedDelta,
      combo: this.combo,
    });
    this.notify();
    return rawDelta;
  }

  private step(dtMs: number): void {
    if (this.status !== "running") {
      return;
    }
    this.elapsedMs = Math.min(this.totalDurationMs, this.elapsedMs + dtMs);
    this.spawnAccumMs += dtMs;

    for (const hole of this.holes) {
      if (hole.moleKind !== null) {
        hole.ttlMs -= dtMs;
        if (hole.ttlMs <= 0) {
          hole.moleKind = null;
          hole.ttlMs = 0;
        }
      }
      if (hole.feedbackTtlMs > 0) {
        hole.feedbackTtlMs -= dtMs;
        if (hole.feedbackTtlMs <= 0) {
          hole.hitFeedback = null;
          hole.feedbackTtlMs = 0;
        }
      }
    }

    if (this.spawnAccumMs >= this.spawnIntervalMs) {
      this.spawnAccumMs -= this.spawnIntervalMs;
      this.spawnRandomMole();
    }

    this.emitProgress();

    if (this.elapsedMs >= this.totalDurationMs) {
      this.clearTimer();
      this.status = "finished";
      for (const h of this.holes) {
        h.moleKind = null;
        h.ttlMs = 0;
      }
      this.notify();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: this.elapsedMs,
        metrics: {
          hits: this.hits,
          maxCombo: this.maxCombo,
        },
      });
      return;
    }

    this.notify();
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

  private emitProgress(): void {
    const remainingMs = Math.max(0, this.totalDurationMs - this.elapsedMs);
    this.onEmit({
      kind: "progress",
      remainingMs,
      elapsedMs: this.elapsedMs,
      progress: Math.min(1, this.elapsedMs / this.totalDurationMs),
    });
  }

  private clearTimer(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
