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
const MIN_DEADLOCK_FINISH_MS = 1600;
const MILESTONE_BONUS = 100;

function mapTimerPhaseToKind(phase: ScoreTimerPhase): Merge2048State["kind"] {
  if (phase === "idle") {
    return "idle";
  }
  if (phase === "ended") {
    return "finished";
  }
  return "running";
}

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
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: Merge2048State) => void;
}

export class Merge2048Controller {
  private readonly targetTile: number;
  private readonly onStateChange: ((state: Merge2048State) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private grid: number[] = new Array<number>(16).fill(0);
  private maxTile = 0;
  private milestoneReached = false;
  private moves = 0;
  private state: Merge2048State;
  private rng = 20481230;

  constructor(options: Merge2048ControllerOptions) {
    const durationSec = Math.max(5, options.durationSec ?? 45);
    this.targetTile = Math.max(64, Math.min(2048, options.targetTile ?? 256));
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
        maxTile: this.maxTile,
        moves: this.moves,
        milestoneReached: this.milestoneReached ? 1 : 0,
      }),
    });
    const initialSnap = this.timer.getSnapshot();
    this.state = this.buildState(initialSnap);
  }

  getState(): Merge2048State {
    return this.state;
  }

  isActive(): boolean {
    return (
      !this.timer.isDestroyed && this.timer.getSnapshot().phase === "playing"
    );
  }

  setGridForTest(grid: readonly number[]): void {
    const normalized = Array.from({ length: 16 }, (_, i) => grid[i] ?? 0);
    this.grid = normalized;
    this.maxTile = normalized.reduce((m, v) => Math.max(m, v), 0);
    this.syncStateFromSnapshot(this.timer.getSnapshot());
  }

  setScoreForTest(score: number): void {
    this.timer.setScore(score);
    this.syncStateFromSnapshot(this.timer.getSnapshot());
  }

  start(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    const grid = new Array<number>(16).fill(0);
    this.spawnTile(grid, 2);
    this.spawnTile(grid, 2);
    this.grid = grid;
    this.maxTile = 2;
    this.milestoneReached = false;
    this.moves = 0;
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
    this.grid = new Array<number>(16).fill(0);
    this.maxTile = 0;
    this.milestoneReached = false;
    this.moves = 0;
    this.timer.reset();
  }

  move(direction: SlideDirection): boolean {
    if (!this.timer.syncClock()) {
      return false;
    }
    const { nextGrid, moved, mergedValues } = slideBoard(
      this.grid,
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
    let milestoneReached = this.milestoneReached;
    if (!milestoneReached && nextMaxTile >= this.targetTile) {
      milestoneReached = true;
      rawGain += MILESTONE_BONUS;
    }

    const currentSnap = this.timer.getSnapshot();
    const nextCombo = mergedValues.length > 0 ? currentSnap.combo + 1 : 0;

    this.spawnTile(nextGrid);
    this.grid = nextGrid;
    this.maxTile = Math.max(
      nextMaxTile,
      nextGrid.reduce((m, v) => Math.max(m, v), 0),
    );
    this.milestoneReached = milestoneReached;
    this.moves += 1;

    if (rawGain > 0) {
      this.timer.addScore(rawGain, nextCombo, { syncClock: false });
    } else {
      this.timer.resetCombo({ emit: true, syncClock: false });
    }

    this.syncStateFromSnapshot(this.timer.getSnapshot());
    this.ensurePlayableOrFinish(false);
    return true;
  }

  ensurePlayableOrFinish(syncClock = true): void {
    if (syncClock) {
      if (!this.timer.syncClock()) return;
    } else if (this.timer.isDestroyed || this.timer.getSnapshot().phase !== "playing") {
      return;
    }
    if (hasAnyMergeMove(this.grid)) return;

    const snap = this.timer.getSnapshot();
    if (snap.elapsedMs < MIN_DEADLOCK_FINISH_MS) {
      // Clear 2 lowest non-zero tiles to avoid premature sub-1.5s settlement
      const nextGrid = [...this.grid];
      const ranked = nextGrid
        .map((v, idx) => ({ v, idx }))
        .filter((item) => item.v > 0)
        .sort((a, b) => a.v - b.v);
      for (let i = 0; i < Math.min(2, ranked.length); i += 1) {
        nextGrid[ranked[i]!.idx] = 0;
      }
      this.grid = nextGrid;
      this.syncStateFromSnapshot(snap);
      return;
    }

    this.timer.finishEarly();
  }

  destroy(): void {
    this.timer.destroy();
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

  private buildState(snap: ScoreTimerSnapshot): Merge2048State {
    return {
      kind: mapTimerPhaseToKind(snap.phase),
      grid: this.grid,
      score: snap.score,
      combo: snap.combo,
      maxTile: this.maxTile,
      targetTile: this.targetTile,
      milestoneReached: this.milestoneReached,
      moves: this.moves,
      remainingMs: snap.phase === "ended" ? 0 : snap.remainingMs,
      totalMs: snap.totalMs,
    };
  }

  private syncStateFromSnapshot(snap: ScoreTimerSnapshot): void {
    this.setState(this.buildState(snap));
  }

  private setState(next: Merge2048State): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
