import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

const MAX_PLAUSIBLE_SCORE = 2000;
const TICK_MS = 100;
const TILE_KINDS = 5;

export function findMatches(
  board: readonly number[],
  gridSize: number,
): Set<number> {
  const matched = new Set<number>();

  // Horizontal runs
  for (let r = 0; r < gridSize; r += 1) {
    let runStart = 0;
    while (runStart < gridSize) {
      const val = board[r * gridSize + runStart] ?? -1;
      let runEnd = runStart + 1;
      while (
        val >= 0 &&
        runEnd < gridSize &&
        board[r * gridSize + runEnd] === val
      ) {
        runEnd += 1;
      }
      if (val >= 0 && runEnd - runStart >= 3) {
        for (let c = runStart; c < runEnd; c += 1) {
          matched.add(r * gridSize + c);
        }
      }
      runStart = runEnd;
    }
  }

  // Vertical runs
  for (let c = 0; c < gridSize; c += 1) {
    let runStart = 0;
    while (runStart < gridSize) {
      const val = board[runStart * gridSize + c] ?? -1;
      let runEnd = runStart + 1;
      while (
        val >= 0 &&
        runEnd < gridSize &&
        board[runEnd * gridSize + c] === val
      ) {
        runEnd += 1;
      }
      if (val >= 0 && runEnd - runStart >= 3) {
        for (let r = runStart; r < runEnd; r += 1) {
          matched.add(r * gridSize + c);
        }
      }
      runStart = runEnd;
    }
  }

  return matched;
}

export function areAdjacentCells(
  a: number,
  b: number,
  gridSize: number,
): boolean {
  if (a < 0 || b < 0 || a >= gridSize * gridSize || b >= gridSize * gridSize) {
    return false;
  }
  const ar = Math.floor(a / gridSize);
  const ac = a % gridSize;
  const br = Math.floor(b / gridSize);
  const bc = b % gridSize;
  return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
}

export function hasAnyValidSwap(
  board: readonly number[],
  gridSize: number,
): boolean {
  const copy = [...board];
  for (let r = 0; r < gridSize; r += 1) {
    for (let c = 0; c < gridSize; c += 1) {
      const idx = r * gridSize + c;
      if (c + 1 < gridSize) {
        const right = idx + 1;
        if (copy[idx] !== copy[right]) {
          const tmp = copy[idx]!;
          copy[idx] = copy[right]!;
          copy[right] = tmp;
          const ok = findMatches(copy, gridSize).size > 0;
          copy[right] = copy[idx]!;
          copy[idx] = tmp;
          if (ok) return true;
        }
      }
      if (r + 1 < gridSize) {
        const down = idx + gridSize;
        if (copy[idx] !== copy[down]) {
          const tmp = copy[idx]!;
          copy[idx] = copy[down]!;
          copy[down] = tmp;
          const ok = findMatches(copy, gridSize).size > 0;
          copy[down] = copy[idx]!;
          copy[idx] = tmp;
          if (ok) return true;
        }
      }
    }
  }
  return false;
}

export interface MatchThreeState {
  readonly kind: "idle" | "running" | "finished";
  readonly gridSize: number;
  readonly board: readonly number[];
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly clears: number;
  readonly remainingMs: number;
  readonly totalMs: number;
  readonly reshuffledCount: number;
}

export interface MatchThreeControllerOptions {
  readonly durationSec?: number;
  readonly gridSize?: number;
  readonly matchPoints?: number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: MatchThreeState) => void;
}

function mapPhaseToKind(phase: ScoreTimerPhase): MatchThreeState["kind"] {
  switch (phase) {
    case "idle":
      return "idle";
    case "playing":
    case "paused":
      return "running";
    case "ended":
      return "finished";
  }
}

export class MatchThreeController {
  private readonly gridSize: number;
  private readonly matchPoints: number;
  private readonly onStateChange: ((state: MatchThreeState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private board: number[];
  private maxCombo = 0;
  private clears = 0;
  private reshuffledCount = 0;
  private rng = 20260606;

  constructor(options: MatchThreeControllerOptions) {
    this.gridSize = options.gridSize ?? 6;
    this.matchPoints = Math.max(10, Math.min(30, options.matchPoints ?? 15));
    this.onStateChange = options.onStateChange;
    this.board = this.createPlayableBoard();
    this.timer = createScoreTimer({
      durationSec: options.durationSec ?? 40,
      minDurationMs: 5000,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_PLAUSIBLE_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      getFinishMetrics: () => ({
        clears: this.clears,
        maxCombo: this.maxCombo,
      }),
      onTick: () => {
        this.notify();
      },
    });
  }

  getState(): MatchThreeState {
    const snap = this.timer.getSnapshot();
    return {
      kind: mapPhaseToKind(snap.phase),
      gridSize: this.gridSize,
      board: this.board,
      score: snap.score,
      combo: snap.combo,
      maxCombo: this.maxCombo,
      clears: this.clears,
      remainingMs: snap.remainingMs,
      totalMs: snap.totalMs,
      reshuffledCount: this.reshuffledCount,
    };
  }

  setBoardForTest(board: readonly number[]): void {
    this.board = [...board];
    this.notify();
  }

  setScoreForTest(score: number): void {
    this.timer.setScore(score);
    this.notify();
  }

  start(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.board = this.createPlayableBoard();
    this.maxCombo = 0;
    this.clears = 0;
    this.reshuffledCount = 0;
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
    this.board = this.createPlayableBoard();
    this.maxCombo = 0;
    this.clears = 0;
    this.reshuffledCount = 0;
    this.timer.reset();
  }

  swapCells(a: number, b: number): "matched" | "invalid" | "ignored" {
    if (
      !this.timer.syncClock() ||
      !areAdjacentCells(a, b, this.gridSize)
    ) {
      return "ignored";
    }

    const board = [...this.board];
    const tmp = board[a]!;
    board[a] = board[b]!;
    board[b] = tmp;

    let matched = findMatches(board, this.gridSize);
    if (matched.size === 0) {
      return "invalid";
    }

    let cascadeLevel = 0;
    let totalGain = 0;
    let totalCleared = 0;

    while (matched.size > 0) {
      cascadeLevel += 1;
      totalCleared += matched.size;
      const extraCells = Math.max(0, matched.size - 3);
      totalGain +=
        this.matchPoints + extraCells * 5 + (cascadeLevel - 1) * 5;

      for (const idx of matched) {
        board[idx] = -1;
      }

      // Gravity collapse & top refill per column
      for (let c = 0; c < this.gridSize; c += 1) {
        let writeRow = this.gridSize - 1;
        for (let r = this.gridSize - 1; r >= 0; r -= 1) {
          const val = board[r * this.gridSize + c]!;
          if (val >= 0) {
            board[writeRow * this.gridSize + c] = val;
            writeRow -= 1;
          }
        }
        while (writeRow >= 0) {
          board[writeRow * this.gridSize + c] = this.nextTileKind();
          writeRow -= 1;
        }
      }

      matched = findMatches(board, this.gridSize);
    }

    let finalBoard = board;
    if (!hasAnyValidSwap(finalBoard, this.gridSize)) {
      finalBoard = this.createPlayableBoard();
      this.reshuffledCount += 1;
    }

    const nextCombo = this.timer.getSnapshot().combo + cascadeLevel;
    this.board = finalBoard;
    this.maxCombo = Math.max(this.maxCombo, nextCombo);
    this.clears += totalCleared;
    this.timer.addScore(totalGain, nextCombo, { syncClock: false });
    this.notify();
    return "matched";
  }

  destroy(): void {
    this.timer.destroy();
  }

  private nextTileKind(): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return (this.rng >>> 24) % TILE_KINDS;
  }

  private createPlayableBoard(): number[] {
    const n = this.gridSize;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const board = new Array<number>(n * n).fill(0);
      for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
          let kind = this.nextTileKind();
          for (let tries = 0; tries < TILE_KINDS; tries += 1) {
            const left2 =
              c >= 2 &&
              board[r * n + c - 1] === kind &&
              board[r * n + c - 2] === kind;
            const up2 =
              r >= 2 &&
              board[(r - 1) * n + c] === kind &&
              board[(r - 2) * n + c] === kind;
            if (!left2 && !up2) break;
            kind = (kind + 1) % TILE_KINDS;
          }
          board[r * n + c] = kind;
        }
      }
      if (findMatches(board, n).size === 0 && hasAnyValidSwap(board, n)) {
        return board;
      }
    }
    // Deterministic fallback guaranteed valid swap with 0 pre-existing matches
    return [
      0, 1, 0, 0, 2, 3,
      2, 3, 4, 1, 3, 4,
      3, 4, 1, 2, 4, 0,
      4, 0, 2, 3, 0, 1,
      1, 2, 3, 4, 1, 2,
      2, 3, 4, 0, 2, 3,
    ];
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
