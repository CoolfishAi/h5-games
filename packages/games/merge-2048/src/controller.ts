import type { GameEvent } from "@h5-games/contract";

const MAX_PLAUSIBLE_SCORE = 2000;
const TICK_MS = 100;
const MIN_DEADLOCK_FINISH_MS = 1600;
const MILESTONE_BONUS = 100;

export type SlideDirection = "left" | "right" | "up" | "down";

export interface SlideBoardResult {
  readonly nextGrid: number[];
  readonly moved: boolean;
  readonly mergedValues: number[];
}

function slideLineLeft(line: readonly number[]): {
  readonly out: [number, number, number, number];
  readonly mergedValues: number[];
} {
  const compact = line.filter((v) => v > 0);
  const result: number[] = [];
  const mergedValues: number[] = [];
  let i = 0;
  while (i < compact.length) {
    const cur = compact[i]!;
    if (i + 1 < compact.length && compact[i + 1] === cur) {
      const merged = cur * 2;
      result.push(merged);
      mergedValues.push(merged);
      i += 2;
    } else {
      result.push(cur);
      i += 1;
    }
  }
  while (result.length < 4) {
    result.push(0);
  }
  return {
    out: [result[0]!, result[1]!, result[2]!, result[3]!],
    mergedValues,
  };
}

export function slideBoard(
  grid: readonly number[],
  direction: SlideDirection,
): SlideBoardResult {
  const nextGrid = new Array<number>(16).fill(0);
  const mergedValues: number[] = [];

  for (let idx = 0; idx < 4; idx += 1) {
    const line: number[] = [];
    for (let pos = 0; pos < 4; pos += 1) {
      const r =
        direction === "up"
          ? pos
          : direction === "down"
            ? 3 - pos
            : idx;
      const c =
        direction === "left"
          ? pos
          : direction === "right"
            ? 3 - pos
            : idx;
      line.push(grid[r * 4 + c] ?? 0);
    }

    const slid = slideLineLeft(line);
    mergedValues.push(...slid.mergedValues);

    for (let pos = 0; pos < 4; pos += 1) {
      const r =
        direction === "up"
          ? pos
          : direction === "down"
            ? 3 - pos
            : idx;
      const c =
        direction === "left"
          ? pos
          : direction === "right"
            ? 3 - pos
            : idx;
      nextGrid[r * 4 + c] = slid.out[pos]!;
    }
  }

  let moved = false;
  for (let i = 0; i < 16; i += 1) {
    if (nextGrid[i] !== (grid[i] ?? 0)) {
      moved = true;
      break;
    }
  }

  return { nextGrid, moved, mergedValues };
}

export function hasAnyMergeMove(grid: readonly number[]): boolean {
  for (let i = 0; i < 16; i += 1) {
    if ((grid[i] ?? 0) === 0) return true;
  }
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      const v = grid[r * 4 + c] ?? 0;
      if (c < 3 && v === grid[r * 4 + c + 1]) return true;
      if (r < 3 && v === grid[(r + 1) * 4 + c]) return true;
    }
  }
  return false;
}

export interface Merge2048State {
  readonly kind: "idle" | "running" | "finished";
  readonly grid: readonly number[];
  readonly score: number;
  readonly combo: number;
  readonly maxTile: number;
  readonly targetTile: number;
  readonly milestoneReached: boolean;
  readonly moves: number;
  readonly remainingMs: number;
  readonly totalMs: number;
}

export interface Merge2048ControllerOptions {
  readonly durationSec?: number;
  readonly targetTile?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: Merge2048State) => void;
}

export class Merge2048Controller {
  private readonly totalMs: number;
  private readonly targetTile: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: Merge2048State) => void) | undefined;

  private state: Merge2048State;
  private paused = false;
  private elapsedMs = 0;
  private rng = 20481230;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: Merge2048ControllerOptions) {
    const durationSec = Math.max(5, options.durationSec ?? 45);
    this.totalMs = Math.round(durationSec * 1000);
    this.targetTile = Math.max(64, Math.min(2048, options.targetTile ?? 256));
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.state = {
      kind: "idle",
      grid: new Array<number>(16).fill(0),
      score: 0,
      combo: 0,
      maxTile: 0,
      targetTile: this.targetTile,
      milestoneReached: false,
      moves: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
    };
  }

  getState(): Merge2048State {
    return this.state;
  }

  isActive(): boolean {
    return this.state.kind === "running" && !this.paused;
  }

  setGridForTest(grid: readonly number[]): void {
    const normalized = Array.from({ length: 16 }, (_, i) => grid[i] ?? 0);
    const maxTile = normalized.reduce((m, v) => Math.max(m, v), 0);
    this.setState({ ...this.state, grid: normalized, maxTile });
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
    const grid = new Array<number>(16).fill(0);
    this.spawnTile(grid, 2);
    this.spawnTile(grid, 2);
    this.setState({
      kind: "running",
      grid,
      score: 0,
      combo: 0,
      maxTile: 2,
      targetTile: this.targetTile,
      milestoneReached: false,
      moves: 0,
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
      grid: new Array<number>(16).fill(0),
      score: 0,
      combo: 0,
      maxTile: 0,
      targetTile: this.targetTile,
      milestoneReached: false,
      moves: 0,
      remainingMs: this.totalMs,
      totalMs: this.totalMs,
    });
  }

  move(direction: SlideDirection): boolean {
    if (this.state.kind !== "running" || this.paused) {
      return false;
    }
    const { nextGrid, moved, mergedValues } = slideBoard(
      this.state.grid,
      direction,
    );
    if (!moved) {
      return false;
    }

    let rawGain = 0;
    for (const val of mergedValues) {
      rawGain += Math.max(2, Math.round(val / 2));
    }
    const nextMaxTile = nextGrid.reduce((m, v) => Math.max(m, v), 0);
    let milestoneReached = this.state.milestoneReached;
    if (!milestoneReached && nextMaxTile >= this.targetTile) {
      milestoneReached = true;
      rawGain += MILESTONE_BONUS;
    }

    const nextScore = Math.min(MAX_PLAUSIBLE_SCORE, this.state.score + rawGain);
    const appliedDelta = nextScore - this.state.score;
    const nextCombo = mergedValues.length > 0 ? this.state.combo + 1 : 0;

    this.spawnTile(nextGrid);

    this.setState({
      ...this.state,
      grid: nextGrid,
      score: nextScore,
      combo: nextCombo,
      maxTile: Math.max(nextMaxTile, nextGrid.reduce((m, v) => Math.max(m, v), 0)),
      milestoneReached,
      moves: this.state.moves + 1,
    });

    if (appliedDelta > 0) {
      this.onEmit({
        kind: "score",
        score: nextScore,
        delta: appliedDelta,
        combo: nextCombo,
      });
    }

    this.ensurePlayableOrFinish();
    return true;
  }

  ensurePlayableOrFinish(): void {
    if (this.state.kind !== "running") return;
    if (hasAnyMergeMove(this.state.grid)) return;

    if (this.elapsedMs < MIN_DEADLOCK_FINISH_MS) {
      // Clear 2 lowest non-zero tiles to avoid premature sub-1.5s settlement
      const nextGrid = [...this.state.grid];
      const ranked = nextGrid
        .map((v, idx) => ({ v, idx }))
        .filter((item) => item.v > 0)
        .sort((a, b) => a.v - b.v);
      for (let i = 0; i < Math.min(2, ranked.length); i += 1) {
        nextGrid[ranked[i]!.idx] = 0;
      }
      this.setState({ ...this.state, grid: nextGrid });
      return;
    }

    this.finishGame();
  }

  destroy(): void {
    this.clearTimer();
  }

  private nextRand(): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return this.rng / 0xffffffff;
  }

  private spawnTile(grid: number[], forcedValue?: number): void {
    const empties: number[] = [];
    for (let i = 0; i < 16; i += 1) {
      if (grid[i] === 0) empties.push(i);
    }
    if (empties.length === 0) return;
    const pickIdx = empties[Math.floor(this.nextRand() * empties.length)]!;
    grid[pickIdx] = forcedValue ?? (this.nextRand() < 0.85 ? 2 : 4);
  }

  private stepTick(): void {
    if (this.state.kind !== "running" || this.paused) {
      return;
    }
    this.elapsedMs = Math.min(this.totalMs, this.elapsedMs + TICK_MS);
    const remainingMs = Math.max(0, this.totalMs - this.elapsedMs);
    const progress = this.totalMs > 0 ? Math.min(1, this.elapsedMs / this.totalMs) : 1;

    if (remainingMs <= 0) {
      this.finishGame();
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

  private finishGame(): void {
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
        maxTile: this.state.maxTile,
        moves: this.state.moves,
        milestoneReached: this.state.milestoneReached ? 1 : 0,
      },
    });
  }

  private clearTimer(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private setState(next: Merge2048State): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
