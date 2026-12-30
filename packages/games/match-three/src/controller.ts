import type { GameEvent } from "@h5-games/contract";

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
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: MatchThreeState) => void;
}

export class MatchThreeController {
  private readonly totalMs: number;
  private readonly gridSize: number;
  private readonly matchPoints: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: MatchThreeState) => void) | undefined;

  private state: MatchThreeState;
  private paused = false;
  private elapsedMs = 0;
  private rng = 20260606;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: MatchThreeControllerOptions) {
    const durationSec = Math.max(5, options.durationSec ?? 40);
    this.totalMs = Math.round(durationSec * 1000);
    this.gridSize = options.gridSize ?? 6;
    this.matchPoints = Math.max(10, Math.min(30, options.matchPoints ?? 15));
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.state = {
      kind: "idle",
      gridSize: this.gridSize,
      board: this.createPlayableBoard(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      clears: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
      reshuffledCount: 0,
    };
  }

  getState(): MatchThreeState {
    return this.state;
  }

  setBoardForTest(board: readonly number[]): void {
    this.setState({ ...this.state, board: [...board] });
  }

  setScoreForTest(score: number): void {
    this.setState({
      ...this.state,
      score: Math.max(0, Math.min(MAX_PLAUSIBLE_SCORE, score)),
    });
  }

  start(): void {
    this.clearTimer();
    this.paused = false;
    this.elapsedMs = 0;
    this.setState({
      kind: "running",
      gridSize: this.gridSize,
      board: this.createPlayableBoard(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      clears: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
      reshuffledCount: 0,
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
      gridSize: this.gridSize,
      board: this.createPlayableBoard(),
      score: 0,
      combo: 0,
      maxCombo: 0,
      clears: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
      reshuffledCount: 0,
    });
  }

  swapCells(a: number, b: number): "matched" | "invalid" | "ignored" {
    if (
      this.state.kind !== "running" ||
      this.paused ||
      !areAdjacentCells(a, b, this.gridSize)
    ) {
      return "ignored";
    }

    const board = [...this.state.board];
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

    let reshuffledCount = this.state.reshuffledCount;
    let finalBoard = board;
    if (!hasAnyValidSwap(finalBoard, this.gridSize)) {
      finalBoard = this.createPlayableBoard();
      reshuffledCount += 1;
    }

    const nextScore = Math.min(MAX_PLAUSIBLE_SCORE, this.state.score + totalGain);
    const appliedDelta = nextScore - this.state.score;
    const nextCombo = this.state.combo + cascadeLevel;

    this.setState({
      ...this.state,
      board: finalBoard,
      score: nextScore,
      combo: nextCombo,
      maxCombo: Math.max(this.state.maxCombo, nextCombo),
      clears: this.state.clears + totalCleared,
      reshuffledCount,
    });
    this.onEmit({
      kind: "score",
      score: nextScore,
      delta: appliedDelta,
      combo: nextCombo,
    });
    return "matched";
  }

  destroy(): void {
    this.clearTimer();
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
          clears: this.state.clears,
          maxCombo: this.state.maxCombo,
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

  private setState(next: MatchThreeState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
