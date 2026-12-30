export type LinkMatchStatus = "idle" | "running" | "paused" | "finished";

export interface CellPos {
  readonly r: number;
  readonly c: number;
}

export type LinkMatchEvent =
  | { kind: "state" }
  | {
      kind: "match";
      path: readonly CellPos[];
      delta: number;
      score: number;
      combo: number;
      clearedBoard: boolean;
    }
  | { kind: "miss" }
  | { kind: "reshuffle"; reshuffles: number }
  | { kind: "tick"; remainingMs: number }
  | {
      kind: "finish";
      score: number;
      durationMs: number;
      metrics: {
        matches: number;
        clears: number;
        maxCombo: number;
        reshuffles: number;
      };
    };

export interface LinkMatchSnapshot {
  readonly status: LinkMatchStatus;
  readonly grid: readonly (readonly (number | null)[])[];
  readonly selected: CellPos | null;
  readonly activePath: readonly CellPos[] | null;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly clears: number;
  readonly reshuffles: number;
  readonly remainingTiles: number;
  readonly remainingMs: number;
  readonly durationMs: number;
}

export interface LinkMatchControllerInput {
  readonly durationSec: number;
  readonly matchPoints: number;
  readonly clearBonus: number;
  readonly initialGrid?: readonly (readonly (number | null)[])[];
  readonly rng?: () => number;
  readonly onEvent: (ev: LinkMatchEvent) => void;
}

export interface LinkMatchController {
  start(): void;
  pause(): void;
  resume(): void;
  selectCell(r: number, c: number): boolean;
  reset(): void;
  getSnapshot(): LinkMatchSnapshot;
  destroy(): void;
}

const BOARD_SIZE = 6;
const PADDED_SIZE = BOARD_SIZE + 2; // 8x8 padded with outer empty ring
const TILE_TYPES = 6;
const MAX_SCORE = 2000;
const STREAK_BONUS = 5;
const TICK_INTERVAL_MS = 100;
const PATH_FLASH_MS = 240;

const DIRS: readonly { dr: number; dc: number; axis: "h" | "v" }[] = [
  { dr: -1, dc: 0, axis: "v" },
  { dr: 1, dc: 0, axis: "v" },
  { dr: 0, dc: -1, axis: "h" },
  { dr: 0, dc: 1, axis: "h" },
];

function isBlockedPadded(
  grid: readonly (readonly (number | null)[])[],
  pr: number,
  pc: number,
): boolean {
  if (pr <= 0 || pr >= PADDED_SIZE - 1 || pc <= 0 || pc >= PADDED_SIZE - 1) {
    return false;
  }
  return grid[pr - 1]?.[pc - 1] !== null;
}

/**
 * Finds an orthogonal link path between `a` and `b` using at most 2 turns,
 * routing across empty cells or the padded 8x8 outer border (r/c = -1 or 6).
 * Returns simplified corner waypoints in board coordinates, or `null`.
 */
export function findLinkPath(
  grid: readonly (readonly (number | null)[])[],
  a: CellPos,
  b: CellPos,
): readonly CellPos[] | null {
  if (
    a.r < 0 ||
    a.r >= BOARD_SIZE ||
    a.c < 0 ||
    a.c >= BOARD_SIZE ||
    b.r < 0 ||
    b.r >= BOARD_SIZE ||
    b.c < 0 ||
    b.c >= BOARD_SIZE
  ) {
    return null;
  }
  if (a.r === b.r && a.c === b.c) return null;
  const typeA = grid[a.r]?.[a.c] ?? null;
  const typeB = grid[b.r]?.[b.c] ?? null;
  if (typeA === null || typeB === null || typeA !== typeB) return null;

  const sr = a.r + 1;
  const sc = a.c + 1;
  const tr = b.r + 1;
  const tc = b.c + 1;

  interface RayNode {
    pr: number;
    pc: number;
    axis: "h" | "v";
    corner1?: CellPos;
  }

  // Layer 0: straight rays from start (0 turns)
  const layer0: RayNode[] = [];
  const seen0 = new Set<string>();
  for (const d of DIRS) {
    let nr = sr + d.dr;
    let nc = sc + d.dc;
    while (nr >= 0 && nr < PADDED_SIZE && nc >= 0 && nc < PADDED_SIZE) {
      if (nr === tr && nc === tc) {
        return [a, b];
      }
      if (isBlockedPadded(grid, nr, nc)) break;
      const key = `${nr},${nc},${d.axis}`;
      if (!seen0.has(key)) {
        seen0.add(key);
        layer0.push({ pr: nr, pc: nc, axis: d.axis });
      }
      nr += d.dr;
      nc += d.dc;
    }
  }

  // Layer 1: perpendicular rays from layer0 cells (1 turn)
  const layer1: RayNode[] = [];
  const seen1 = new Set<string>();
  for (const node of layer0) {
    const corner1: CellPos = { r: node.pr - 1, c: node.pc - 1 };
    for (const d of DIRS) {
      if (d.axis === node.axis) continue;
      let nr = node.pr + d.dr;
      let nc = node.pc + d.dc;
      while (nr >= 0 && nr < PADDED_SIZE && nc >= 0 && nc < PADDED_SIZE) {
        if (nr === tr && nc === tc) {
          return [a, corner1, b];
        }
        if (isBlockedPadded(grid, nr, nc)) break;
        const key = `${nr},${nc},${d.axis}`;
        if (!seen1.has(key)) {
          seen1.add(key);
          layer1.push({ pr: nr, pc: nc, axis: d.axis, corner1 });
        }
        nr += d.dr;
        nc += d.dc;
      }
    }
  }

  // Layer 2: perpendicular rays from layer1 cells (2 turns)
  for (const node of layer1) {
    const corner2: CellPos = { r: node.pr - 1, c: node.pc - 1 };
    for (const d of DIRS) {
      if (d.axis === node.axis) continue;
      let nr = node.pr + d.dr;
      let nc = node.pc + d.dc;
      while (nr >= 0 && nr < PADDED_SIZE && nc >= 0 && nc < PADDED_SIZE) {
        if (nr === tr && nc === tc) {
          return [a, node.corner1!, corner2, b];
        }
        if (isBlockedPadded(grid, nr, nc)) break;
        nr += d.dr;
        nc += d.dc;
      }
    }
  }

  return null;
}

export function hasAnyValidLink(
  grid: readonly (readonly (number | null)[])[],
): boolean {
  const byType: CellPos[][] = Array.from({ length: TILE_TYPES }, () => []);
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const v = grid[r]?.[c] ?? null;
      if (v !== null && v >= 0 && v < TILE_TYPES) {
        byType[v]!.push({ r, c });
      }
    }
  }
  for (const cells of byType) {
    for (let i = 0; i < cells.length; i += 1) {
      for (let j = i + 1; j < cells.length; j += 1) {
        if (findLinkPath(grid, cells[i]!, cells[j]!) !== null) return true;
      }
    }
  }
  return false;
}

function shuffleInPlace<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
}

function cloneGrid(
  src: readonly (readonly (number | null)[])[],
): (number | null)[][] {
  return src.map((row) => [...row]);
}

function countRemaining(grid: readonly (readonly (number | null)[])[]): number {
  let count = 0;
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (grid[r]?.[c] !== null) count += 1;
    }
  }
  return count;
}

function reshuffleRemainingGrid(
  grid: (number | null)[][],
  rng: () => number,
): void {
  const coords: CellPos[] = [];
  const values: number[] = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const v = grid[r]![c]!;
      if (v !== null) {
        coords.push({ r, c });
        values.push(v);
      }
    }
  }
  if (coords.length < 2) return;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    shuffleInPlace(values, rng);
    for (let i = 0; i < coords.length; i += 1) {
      grid[coords[i]!.r]![coords[i]!.c] = values[i]!;
    }
    if (hasAnyValidLink(grid)) return;
  }

  // Deterministic fallback: sort values so identical pairs sit adjacent in row-major order
  values.sort((x, y) => x - y);
  for (let i = 0; i < coords.length; i += 1) {
    grid[coords[i]!.r]![coords[i]!.c] = values[i]!;
  }
}

function createFreshGrid(rng: () => number): (number | null)[][] {
  // 36 cells = 18 pairs = 3 pairs per type (0..5)
  const values: number[] = [];
  for (let t = 0; t < TILE_TYPES; t += 1) {
    for (let k = 0; k < 6; k += 1) values.push(t);
  }
  const grid: (number | null)[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => null),
  );
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      grid[r]![c] = values[r * BOARD_SIZE + c]!;
    }
  }
  reshuffleRemainingGrid(grid, rng);
  return grid;
}

export function createLinkMatchController(
  input: LinkMatchControllerInput,
): LinkMatchController {
  const rng = input.rng ?? Math.random;
  const durationMs = Math.max(5, input.durationSec) * 1000;

  let status: LinkMatchStatus = "idle";
  let grid: (number | null)[][] = input.initialGrid
    ? cloneGrid(input.initialGrid)
    : createFreshGrid(rng);
  let selected: CellPos | null = null;
  let activePath: readonly CellPos[] | null = null;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let matches = 0;
  let clears = 0;
  let reshuffles = 0;
  let elapsedMs = 0;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let pathTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  const clearTimers = (): void => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (pathTimer !== null) {
      clearTimeout(pathTimer);
      pathTimer = null;
    }
  };

  const ensurePlayableBoard = (): boolean => {
    if (countRemaining(grid) === 0) return false;
    if (hasAnyValidLink(grid)) return false;
    reshuffleRemainingGrid(grid, rng);
    reshuffles += 1;
    return true;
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
        selected = null;
        activePath = null;
        clearTimers();
        input.onEvent({
          kind: "finish",
          score,
          durationMs: elapsedMs,
          metrics: { matches, clears, maxCombo, reshuffles },
        });
      }
    }, TICK_INTERVAL_MS);
  };

  return {
    start(): void {
      if (destroyed) return;
      clearTimers();
      status = "running";
      score = 0;
      combo = 0;
      maxCombo = 0;
      matches = 0;
      clears = 0;
      reshuffles = 0;
      elapsedMs = 0;
      selected = null;
      activePath = null;
      grid = input.initialGrid
        ? cloneGrid(input.initialGrid)
        : createFreshGrid(rng);
      const didReshuffle = ensurePlayableBoard();
      input.onEvent({ kind: "state" });
      if (didReshuffle) {
        input.onEvent({ kind: "reshuffle", reshuffles });
      }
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
    selectCell(r: number, c: number): boolean {
      if (destroyed || status !== "running") return false;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return false;
      if (grid[r]![c] === null) return false;

      if (!selected) {
        selected = { r, c };
        input.onEvent({ kind: "state" });
        return true;
      }

      if (selected.r === r && selected.c === c) {
        selected = null;
        input.onEvent({ kind: "state" });
        return true;
      }

      const path = findLinkPath(grid, selected, { r, c });
      if (!path) {
        combo = 0;
        selected = { r, c };
        input.onEvent({ kind: "miss" });
        return true;
      }

      // Valid match
      grid[selected.r]![selected.c] = null;
      grid[r]![c] = null;
      selected = null;
      matches += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;

      const streakBonus = combo >= 2 ? STREAK_BONUS : 0;
      let rawGain = input.matchPoints + streakBonus;
      let clearedBoard = false;

      if (countRemaining(grid) === 0) {
        clearedBoard = true;
        clears += 1;
        rawGain += input.clearBonus;
        grid = createFreshGrid(rng);
      }

      const prevScore = score;
      score = Math.min(MAX_SCORE, score + rawGain);
      const appliedDelta = score - prevScore;

      activePath = path;
      if (pathTimer !== null) clearTimeout(pathTimer);
      pathTimer = setTimeout(() => {
        pathTimer = null;
        activePath = null;
        if (!destroyed) input.onEvent({ kind: "state" });
      }, PATH_FLASH_MS);

      let didReshuffle = false;
      if (!clearedBoard) {
        didReshuffle = ensurePlayableBoard();
      }

      input.onEvent({
        kind: "match",
        path,
        delta: appliedDelta,
        score,
        combo,
        clearedBoard,
      });
      if (didReshuffle) {
        input.onEvent({ kind: "reshuffle", reshuffles });
      }
      return true;
    },
    reset(): void {
      clearTimers();
      status = "idle";
      score = 0;
      combo = 0;
      maxCombo = 0;
      matches = 0;
      clears = 0;
      reshuffles = 0;
      elapsedMs = 0;
      selected = null;
      activePath = null;
      grid = input.initialGrid
        ? cloneGrid(input.initialGrid)
        : createFreshGrid(rng);
      input.onEvent({ kind: "state" });
    },
    getSnapshot(): LinkMatchSnapshot {
      return {
        status,
        grid: cloneGrid(grid),
        selected: selected ? { ...selected } : null,
        activePath: activePath ? [...activePath] : null,
        score,
        combo,
        maxCombo,
        clears,
        reshuffles,
        remainingTiles: countRemaining(grid),
        remainingMs: Math.max(0, durationMs - elapsedMs),
        durationMs,
      };
    },
    destroy(): void {
      destroyed = true;
      clearTimers();
    },
  };
}
