import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
  type ScoreTimerSnapshot,
} from "@h5-games/dom-kit";

const MAX_PLAUSIBLE_SCORE = 2000;
const TICK_MS = 100;
const MIN_DURATION_MS = 5000;
const FEEDBACK_TTL_MS = 220;
const ROW_COUNT = 5;
const LANE_COUNT = 4;

function mapTimerPhaseToKind(phase: ScoreTimerPhase): PianoTilesState["kind"] {
  if (phase === "idle") {
    return "idle";
  }
  if (phase === "ended") {
    return "finished";
  }
  return "running";
}

export interface PianoTilesState {
  readonly kind: "idle" | "running" | "finished";
  readonly rows: readonly number[];
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly hits: number;
  readonly mistakes: number;
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly lastFeedback:
    | { readonly kind: "hit"; readonly lane: number; readonly bonus: boolean; readonly seq: number }
    | { readonly kind: "wrong"; readonly lane: number; readonly seq: number }
    | null;
}

export interface PianoTilesControllerOptions {
  readonly durationSec?: number;
  readonly pointsPerTile?: number;
  readonly wrongTilePenalty?: number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: PianoTilesState) => void;
}

export class PianoTilesController {
  private readonly pointsPerTile: number;
  private readonly wrongTilePenalty: number;
  private readonly onStateChange: ((state: PianoTilesState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private rows: number[] = [];
  private maxCombo = 0;
  private hits = 0;
  private mistakes = 0;
  private lastFeedback: PianoTilesState["lastFeedback"] = null;
  private feedbackTtlMs = 0;
  private state: PianoTilesState;
  private feedbackSeq = 0;
  private rng = 20260412;

  constructor(options: PianoTilesControllerOptions) {
    const durationSec = Math.max(5, options.durationSec ?? 20);
    this.pointsPerTile = Math.max(5, Math.min(20, options.pointsPerTile ?? 10));
    this.wrongTilePenalty = Math.max(
      5,
      Math.min(20, options.wrongTilePenalty ?? 10),
    );
    this.onStateChange = options.onStateChange;
    this.rows = this.createInitialRows();
    this.timer = createScoreTimer({
      durationSec,
      minDurationMs: MIN_DURATION_MS,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_PLAUSIBLE_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      onTick: (snap, deltaMs) => {
        if (deltaMs > 0 && this.feedbackTtlMs > 0) {
          this.feedbackTtlMs -= deltaMs;
          if (this.feedbackTtlMs <= 0) {
            this.feedbackTtlMs = 0;
            this.lastFeedback = null;
          }
        }
        if (snap.phase === "ended") {
          this.feedbackTtlMs = 0;
          this.lastFeedback = null;
        }
        this.syncStateFromSnapshot(snap);
      },
      getFinishMetrics: () => ({
        hits: this.hits,
        mistakes: this.mistakes,
        maxCombo: this.maxCombo,
      }),
    });
    this.state = this.buildState(this.timer.getSnapshot());
  }

  getState(): PianoTilesState {
    return this.state;
  }

  isActive(): boolean {
    return (
      !this.timer.isDestroyed && this.timer.getSnapshot().phase === "playing"
    );
  }

  start(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.rows = this.createInitialRows();
    this.maxCombo = 0;
    this.hits = 0;
    this.mistakes = 0;
    this.lastFeedback = null;
    this.feedbackTtlMs = 0;
    this.timer.start();
  }

  pause(): void {
    this.timer.pause();
  }

  resume(): void {
    this.timer.resume();
  }

  reset(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.rows = this.createInitialRows();
    this.maxCombo = 0;
    this.hits = 0;
    this.mistakes = 0;
    this.lastFeedback = null;
    this.feedbackTtlMs = 0;
    this.timer.reset();
  }

  tapLane(lane: number): "hit" | "wrong" | "ignored" {
    if (!this.timer.syncClock() || lane < 0 || lane >= LANE_COUNT) {
      return "ignored";
    }
    const targetLane = this.rows[ROW_COUNT - 1];
    this.feedbackSeq += 1;

    if (lane === targetLane) {
      const nextCombo = this.timer.getSnapshot().combo + 1;
      const isStreakBonus = nextCombo % 5 === 0;
      const rawDelta = this.pointsPerTile + (isStreakBonus ? 5 : 0);
      this.rows = [
        this.nextLane(this.rows[0]),
        ...this.rows.slice(0, ROW_COUNT - 1),
      ];
      this.maxCombo = Math.max(this.maxCombo, nextCombo);
      this.hits += 1;
      this.lastFeedback = {
        kind: "hit",
        lane,
        bonus: isStreakBonus,
        seq: this.feedbackSeq,
      };
      this.feedbackTtlMs = FEEDBACK_TTL_MS;

      this.timer.addScore(rawDelta, nextCombo, { syncClock: false });
      this.syncStateFromSnapshot(this.timer.getSnapshot());
      return "hit";
    }

    // Wrong white-tile tap: deduct penalty (floor 0), reset combo, keep game running
    this.mistakes += 1;
    this.lastFeedback = {
      kind: "wrong",
      lane,
      seq: this.feedbackSeq,
    };
    this.feedbackTtlMs = FEEDBACK_TTL_MS;

    this.timer.addScore(-this.wrongTilePenalty, 0, { syncClock: false });
    this.syncStateFromSnapshot(this.timer.getSnapshot());
    return "wrong";
  }

  destroy(): void {
    this.timer.destroy();
  }

  private createInitialRows(): number[] {
    const rows: number[] = [];
    let prev: number | undefined;
    for (let i = 0; i < ROW_COUNT; i += 1) {
      const lane = this.nextLane(prev);
      rows.push(lane);
      prev = lane;
    }
    return rows;
  }

  private nextLane(avoid?: number): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    let lane = (this.rng >>> 24) % LANE_COUNT;
    if (avoid !== undefined && lane === avoid) {
      lane = (lane + 1 + ((this.rng >>> 20) % (LANE_COUNT - 1))) % LANE_COUNT;
    }
    return lane;
  }

  private buildState(snap: ScoreTimerSnapshot): PianoTilesState {
    return {
      kind: mapTimerPhaseToKind(snap.phase),
      rows: this.rows,
      score: snap.score,
      combo: snap.combo,
      maxCombo: this.maxCombo,
      hits: this.hits,
      mistakes: this.mistakes,
      remainingMs: snap.phase === "ended" ? 0 : snap.remainingMs,
      totalMs: snap.totalMs,
      lastFeedback: this.lastFeedback,
    };
  }

  private syncStateFromSnapshot(snap: ScoreTimerSnapshot): void {
    this.setState(this.buildState(snap));
  }

  private setState(next: PianoTilesState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
