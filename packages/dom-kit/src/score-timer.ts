import type { GameEvent } from "@h5-games/contract";

export type ScoreTimerPhase = "idle" | "playing" | "paused" | "ended";

export interface ScoreTimerSnapshot {
  readonly phase: ScoreTimerPhase;
  readonly score: number;
  readonly combo: number;
  readonly elapsedMs: number;
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly progress: number;
}

export interface DomScoreTimerOptions {
  readonly durationSec: number;
  readonly tickIntervalMs?: number;
  readonly progressEmitIntervalMs?: number;
  readonly maxScore?: number;
  readonly minFinishDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onTick?: (snapshot: ScoreTimerSnapshot) => void;
  readonly onFinish?: (snapshot: ScoreTimerSnapshot) => void;
}

const DEFAULT_TICK_MS = 100;
const DEFAULT_PROGRESS_EMIT_MS = 200;
const DEFAULT_MAX_SCORE = 2000;
const DEFAULT_MIN_FINISH_DURATION_MS = 1600;

export class DomScoreTimer {
  private readonly totalMs: number;
  private readonly tickIntervalMs: number;
  private readonly progressEmitIntervalMs: number;
  private readonly maxScore: number;
  private readonly minFinishDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onTick?: (snapshot: ScoreTimerSnapshot) => void;
  private readonly onFinish?: (snapshot: ScoreTimerSnapshot) => void;

  private phase: ScoreTimerPhase = "idle";
  private score = 0;
  private combo = 0;
  private elapsedMs = 0;
  private sinceProgressEmitMs = 0;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;

  constructor(options: DomScoreTimerOptions) {
    this.totalMs = Math.max(1000, Math.round(options.durationSec * 1000));
    this.tickIntervalMs = Math.max(16, Math.round(options.tickIntervalMs ?? DEFAULT_TICK_MS));
    this.progressEmitIntervalMs = Math.max(
      this.tickIntervalMs,
      Math.round(options.progressEmitIntervalMs ?? DEFAULT_PROGRESS_EMIT_MS),
    );
    this.maxScore = Math.max(1, Math.round(options.maxScore ?? DEFAULT_MAX_SCORE));
    this.minFinishDurationMs = Math.max(
      0,
      Math.round(options.minFinishDurationMs ?? DEFAULT_MIN_FINISH_DURATION_MS),
    );
    this.onEmit = options.onEmit;
    this.onTick = options.onTick;
    this.onFinish = options.onFinish;
  }

  getSnapshot(): ScoreTimerSnapshot {
    const clampedElapsed = Math.min(this.totalMs, this.elapsedMs);
    const remainingMs = Math.max(0, this.totalMs - clampedElapsed);
    return {
      phase: this.phase,
      score: this.score,
      combo: this.combo,
      elapsedMs: clampedElapsed,
      remainingMs,
      totalMs: this.totalMs,
      progress: this.totalMs > 0 ? Math.min(1, clampedElapsed / this.totalMs) : 1,
    };
  }

  start(): void {
    if (this.destroyed) {
      return;
    }
    this.stopInterval();
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.sinceProgressEmitMs = 0;

    this.onEmit({
      kind: "progress",
      remainingMs: this.totalMs,
      elapsedMs: 0,
      progress: 0,
    });
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.startInterval();
    this.onTick?.(this.getSnapshot());
  }

  pause(): void {
    if (this.phase !== "playing") {
      return;
    }
    this.phase = "paused";
    this.stopInterval();
  }

  resume(): void {
    if (this.destroyed || this.phase !== "paused") {
      return;
    }
    this.phase = "playing";
    this.startInterval();
  }

  reset(): void {
    this.stopInterval();
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.sinceProgressEmitMs = 0;
    this.onTick?.(this.getSnapshot());
  }

  stop(): void {
    this.stopInterval();
  }

  destroy(): void {
    this.destroyed = true;
    this.stopInterval();
  }

  addScore(delta: number, nextCombo?: number): number {
    if (this.phase !== "playing" || !Number.isFinite(delta)) {
      return 0;
    }
    const previous = this.score;
    const clamped = Math.max(
      0,
      Math.min(this.maxScore, Math.round(this.score + delta)),
    );
    const applied = clamped - previous;
    this.score = clamped;
    if (nextCombo !== undefined) {
      this.combo = Math.max(0, Math.floor(nextCombo));
    }
    this.onEmit({
      kind: "score",
      score: this.score,
      delta: applied,
      combo: this.combo,
    });
    return applied;
  }

  resetCombo(): void {
    this.combo = 0;
  }

  tick(deltaMs: number): void {
    if (this.destroyed || this.phase !== "playing" || deltaMs <= 0) {
      return;
    }
    this.elapsedMs = Math.min(this.totalMs, this.elapsedMs + deltaMs);
    this.sinceProgressEmitMs += deltaMs;

    if (this.elapsedMs >= this.totalMs) {
      this.finishRound();
      return;
    }

    if (this.sinceProgressEmitMs >= this.progressEmitIntervalMs) {
      this.sinceProgressEmitMs = 0;
      const snap = this.getSnapshot();
      this.onEmit({
        kind: "progress",
        remainingMs: snap.remainingMs,
        elapsedMs: snap.elapsedMs,
        progress: snap.progress,
      });
    }
    this.onTick?.(this.getSnapshot());
  }

  finishEarly(metrics?: Readonly<Record<string, number>>): void {
    if (this.destroyed || this.phase !== "playing") {
      return;
    }
    this.finishRound(metrics);
  }

  private finishRound(metrics?: Readonly<Record<string, number>>): void {
    this.stopInterval();
    this.phase = "ended";
    const safeDurationMs = Math.max(
      Math.min(this.totalMs, this.minFinishDurationMs),
      Math.min(this.totalMs, this.elapsedMs),
    );
    const snap = this.getSnapshot();
    this.onEmit({
      kind: "progress",
      remainingMs: 0,
      elapsedMs: this.totalMs,
      progress: 1,
    });
    this.onEmit({
      kind: "finish",
      score: this.score,
      durationMs: safeDurationMs,
      ...(metrics ? { metrics } : {}),
    });
    this.onTick?.(snap);
    this.onFinish?.(snap);
  }

  private startInterval(): void {
    if (this.intervalHandle !== null) {
      return;
    }
    this.intervalHandle = setInterval(() => {
      this.tick(this.tickIntervalMs);
    }, this.tickIntervalMs);
  }

  private stopInterval(): void {
    if (this.intervalHandle !== null) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }
}

export function createScoreTimer(options: DomScoreTimerOptions): DomScoreTimer {
  return new DomScoreTimer(options);
}
