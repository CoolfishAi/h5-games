export type SlidingPuzzleStatus = "idle" | "running" | "paused" | "finished";
export type SlideDirection = "up" | "down" | "left" | "right";

export type SlidingPuzzleEvent =
  | { kind: "state" }
  | { kind: "slide"; tile: number; homeBonus: boolean; delta: number; score: number }
  | { kind: "clear"; clears: number; delta: number; score: number }
  | { kind: "tick"; remainingMs: number }
  | {
      kind: "finish";
      score: number;
      durationMs: number;
      metrics: {
        clears: number;
        moves: number;
        homePlacements: number;
      };
    };

export interface SlidingPuzzleSnapshot {
  readonly status: SlidingPuzzleStatus;
  readonly tiles: readonly number[];
  readonly score: number;
  readonly clears: number;
  readonly moves: number;
  readonly homeCount: number;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly peeking: boolean;
  readonly lastMovedTile: number | null;
  readonly clearFlash: boolean;
}

export interface SlidingPuzzleControllerInput {
  readonly durationSec: number;
  readonly clearPoints: number;
  readonly shuffleSteps: number;
  readonly initialBoard?: readonly number[];
  readonly boardFactory?: () => readonly number[];
  readonly rng?: () => number;
  readonly onEvent: (ev: SlidingPuzzleEvent) => void;
}

export interface SlidingPuzzleController {
  start(): void;
  pause(): void;
  resume(): void;
  slideTile(index: number): boolean;
  slideDirection(dir: SlideDirection): boolean;
  setPeek(active: boolean): void;
  reset(): void;
  getSnapshot(): SlidingPuzzleSnapshot;
  destroy(): void;
}

const SOLVED_BOARD: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 0];
const MAX_SCORE = 2000;
const HOME_PROGRESS_POINTS = 5;
const TICK_INTERVAL_MS = 100;

export function isSolved3x3(tiles: readonly number[]): boolean {
  if (tiles.length !== 9) return false;
  for (let i = 0; i < 9; i += 1) {
    if (tiles[i] !== SOLVED_BOARD[i]) return false;
  }
  return true;
}

export function isSolvable3x3(tiles: readonly number[]): boolean {
  if (tiles.length !== 9) return false;
  const seen = new Set<number>();
  const nonZero: number[] = [];
  for (const v of tiles) {
    if (!Number.isInteger(v) || v < 0 || v > 8 || seen.has(v)) return false;
    seen.add(v);
    if (v !== 0) nonZero.push(v);
  }
  let inversions = 0;
  for (let i = 0; i < nonZero.length; i += 1) {
    for (let j = i + 1; j < nonZero.length; j += 1) {
      if (nonZero[i]! > nonZero[j]!) inversions += 1;
    }
  }
  return inversions % 2 === 0;
}

function adjacentIndices(index: number): number[] {
  const row = Math.floor(index / 3);
  const col = index % 3;
  const res: number[] = [];
  if (row > 0) res.push(index - 3);
  if (row < 2) res.push(index + 3);
  if (col > 0) res.push(index - 1);
  if (col < 2) res.push(index + 1);
  return res;
}

export function createShuffledBoard(
  steps: number,
  rng: () => number = Math.random,
): number[] {
  const board = [...SOLVED_BOARD];
  let blankIdx = 8;
  let prevBlankIdx = -1;
  const totalSteps = Math.max(8, Math.floor(steps));

  const performStep = (): void => {
    const candidates = adjacentIndices(blankIdx).filter(
      (idx) => idx !== prevBlankIdx,
    );
    const pickPool = candidates.length > 0 ? candidates : adjacentIndices(blankIdx);
    const nextIdx = pickPool[Math.floor(rng() * pickPool.length)]!;
    board[blankIdx] = board[nextIdx]!;
    board[nextIdx] = 0;
    prevBlankIdx = blankIdx;
    blankIdx = nextIdx;
  };

  for (let i = 0; i < totalSteps; i += 1) {
    performStep();
  }

  let guard = 0;
  while (isSolved3x3(board) && guard < 12) {
    performStep();
    performStep();
    guard += 1;
  }

  return board;
}

function countHomeTiles(tiles: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < 8; i += 1) {
    if (tiles[i] === i + 1) count += 1;
  }
  return count;
}

export function createSlidingPuzzleController(
  input: SlidingPuzzleControllerInput,
): SlidingPuzzleController {
  const rng = input.rng ?? Math.random;
  const durationMs = Math.max(5, input.durationSec) * 1000;

  let status: SlidingPuzzleStatus = "idle";
  let tiles: number[] = [];
  let awardedHomeTiles = new Set<number>();
  let score = 0;
  let clears = 0;
  let moves = 0;
  let homePlacements = 0;
  let elapsedMs = 0;
  let peeking = false;
  let lastMovedTile: number | null = null;
  let clearFlash = false;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  const dealBoard = (useInitial: boolean): void => {
    const source =
      useInitial && input.initialBoard && isSolvable3x3(input.initialBoard)
        ? [...input.initialBoard]
        : input.boardFactory
          ? [...input.boardFactory()]
          : createShuffledBoard(input.shuffleSteps, rng);
    tiles = source;
    awardedHomeTiles = new Set<number>();
    for (let i = 0; i < 8; i += 1) {
      if (tiles[i] === i + 1) awardedHomeTiles.add(i + 1);
    }
    lastMovedTile = null;
  };

  const clearTimers = (): void => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (flashTimer !== null) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }
  };

  const startTicker = (): void => {
    if (tickTimer !== null || destroyed) return;
    tickTimer = setInterval(() => {
      if (destroyed || status !== "running") return;
      elapsedMs += TICK_INTERVAL_MS;
      const remainingMs = Math.max(0, durationMs - elapsedMs);
      input.onEvent({ kind: "tick", remainingMs });
      if (elapsedMs >= durationMs) {
        status = "finished";
        peeking = false;
        clearTimers();
        input.onEvent({
          kind: "finish",
          score,
          durationMs: elapsedMs,
          metrics: { clears, moves, homePlacements },
        });
      }
    }, TICK_INTERVAL_MS);
  };

  dealBoard(true);

  const slideTile = (index: number): boolean => {
    if (destroyed || status !== "running") return false;
    if (index < 0 || index >= 9) return false;
    const tileVal = tiles[index]!;
    if (tileVal === 0) return false;

    const blankIdx = tiles.indexOf(0);
    const r1 = Math.floor(index / 3);
    const c1 = index % 3;
    const r2 = Math.floor(blankIdx / 3);
    const c2 = blankIdx % 3;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return false;

    tiles[blankIdx] = tileVal;
    tiles[index] = 0;
    moves += 1;
    lastMovedTile = tileVal;
    peeking = false;

    let appliedDelta = 0;
    let homeBonus = false;
    if (blankIdx === tileVal - 1 && !awardedHomeTiles.has(tileVal)) {
      awardedHomeTiles.add(tileVal);
      homePlacements += 1;
      homeBonus = true;
      const prev = score;
      score = Math.min(MAX_SCORE, score + HOME_PROGRESS_POINTS);
      appliedDelta += score - prev;
    }

    if (isSolved3x3(tiles)) {
      clears += 1;
      const prev = score;
      score = Math.min(MAX_SCORE, score + input.clearPoints);
      const clearDelta = score - prev;
      appliedDelta += clearDelta;
      clearFlash = true;
      if (flashTimer !== null) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        flashTimer = null;
        clearFlash = false;
        if (!destroyed) input.onEvent({ kind: "state" });
      }, 420);
      dealBoard(false);
      input.onEvent({
        kind: "clear",
        clears,
        delta: appliedDelta,
        score,
      });
      return true;
    }

    input.onEvent({
      kind: "slide",
      tile: tileVal,
      homeBonus,
      delta: appliedDelta,
      score,
    });
    return true;
  };

  return {
    start(): void {
      if (destroyed) return;
      clearTimers();
      status = "running";
      score = 0;
      clears = 0;
      moves = 0;
      homePlacements = 0;
      elapsedMs = 0;
      peeking = false;
      clearFlash = false;
      dealBoard(true);
      input.onEvent({ kind: "state" });
      startTicker();
    },
    pause(): void {
      if (status !== "running") return;
      status = "paused";
      clearTimers();
      input.onEvent({ kind: "state" });
    },
    resume(): void {
      if (status !== "paused" || destroyed) return;
      status = "running";
      input.onEvent({ kind: "state" });
      startTicker();
    },
    slideTile,
    slideDirection(dir: SlideDirection): boolean {
      if (destroyed || status !== "running") return false;
      const blankIdx = tiles.indexOf(0);
      const br = Math.floor(blankIdx / 3);
      const bc = blankIdx % 3;
      let tr = br;
      let tc = bc;
      if (dir === "left") tc = bc + 1;
      else if (dir === "right") tc = bc - 1;
      else if (dir === "up") tr = br + 1;
      else if (dir === "down") tr = br - 1;
      if (tr < 0 || tr > 2 || tc < 0 || tc > 2) return false;
      return slideTile(tr * 3 + tc);
    },
    setPeek(active: boolean): void {
      if (destroyed || status === "finished") return;
      if (peeking === active) return;
      peeking = active;
      input.onEvent({ kind: "state" });
    },
    reset(): void {
      clearTimers();
      status = "idle";
      score = 0;
      clears = 0;
      moves = 0;
      homePlacements = 0;
      elapsedMs = 0;
      peeking = false;
      clearFlash = false;
      dealBoard(true);
      input.onEvent({ kind: "state" });
    },
    getSnapshot(): SlidingPuzzleSnapshot {
      return {
        status,
        tiles: [...tiles],
        score,
        clears,
        moves,
        homeCount: countHomeTiles(tiles),
        remainingMs: Math.max(0, durationMs - elapsedMs),
        durationMs,
        peeking,
        lastMovedTile,
        clearFlash,
      };
    },
    destroy(): void {
      destroyed = true;
      clearTimers();
    },
  };
}
