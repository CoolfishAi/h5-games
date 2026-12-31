import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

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
const MIN_DURATION_MS = 5000;
const WRONG_TTL_MS = 320;
const FEEDBACK_TTL_MS = 550;

function mapTimerPhaseToStatus(
  phase: ScoreTimerPhase,
): NumberSprintState["status"] {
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

export interface NumberSprintControllerOptions {
  readonly durationSec?: number;
  readonly tapPoints?: number;
  readonly clearBonus?: number;
  readonly wrongPenalty?: number;
  readonly rng?: () => number;
  readonly now?: () => number;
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
  private readonly tapPoints: number;
  private readonly clearBonus: number;
  private readonly wrongPenalty: number;
  private readonly rng: () => number;
  private readonly onStateChange: ((state: NumberSprintState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private maxCombo = 0;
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

  constructor(options: NumberSprintControllerOptions) {
    this.tapPoints = options.tapPoints ?? 10;
    this.clearBonus = options.clearBonus ?? 35;
    this.wrongPenalty = options.wrongPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onStateChange = options.onStateChange;
    this.timer = createScoreTimer({
      durationSec: options.durationSec ?? 30,
      minDurationMs: MIN_DURATION_MS,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      onTick: (snap, deltaMs) => {
        if (deltaMs > 0) {
          if (this.wrongTtlMs > 0) {
            this.wrongTtlMs -= deltaMs;
            if (this.wrongTtlMs <= 0) {
              this.wrongCellValue = null;
              this.wrongTtlMs = 0;
            }
          }
          if (this.feedbackTtlMs > 0) {
            this.feedbackTtlMs -= deltaMs;
            if (this.feedbackTtlMs <= 0) {
              this.feedback = null;
              this.feedbackTtlMs = 0;
            }
          }
        }
        if (snap.phase === "ended") {
          this.wrongCellValue = null;
          this.wrongTtlMs = 0;
        }
        this.notify();
      },
      getFinishMetrics: () => ({
        clearedBoards: this.clearedBoards,
        wrongTaps: this.wrongTaps,
        maxCombo: this.maxCombo,
        finalGridSize: this.gridSize,
      }),
    });
    this.dealBoard(1);
  }

  getState(): NumberSprintState {
    const snap = this.timer.getSnapshot();
    return {
      status: mapTimerPhaseToStatus(snap.phase),
      score: snap.score,
      combo: snap.combo,
      maxCombo: this.maxCombo,
      remainingMs: snap.remainingMs,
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
    if (this.timer.isDestroyed) {
      return;
    }
    this.maxCombo = 0;
    this.clearedBoards = 0;
    this.wrongTaps = 0;
    this.wrongCellValue = null;
    this.wrongTtlMs = 0;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.dealBoard(1);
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
    this.clearedBoards = 0;
    this.wrongTaps = 0;
    this.wrongCellValue = null;
    this.wrongTtlMs = 0;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.dealBoard(1);
    this.timer.reset();
  }

  destroy(): void {
    this.timer.destroy();
  }

  tapNumber(value: number): number {
    if (!this.timer.syncClock()) {
      return 0;
    }
    if (value < this.expectedNumber) {
      return 0;
    }

    const maxNumber = this.gridSize * this.gridSize;

    if (value === this.expectedNumber) {
      const nextCombo = this.timer.getSnapshot().combo + 1;
      this.maxCombo = Math.max(this.maxCombo, nextCombo);
      this.wrongCellValue = null;
      this.wrongTtlMs = 0;

      const cleared = value === maxNumber;
      const rawDelta = cleared
        ? this.tapPoints + this.clearBonus
        : this.tapPoints;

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

      this.timer.addScore(rawDelta, nextCombo, { syncClock: false });
      this.notify();
      return rawDelta;
    }

    this.wrongTaps += 1;
    this.wrongCellValue = value;
    this.wrongTtlMs = WRONG_TTL_MS;
    const rawDelta = -this.wrongPenalty;
    this.feedback = {
      kind: "wrong",
      text:
        this.wrongPenalty > 0
          ? `应点 ${this.expectedNumber} -${this.wrongPenalty}`
          : `应点 ${this.expectedNumber}`,
    };
    this.feedbackTtlMs = FEEDBACK_TTL_MS;

    this.timer.addScore(rawDelta, 0, { syncClock: false });
    this.notify();
    return rawDelta;
  }

  private dealBoard(boardNumber: number): void {
    this.boardNumber = boardNumber;
    this.gridSize = gridSizeForBoard(boardNumber);
    this.expectedNumber = 1;
    this.cells = buildShuffledGrid(this.gridSize, this.rng);
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
