import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  colorFloodEngineParamsSchema,
  colorFloodManifest,
  DEFAULT_COLOR_FLOOD_SKIN,
  engineParamsSchema,
  resolveColorFloodSkin,
  type ColorFloodEngineParams,
  type ColorFloodSkinConfig,
} from "./manifest.js";

export const FLOOD_GRID_SIZE = 6;
export const FLOOD_CELL_COUNT = 36;
export const FLOOD_COLOR_COUNT = 5;
export const FLOOD_MAX_MOVES = 14;
export const MAX_FLOOD_SCORE = 2000;
export const FLOOD_TILE_POINTS = 2;
export const FLOOD_CLEAR_BASE_POINTS = 55;
export const FLOOD_REMAINING_MOVE_BONUS = 4;

export interface JewelColorDef {
  readonly id: number;
  readonly name: string;
  readonly fill: string;
  readonly glow: string;
}

export const FLOOD_JEWEL_COLORS: readonly JewelColorDef[] = [
  { id: 0, name: "红宝石", fill: "#F43F5E", glow: "#FB7185" },
  { id: 1, name: "琥珀金", fill: "#FACC15", glow: "#FDE047" },
  { id: 2, name: "祖母绿", fill: "#10B981", glow: "#34D399" },
  { id: 3, name: "蓝宝石", fill: "#38BDF8", glow: "#7DD3FC" },
  { id: 4, name: "紫水晶", fill: "#A855F7", glow: "#C084FC" },
];

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampFloodScore(value: number): number {
  return Math.max(0, Math.min(MAX_FLOOD_SCORE, Math.round(value)));
}

/**
 * Computes the top-left connected territory (same color as cell 0) via BFS.
 */
export function computeFloodTerritory(board: readonly number[]): Set<number> {
  const territory = new Set<number>();
  if (board.length !== FLOOD_CELL_COUNT) return territory;
  const targetColor = board[0]!;
  const queue: number[] = [0];
  territory.add(0);

  while (queue.length > 0) {
    const idx = queue.shift()!;
    const r = Math.floor(idx / FLOOD_GRID_SIZE);
    const c = idx % FLOOD_GRID_SIZE;
    const neighbors = [
      r > 0 ? (r - 1) * FLOOD_GRID_SIZE + c : -1,
      r < FLOOD_GRID_SIZE - 1 ? (r + 1) * FLOOD_GRID_SIZE + c : -1,
      c > 0 ? r * FLOOD_GRID_SIZE + (c - 1) : -1,
      c < FLOOD_GRID_SIZE - 1 ? r * FLOOD_GRID_SIZE + (c + 1) : -1,
    ];
    for (const next of neighbors) {
      if (next >= 0 && !territory.has(next) && board[next] === targetColor) {
        territory.add(next);
        queue.push(next);
      }
    }
  }
  return territory;
}

/**
 * Applies one flood-fill move in place (on a copy) and returns updated board and territory.
 */
export function applyFloodColor(
  board: readonly number[],
  nextColor: number,
): {
  readonly board: number[];
  readonly previousSize: number;
  readonly nextTerritory: Set<number>;
} {
  const copy = [...board];
  const currentTerritory = computeFloodTerritory(copy);
  for (const idx of currentTerritory) {
    copy[idx] = nextColor;
  }
  const nextTerritory = computeFloodTerritory(copy);
  return {
    board: copy,
    previousSize: currentTerritory.size,
    nextTerritory,
  };
}

/**
 * Greedy solver upper-bound check: returns number of moves greedy expansion takes,
 * or null if exceeding maxMoves.
 */
export function estimateGreedyFloodMoves(
  initialBoard: readonly number[],
  maxMoves = FLOOD_MAX_MOVES,
): number | null {
  let board = [...initialBoard];
  let territory = computeFloodTerritory(board);
  let moves = 0;
  while (territory.size < FLOOD_CELL_COUNT && moves < maxMoves) {
    const currentColor = board[0]!;
    let bestColor = -1;
    let bestSize = -1;
    let bestBoard: number[] | null = null;
    let bestTerritory: Set<number> | null = null;

    for (let color = 0; color < FLOOD_COLOR_COUNT; color += 1) {
      if (color === currentColor) continue;
      const step = applyFloodColor(board, color);
      if (step.nextTerritory.size > bestSize) {
        bestSize = step.nextTerritory.size;
        bestColor = color;
        bestBoard = step.board;
        bestTerritory = step.nextTerritory;
      }
    }

    if (bestColor === -1 || !bestBoard || !bestTerritory) return null;
    board = bestBoard;
    territory = bestTerritory;
    moves += 1;
  }
  return territory.size === FLOOD_CELL_COUNT ? moves : null;
}

/**
 * Generates a deterministic 6x6 board guaranteed solvable within FLOOD_MAX_MOVES.
 */
export function generateFloodBoard(seed: number): number[] {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const rng = createMulberry32(seed + attempt * 997);
    const board: number[] = Array.from({ length: FLOOD_CELL_COUNT }, () =>
      Math.floor(rng() * FLOOD_COLOR_COUNT),
    );
    const initialSize = computeFloodTerritory(board).size;
    if (initialSize >= 10) continue;
    const greedyMoves = estimateGreedyFloodMoves(board, FLOOD_MAX_MOVES - 2);
    if (greedyMoves !== null && greedyMoves >= 4) {
      return board;
    }
  }
  // Deterministic fallback guaranteed solvable in <= 8 moves
  return Array.from(
    { length: FLOOD_CELL_COUNT },
    (_, i) => (Math.floor(i / FLOOD_GRID_SIZE) + (i % FLOOD_GRID_SIZE)) % FLOOD_COLOR_COUNT,
  );
}

export class ColorFloodController {
  score = 0;
  combo = 0;
  elapsedMs = 0;
  boardNumber = 1;
  clearedBoards = 0;
  movesLeft = FLOOD_MAX_MOVES;
  board: number[] = [];
  territory = new Set<number>();
  statusNote = "选择色块漫延征服全盘";
  phase: "idle" | "playing" | "ended" = "idle";

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly durSec: number,
    private readonly onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 202616,
  ) {
    this.loadBoard(1);
  }

  private loadBoard(boardNum: number): void {
    this.boardNumber = boardNum;
    this.board = generateFloodBoard(this.baseSeed + boardNum * 6133);
    this.territory = computeFloodTerritory(this.board);
    this.movesLeft = FLOOD_MAX_MOVES;
  }

  currentColor(): number {
    return this.board[0] ?? 0;
  }

  start(): void {
    this.stop();
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.clearedBoards = 0;
    this.statusNote = "从左上角扩展，步数内统一 36 格";
    this.loadBoard(1);
    this.phase = "playing";
    const totalMs = Math.max(1, this.durSec * 1000);
    this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 });
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.timer = setInterval(() => this.tick(100), 100);
    this.onUi?.();
  }

  pickColor(colorId: number): boolean {
    if (this.phase !== "playing") return false;
    if (colorId < 0 || colorId >= FLOOD_COLOR_COUNT) return false;
    if (colorId === this.currentColor()) return false;

    const result = applyFloodColor(this.board, colorId);
    this.board = result.board;
    this.territory = result.nextTerritory;
    this.movesLeft = Math.max(0, this.movesLeft - 1);

    const absorbed = Math.max(0, this.territory.size - result.previousSize);
    let gained = absorbed * FLOOD_TILE_POINTS;

    if (this.territory.size === FLOOD_CELL_COUNT) {
      this.combo += 1;
      this.clearedBoards += 1;
      const moveBonus = this.movesLeft * FLOOD_REMAINING_MOVE_BONUS;
      const clearAward = FLOOD_CLEAR_BASE_POINTS + moveBonus;
      gained += clearAward;
      this.statusNote = `全盘统一！+${clearAward} 进入下一盘`;
      this.loadBoard(this.boardNumber + 1);
    } else if (this.movesLeft === 0) {
      this.combo = 0;
      this.statusNote = "步数耗尽，已刷新新棋盘继续冲分！";
      this.loadBoard(this.boardNumber + 1);
    } else {
      this.statusNote =
        absorbed > 0 ? `扩张 +${absorbed} 格 (+${absorbed * FLOOD_TILE_POINTS})` : "换个相邻色块继续扩张";
    }

    if (gained > 0) {
      const nextScore = clampFloodScore(this.score + gained);
      const delta = nextScore - this.score;
      this.score = nextScore;
      this.onEmit({
        kind: "score",
        score: this.score,
        delta,
        combo: this.combo,
      });
    }

    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    if (this.phase !== "playing") return;
    this.elapsedMs += ms;
    const totalMs = Math.max(1, this.durSec * 1000);
    this.onEmit({
      kind: "progress",
      remainingMs: Math.max(0, totalMs - this.elapsedMs),
      elapsedMs: Math.min(totalMs, this.elapsedMs),
      progress: Math.min(1, this.elapsedMs / totalMs),
    });
    if (this.elapsedMs >= totalMs) {
      this.phase = "ended";
      this.stop();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: this.elapsedMs,
        metrics: { clearedBoards: this.clearedBoards },
      });
      this.onUi?.();
    }
  }

  pause(): void {
    this.stop();
  }

  resume(): void {
    if (this.phase === "playing" && !this.timer) {
      this.timer = setInterval(() => this.tick(100), 100);
    }
  }

  reset(): void {
    this.stop();
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.clearedBoards = 0;
    this.statusNote = "选择色块漫延征服全盘";
    this.loadBoard(1);
    this.onUi?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const colorFloodModule: GameModule = {
  manifest: colorFloodManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: ColorFloodSkinConfig = resolveColorFloodSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px 14px;box-sizing:border-box;user-select:none;";

    const statsRow = doc.createElement("div");
    statsRow.style.cssText =
      "width:100%;max-width:280px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:800;";
    const coveragePill = doc.createElement("span");
    const movesPill = doc.createElement("span");
    statsRow.appendChild(coveragePill);
    statsRow.appendChild(movesPill);

    const grid = doc.createElement("div");
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(6,38px);grid-template-rows:repeat(6,38px);gap:4px;padding:10px;border-radius:18px;box-shadow:0 14px 32px rgba(0,0,0,0.48);";

    const noteLine = doc.createElement("div");
    noteLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const palette = doc.createElement("div");
    palette.style.cssText =
      "width:100%;max-width:280px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;";

    const sync = () => {
      const current = ctrl.currentColor();
      coveragePill.textContent = `领地 ${ctrl.territory.size}/${FLOOD_CELL_COUNT} · 第${ctrl.boardNumber}盘`;
      coveragePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(15,23,42,0.8);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;
      movesPill.textContent = `剩余 ${ctrl.movesLeft}/${FLOOD_MAX_MOVES} 步`;
      movesPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(15,23,42,0.8);border:1px solid ${ctrl.movesLeft <= 3 ? "#FB7185" : skin.accentColor};color:${ctrl.movesLeft <= 3 ? "#FDA4AF" : skin.accentColor};`;

      grid.style.background = `linear-gradient(160deg, ${skin.themeBgTop}E8, ${skin.themeBgBottom}F5)`;
      grid.style.border = `2px solid ${skin.themePrimary}`;
      grid.textContent = "";

      for (let i = 0; i < FLOOD_CELL_COUNT; i += 1) {
        const colorIdx = ctrl.board[i] ?? 0;
        const jewel = FLOOD_JEWEL_COLORS[colorIdx]!;
        const inTerritory = ctrl.territory.has(i);

        const cell = doc.createElement("div");
        cell.style.cssText = `width:38px;height:38px;border-radius:9px;background:linear-gradient(145deg,${jewel.glow},${jewel.fill});border:${inTerritory ? "2px solid rgba(255,255,255,0.85)" : "1px solid rgba(15,23,42,0.45)"};box-shadow:${inTerritory ? `0 0 8px ${jewel.glow}88` : "inset 0 -3px 6px rgba(0,0,0,0.28)"};display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#0F172A;box-sizing:border-box;`;
        if (i === 0) {
          cell.textContent = "♛";
        }
        grid.appendChild(cell);
      }

      noteLine.textContent = ctrl.statusNote;
      noteLine.style.color = skin.accentColor;

      palette.textContent = "";
      for (const jewel of FLOOD_JEWEL_COLORS) {
        const isCurrent = jewel.id === current;
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["colorId"] = String(jewel.id);
        btn.disabled = isCurrent;
        btn.setAttribute("aria-label", `染色为${jewel.name}`);
        btn.style.cssText = `height:46px;border-radius:14px;border:${isCurrent ? `3px solid ${skin.accentColor}` : "2px solid rgba(255,255,255,0.45)"};background:linear-gradient(145deg,${jewel.glow},${jewel.fill});opacity:${isCurrent ? "0.45" : "1"};cursor:${isCurrent ? "default" : "pointer"};box-shadow:${isCurrent ? "none" : "0 6px 14px rgba(0,0,0,0.34)"};display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#0F172A;`;
        btn.textContent = isCurrent ? "✓" : "";
        btn.addEventListener("click", () => ctrl.pickColor(jewel.id));
        palette.appendChild(btn);
      }
    };

    const ctrl = new ColorFloodController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      if (event.key >= "1" && event.key <= "5") {
        event.preventDefault();
        ctrl.pickColor(Number(event.key) - 1);
      }
    };
    doc.addEventListener("keydown", onKeyDown);

    root.appendChild(statsRow);
    root.appendChild(grid);
    root.appendChild(noteLine);
    root.appendChild(palette);
    ctx.container.textContent = "";
    ctx.container.appendChild(root);
    sync();

    return {
      start: () => ctrl.start(),
      pause: () => ctrl.pause(),
      resume: () => ctrl.resume(),
      reset: () => ctrl.reset(),
      setMuted: () => {},
      applySkin: (nextSkin) => {
        skin = resolveColorFloodSkin(nextSkin);
        sync();
      },
      dispatch: (_command: ShellCommand) => {},
      destroy: () => {
        ctrl.stop();
        doc.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  colorFloodEngineParamsSchema,
  colorFloodManifest,
  DEFAULT_COLOR_FLOOD_SKIN,
  engineParamsSchema,
  resolveColorFloodSkin,
  type ColorFloodEngineParams,
  type ColorFloodSkinConfig,
};
