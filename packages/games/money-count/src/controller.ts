import type { GameEvent } from "@h5-games/contract";

const MAX_PLAUSIBLE_SCORE = 2000;
const TICK_MS = 100;

export interface MoneyCountState {
  readonly kind: "idle" | "running" | "finished";
  readonly notesCount: number;
  readonly cashAmount: number;
  readonly score: number;
  readonly combo: number;
  readonly remainingMs: number;
  readonly totalMs: number;
}

export interface MoneyCountControllerOptions {
  readonly durationSec?: number;
  readonly pointsPerNote?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: MoneyCountState) => void;
}

export class MoneyCountController {
  private readonly totalMs: number;
  private readonly pointsPerNote: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: MoneyCountState) => void) | undefined;

  private state: MoneyCountState;
  private paused = false;
  private elapsedMs = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: MoneyCountControllerOptions) {
    const durationSec = Math.max(5, options.durationSec ?? 15);
    this.totalMs = Math.round(durationSec * 1000);
    this.pointsPerNote = Math.max(5, Math.min(20, options.pointsPerNote ?? 10));
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.state = {
      kind: "idle",
      notesCount: 0,
      cashAmount: 0,
      score: 0,
      combo: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
    };
  }

  getState(): MoneyCountState {
    return this.state;
  }

  isActive(): boolean {
    return this.state.kind === "running" && !this.paused;
  }

  start(): void {
    this.clearTimer();
    this.paused = false;
    this.elapsedMs = 0;
    this.setState({
      kind: "running",
      notesCount: 0,
      cashAmount: 0,
      score: 0,
      combo: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
    });
    this.onEmit({
      kind: "progress",
      remainingMs: this.totalMs,
      elapsedMs: 0,
      progress: 0,
    });
    this.tickTimer = setInterval(() => {
      this.stepTick();
    }, TICK_MS);
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  reset(): void {
    this.clearTimer();
    this.paused = false;
    this.elapsedMs = 0;
    this.setState({
      kind: "idle",
      notesCount: 0,
      cashAmount: 0,
      score: 0,
      combo: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
    });
  }

  countNote(): boolean {
    if (this.state.kind !== "running" || this.paused) {
      return false;
    }
    const nextNotes = this.state.notesCount + 1;
    const nextCash = nextNotes * 100;
    const nextCombo = this.state.combo + 1;
    const nextScore = Math.min(
      MAX_PLAUSIBLE_SCORE,
      this.state.score + this.pointsPerNote,
    );
    const appliedDelta = nextScore - this.state.score;

    this.setState({
      ...this.state,
      notesCount: nextNotes,
      cashAmount: nextCash,
      score: nextScore,
      combo: nextCombo,
    });
    this.onEmit({
      kind: "score",
      score: nextScore,
      delta: appliedDelta,
      combo: nextCombo,
    });
    return true;
  }

  destroy(): void {
    this.clearTimer();
  }

  private stepTick(): void {
    if (this.state.kind !== "running" || this.paused) {
      return;
    }
    this.elapsedMs = Math.min(this.totalMs, this.elapsedMs + TICK_MS);
    const remainingMs = Math.max(0, this.totalMs - this.elapsedMs);
    const progress = this.totalMs > 0 ? Math.min(1, this.elapsedMs / this.totalMs) : 1;

    if (remainingMs <= 0) {
      this.clearTimer();
      this.setState({
        ...this.state,
        kind: "finished",
        remainingMs: 0,
      });
      this.onEmit({
        kind: "progress",
        remainingMs: 0,
        elapsedMs: this.elapsedMs,
        progress: 1,
      });
      this.onEmit({
        kind: "finish",
        score: this.state.score,
        durationMs: Math.max(1500, this.elapsedMs),
        metrics: {
          notesCount: this.state.notesCount,
          cashAmount: this.state.cashAmount,
        },
      });
      return;
    }

    this.setState({
      ...this.state,
      remainingMs,
    });
    this.onEmit({
      kind: "progress",
      remainingMs,
      elapsedMs: this.elapsedMs,
      progress,
    });
  }

  private clearTimer(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private setState(next: MoneyCountState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
