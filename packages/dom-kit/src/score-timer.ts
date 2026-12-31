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
  readonly minDurationMs?: number;
  readonly tickIntervalMs?: number;
  readonly progressEmitIntervalMs?: number;
  readonly maxScore?: number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onTick?: (snapshot: ScoreTimerSnapshot, deltaMs: number) => void;
  readonly onFinish?: (snapshot: ScoreTimerSnapshot) => void;
  readonly getFinishMetrics?: () => Readonly<Record<string, number>> | undefined;
}

const DEFAULT_MIN_DURATION_MS = 1000;
const DEFAULT_TICK_MS = 100;
const DEFAULT_PROGRESS_EMIT_MS = 200;
const DEFAULT_MAX_SCORE = 2000;

export class DomScoreTimer {
  private readonly totalMs: number;
  private readonly tickIntervalMs: number;
  private readonly progressEmitIntervalMs: number;
  private readonly maxScore: number;
  private readonly now: () => number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onTick?: (snapshot: ScoreTimerSnapshot, deltaMs: number) => void;
  private readonly onFinish?: (snapshot: ScoreTimerSnapshot) => void;
  private readonly getFinishMetrics?: () => Readonly<Record<string, number>> | undefined;

  private phase: ScoreTimerPhase = "idle";
  private score = 0;
  private combo = 0;
  private elapsedMs = 0;
  private sinceProgressEmitMs = 0;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private lastIntervalWallMs: number | null = null;
  private destroyed = false;

  constructor(options: DomScoreTimerOptions) {
    const minDurationMs = Math.max(
      1,
      Math.round(options.minDurationMs ?? DEFAULT_MIN_DURATION_MS),
    );
    this.totalMs = Math.max(minDurationMs, Math.round(options.durationSec * 1000));
    this.tickIntervalMs = Math.max(16, Math.round(options.tickIntervalMs ?? DEFAULT_TICK_MS));
    this.progressEmitIntervalMs = Math.max(
      this.tickIntervalMs,
      Math.round(options.progressEmitIntervalMs ?? DEFAULT_PROGRESS_EMIT_MS),
    );
    this.maxScore = Math.max(1, Math.round(options.maxScore ?? DEFAULT_MAX_SCORE));
    this.now = options.now ?? (() => Date.now());
    this.onEmit = options.onEmit;
    this.onTick = options.onTick;
    this.onFinish = options.onFinish;
    this.getFinishMetrics = options.getFinishMetrics;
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
    if (this.destroyed || this.phase !== "playing") {
      return;
    }
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    if (this.destroyed || this.phase !== "playing") {
      return;
    }
    this.startInterval();
    this.onTick?.(this.getSnapshot(), 0);
  }

  pause(): void {
    if (this.destroyed || this.phase !== "playing") {
      return;
    }
    this.syncWallClock();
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
    if (this.destroyed) {
      return;
    }
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.sinceProgressEmitMs = 0;
    this.onTick?.(this.getSnapshot(), 0);
  }

  stop(): void {
    this.stopInterval();
  }

  destroy(): void {
    this.destroyed = true;
    this.stopInterval();
  }

  get isDestroyed(): boolean {
    return this.destroyed;
  }

  syncClock(): boolean {
    this.syncWallClock();
    return !this.destroyed && this.phase === "playing";
  }

  expireIfPastDeadline(): boolean {
    if (this.destroyed || this.phase !== "playing") {
      return false;
    }
    if (this.lastIntervalWallMs !== null) {
      const currentWallMs = this.now();
      const wallDeltaMs = currentWallMs - this.lastIntervalWallMs;
      if (
        Number.isFinite(wallDeltaMs) &&
        wallDeltaMs > 0 &&
        this.elapsedMs + wallDeltaMs >= this.totalMs
      ) {
        this.lastIntervalWallMs = currentWallMs;
        this.tick(wallDeltaMs);
      }
    }
    return !this.destroyed && this.phase === "playing";
  }

  setScore(
    nextScore: number,
    nextCombo?: number,
    options?: { readonly syncClock?: boolean },
  ): boolean {
    if (options?.syncClock !== false) {
      this.syncWallClock();
    }
    if (
      this.destroyed ||
      this.phase !== "playing" ||
      !Number.isFinite(nextScore)
    ) {
      return false;
    }
    this.score = Math.max(0, Math.min(this.maxScore, Math.round(nextScore)));
    if (nextCombo !== undefined && Number.isFinite(nextCombo)) {
      this.combo = Math.max(0, Math.floor(nextCombo));
    }
    return true;
  }

  addScore(
    delta: number,
    nextCombo?: number,
    options?: { readonly syncClock?: boolean },
  ): number {
    if (options?.syncClock !== false) {
      this.syncWallClock();
    }
    if (this.destroyed || this.phase !== "playing" || !Number.isFinite(delta)) {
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

  resetCombo(options?: {
    readonly emit?: boolean;
    readonly syncClock?: boolean;
  }): boolean {
    if (options?.syncClock !== false) {
      this.syncWallClock();
    }
    if (this.destroyed || this.phase !== "playing") {
      return false;
    }
    const hadCombo = this.combo > 0;
    this.combo = 0;
    if (options?.emit && hadCombo) {
      this.onEmit({
        kind: "score",
        score: this.score,
        delta: 0,
        combo: 0,
      });
    }
    return true;
  }

  tick(deltaMs: number): void {
    if (this.destroyed || this.phase !== "playing" || !Number.isFinite(deltaMs) || deltaMs <= 0) {
      return;
    }
    const prevElapsed = this.elapsedMs;
    this.elapsedMs = Math.min(this.totalMs, this.elapsedMs + deltaMs);
    const appliedDelta = this.elapsedMs - prevElapsed;
    this.sinceProgressEmitMs += appliedDelta;

    if (this.elapsedMs >= this.totalMs) {
      this.finishRound(undefined, appliedDelta);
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
    this.onTick?.(this.getSnapshot(), appliedDelta);
  }

  finishEarly(metrics?: Readonly<Record<string, number>>): void {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") {
      return;
    }
    this.finishRound(metrics, 0);
  }

  private syncWallClock(): void {
    if (
      this.destroyed ||
      this.phase !== "playing" ||
      this.lastIntervalWallMs === null
    ) {
      return;
    }
    const currentWallMs = this.now();
    const wallDeltaMs = currentWallMs - this.lastIntervalWallMs;
    this.lastIntervalWallMs = currentWallMs;
    if (Number.isFinite(wallDeltaMs) && wallDeltaMs > 0) {
      this.tick(wallDeltaMs);
    }
  }

  private finishRound(
    metrics?: Readonly<Record<string, number>>,
    deltaMs = 0,
  ): void {
    this.stopInterval();
    this.phase = "ended";
    const snap = this.getSnapshot();
    const resolvedMetrics = metrics ?? this.getFinishMetrics?.();
    this.onEmit({
      kind: "progress",
      remainingMs: snap.remainingMs,
      elapsedMs: snap.elapsedMs,
      progress: snap.progress,
    });
    this.onEmit({
      kind: "finish",
      score: this.score,
      durationMs: snap.elapsedMs,
      ...(resolvedMetrics ? { metrics: resolvedMetrics } : {}),
    });
    this.onTick?.(snap, deltaMs);
    this.onFinish?.(snap);
  }

  private startInterval(): void {
    if (this.intervalHandle !== null) {
      return;
    }
    this.lastIntervalWallMs = this.now();
    this.intervalHandle = setInterval(() => {
      const currentWallMs = this.now();
      const prevWallMs = this.lastIntervalWallMs ?? currentWallMs;
      this.lastIntervalWallMs = currentWallMs;
      const wallDeltaMs = currentWallMs - prevWallMs;
      if (Number.isFinite(wallDeltaMs) && wallDeltaMs > 0) {
        this.tick(wallDeltaMs);
      }
    }, this.tickIntervalMs);
  }

  private stopInterval(): void {
    if (this.intervalHandle !== null) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
    this.lastIntervalWallMs = null;
  }
}

export function createScoreTimer(options: DomScoreTimerOptions): DomScoreTimer {
  return new DomScoreTimer(options);
}
