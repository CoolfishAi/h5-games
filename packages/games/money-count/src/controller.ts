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

function mapTimerPhaseToKind(phase: ScoreTimerPhase): MoneyCountState["kind"] {
  if (phase === "idle") {
    return "idle";
  }
  if (phase === "ended") {
    return "finished";
  }
  return "running";
}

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
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: MoneyCountState) => void;
}

export class MoneyCountController {
  private readonly pointsPerNote: number;
  private readonly onStateChange: ((state: MoneyCountState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private notesCount = 0;
  private cashAmount = 0;
  private state: MoneyCountState;

  constructor(options: MoneyCountControllerOptions) {
    const durationSec = Math.max(5, options.durationSec ?? 15);
    this.pointsPerNote = Math.max(5, Math.min(20, options.pointsPerNote ?? 10));
    this.onStateChange = options.onStateChange;
    this.timer = createScoreTimer({
      durationSec,
      minDurationMs: MIN_DURATION_MS,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_PLAUSIBLE_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      onTick: (snap) => {
        this.syncStateFromSnapshot(snap);
      },
      getFinishMetrics: () => ({
        notesCount: this.notesCount,
        cashAmount: this.cashAmount,
      }),
    });
    this.state = this.buildState(this.timer.getSnapshot());
  }

  getState(): MoneyCountState {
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
    this.notesCount = 0;
    this.cashAmount = 0;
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
    this.notesCount = 0;
    this.cashAmount = 0;
    this.timer.reset();
  }

  countNote(): boolean {
    if (!this.timer.syncClock()) {
      return false;
    }
    this.notesCount += 1;
    this.cashAmount = this.notesCount * 100;
    const nextCombo = this.timer.getSnapshot().combo + 1;
    this.timer.addScore(this.pointsPerNote, nextCombo, { syncClock: false });
    this.syncStateFromSnapshot(this.timer.getSnapshot());
    return true;
  }

  destroy(): void {
    this.timer.destroy();
  }

  private buildState(snap: ScoreTimerSnapshot): MoneyCountState {
    return {
      kind: mapTimerPhaseToKind(snap.phase),
      notesCount: this.notesCount,
      cashAmount: this.cashAmount,
      score: snap.score,
      combo: snap.combo,
      remainingMs: snap.phase === "ended" ? 0 : snap.remainingMs,
      totalMs: snap.totalMs,
    };
  }

  private syncStateFromSnapshot(snap: ScoreTimerSnapshot): void {
    this.setState(this.buildState(snap));
  }

  private setState(next: MoneyCountState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
