import type { GameEvent } from "@h5-games/contract";

export interface NumberSprintState {
  readonly status: "idle" | "running" | "paused" | "finished";
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly remainingMs: number;
  readonly boardNumber: number;
  readonly gridSize: number;
  readonly expectedNumber: number;
  readonly cells: readonly number[];
  readonly clearedBoards: number;
  readonly wrongTaps: number;
  readonly wrongCellValue: number | null;
  readonly feedback: {
    readonly kind: "tap" | "clear" | "wrong";
    readonly text: string;
  } | null;
}

const MAX_SCORE = 2000;
const TICK_MS = 100;
const WRONG_TTL_MS = 320;
const FEEDBACK_TTL_MS = 550;

export interface NumberSprintControllerOptions {
  readonly durationSec?: number;
  readonly tapPoints?: number;
  readonly clearBonus?: number;
  readonly wrongPenalty?: number;
  readonly rng?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: NumberSprintState) => void;
}

export function gridSizeForBoard(boardNumber: number): number {
  if (boardNumber <= 1) {
    return 3;
  }
  if (boardNumber === 2) {
    return 4;
  }
  return 5;
}

function buildShuffledGrid(size: number, rng: () => number): number[] {
  const total = size * size;
  const cells = Array.from({ length: total }, (_, idx) => idx + 1);
  for (let i = cells.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = cells[i]!;
    cells[i] = cells[j]!;
    cells[j] = tmp;
  }
  return cells;
}

export class NumberSprintController {
  private readonly totalDurationMs: number;
  private readonly tapPoints: number;
  private readonly clearBonus: number;
  private readonly wrongPenalty: number;
  private readonly rng: () => number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: NumberSprintState) => void) | undefined;

  private status: NumberSprintState["status"] = "idle";
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private elapsedMs = 0;
  private boardNumber = 1;
  private gridSize = 3;
  private expectedNumber = 1;
  private cells: number[] = [];
  private clearedBoards = 0;
  private wrongTaps = 0;
  private wrongCellValue: number | null = null;
  private wrongTtlMs = 0;
  private feedback: NumberSprintState["feedback"] = null;
  private feedbackTtlMs = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: NumberSprintControllerOptions) {
    this.totalDurationMs = Math.max(
      5000,
      Math.round((options.durationSec ?? 30) * 1000),
    );
    this.tapPoints = options.tapPoints ?? 10;
    this.clearBonus = options.clearBonus ?? 35;
    this.wrongPenalty = options.wrongPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.dealBoard(1);
  }

  getState(): NumberSprintState {
    return {
      status: this.status,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      remainingMs: Math.max(0, this.totalDurationMs - this.elapsedMs),
      boardNumber: this.boardNumber,
      gridSize: this.gridSize,
      expectedNumber: this.expectedNumber,
      cells: [...this.cells],
      clearedBoards: this.clearedBoards,
      wrongTaps: this.wrongTaps,
      wrongCellValue: this.wrongCellValue,
      feedback: this.feedback ? { ...this.feedback } : null,
    };
  }

  start(): void {
    this.clearTimer();
    this.status = "running";
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.elapsedMs = 0;
    this.clearedBoards = 0;
    this.wrongTaps = 0;
    this.wrongCellValue = null;
    this.wrongTtlMs = 0;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.dealBoard(1);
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
    this.maxCombo = 0;
    this.elapsedMs = 0;
    this.clearedBoards = 0;
    this.wrongTaps = 0;
    this.wrongCellValue = null;
    this.wrongTtlMs = 0;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.dealBoard(1);
    this.notify();
  }

  destroy(): void {
    this.clearTimer();
  }

  tapNumber(value: number): number {
    if (this.status !== "running") {
      return 0;
    }
    if (value < this.expectedNumber) {
      return 0;
    }

    const prevScore = this.score;
    const maxNumber = this.gridSize * this.gridSize;

    if (value === this.expectedNumber) {
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.wrongCellValue = null;
      this.wrongTtlMs = 0;

      const cleared = value === maxNumber;
      const rawDelta = cleared
        ? this.tapPoints + this.clearBonus
        : this.tapPoints;
      this.score = Math.max(0, Math.min(MAX_SCORE, prevScore + rawDelta));
      const appliedDelta = this.score - prevScore;

      if (cleared) {
        this.clearedBoards += 1;
        this.feedback = {
          kind: "clear",
          text: `通关! +${rawDelta}`,
        };
        this.feedbackTtlMs = FEEDBACK_TTL_MS;
        this.dealBoard(this.boardNumber + 1);
      } else {
        this.expectedNumber += 1;
        this.feedback = {
          kind: "tap",
          text: `+${rawDelta}`,
        };
        this.feedbackTtlMs = 300;
      }

      this.onEmit({
        kind: "score",
        score: this.score,
        delta: appliedDelta,
        combo: this.combo,
      });
      this.notify();
      return rawDelta;
    }

    this.combo = 0;
    this.wrongTaps += 1;
    this.wrongCellValue = value;
    this.wrongTtlMs = WRONG_TTL_MS;
    const rawDelta = -this.wrongPenalty;
    this.score = Math.max(0, Math.min(MAX_SCORE, prevScore + rawDelta));
    const appliedDelta = this.score - prevScore;
    this.feedback = {
      kind: "wrong",
      text:
        this.wrongPenalty > 0
          ? `应点 ${this.expectedNumber} -${this.wrongPenalty}`
          : `应点 ${this.expectedNumber}`,
    };
    this.feedbackTtlMs = FEEDBACK_TTL_MS;

    this.onEmit({
      kind: "score",
      score: this.score,
      delta: appliedDelta,
      combo: this.combo,
    });
    this.notify();
    return rawDelta;
  }

  private dealBoard(boardNumber: number): void {
    this.boardNumber = boardNumber;
    this.gridSize = gridSizeForBoard(boardNumber);
    this.expectedNumber = 1;
    this.cells = buildShuffledGrid(this.gridSize, this.rng);
  }

  private step(dtMs: number): void {
    if (this.status !== "running") {
      return;
    }
    this.elapsedMs = Math.min(this.totalDurationMs, this.elapsedMs + dtMs);

    if (this.wrongTtlMs > 0) {
      this.wrongTtlMs -= dtMs;
      if (this.wrongTtlMs <= 0) {
        this.wrongCellValue = null;
        this.wrongTtlMs = 0;
      }
    }
    if (this.feedbackTtlMs > 0) {
      this.feedbackTtlMs -= dtMs;
      if (this.feedbackTtlMs <= 0) {
        this.feedback = null;
        this.feedbackTtlMs = 0;
      }
    }

    this.emitProgress();

    if (this.elapsedMs >= this.totalDurationMs) {
      this.clearTimer();
      this.status = "finished";
      this.wrongCellValue = null;
      this.notify();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: this.elapsedMs,
        metrics: {
          clearedBoards: this.clearedBoards,
          wrongTaps: this.wrongTaps,
          maxCombo: this.maxCombo,
          finalGridSize: this.gridSize,
        },
      });
      return;
    }

    this.notify();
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
