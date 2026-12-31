import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  chessKnightEngineParamsSchema,
  chessKnightManifest,
  DEFAULT_CHESS_KNIGHT_SKIN,
  engineParamsSchema,
  resolveChessKnightSkin,
  type ChessKnightEngineParams,
  type ChessKnightSkinConfig,
} from "./manifest.js";

export const KNIGHT_BOARD_SIZE = 5;
export const KNIGHT_CELL_COUNT = 25;
export const MAX_CHESS_KNIGHT_SCORE = 2000;
export const KNIGHT_JUMP_POINTS = 10;
export const KNIGHT_TREASURE_POINTS = 20;
export const KNIGHT_BOARD_CLEAR_BONUS = 60;

export interface ChessKnightBoardDef {
  readonly id: string;
  readonly name: string;
  readonly start: number;
  readonly treasures: readonly number[];
  readonly solutionPath: readonly number[];
}

const KNIGHT_OFFSETS: readonly (readonly [number, number])[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

export function clampChessKnightScore(value: number): number {
  return Math.max(0, Math.min(MAX_CHESS_KNIGHT_SCORE, Math.round(value)));
}

export function isKnightStep(from: number, to: number): boolean {
  if (from < 0 || from >= KNIGHT_CELL_COUNT || to < 0 || to >= KNIGHT_CELL_COUNT) {
    return false;
  }
  const fr = Math.floor(from / KNIGHT_BOARD_SIZE);
  const fc = from % KNIGHT_BOARD_SIZE;
  const tr = Math.floor(to / KNIGHT_BOARD_SIZE);
  const tc = to % KNIGHT_BOARD_SIZE;
  const dr = Math.abs(fr - tr);
  const dc = Math.abs(fc - tc);
  return (dr === 2 && dc === 1) || (dr === 1 && dc === 2);
}

export function getValidKnightMoves(
  from: number,
  visited: ReadonlySet<number>,
): number[] {
  if (from < 0 || from >= KNIGHT_CELL_COUNT) return [];
  const fr = Math.floor(from / KNIGHT_BOARD_SIZE);
  const fc = from % KNIGHT_BOARD_SIZE;
  const moves: number[] = [];
  for (const [dr, dc] of KNIGHT_OFFSETS) {
    const r = fr + dr;
    const c = fc + dc;
    if (r >= 0 && r < KNIGHT_BOARD_SIZE && c >= 0 && c < KNIGHT_BOARD_SIZE) {
      const idx = r * KNIGHT_BOARD_SIZE + c;
      if (!visited.has(idx)) {
        moves.push(idx);
      }
    }
  }
  return moves.sort((a, b) => a - b);
}

/**
 * Curated bank of 6 5x5 tactical boards where every treasure lies strictly along
 * a verified simple L-move knight chain (100% solvable with zero dead-ends).
 */
export const CHESS_KNIGHT_BOARDS: readonly ChessKnightBoardDef[] = [
  {
    id: "ck-01",
    name: "皇家前哨",
    start: 12,
    treasures: [1, 10, 21, 18, 9],
    solutionPath: [12, 1, 10, 21, 18, 9],
  },
  {
    id: "ck-02",
    name: "紫晶回廊",
    start: 0,
    treasures: [7, 14, 23, 16, 2],
    solutionPath: [0, 7, 14, 23, 16, 5, 2],
  },
  {
    id: "ck-03",
    name: "星辉突袭",
    start: 20,
    treasures: [11, 2, 9, 18, 12],
    solutionPath: [20, 11, 2, 9, 18, 21, 12],
  },
  {
    id: "ck-04",
    name: "双塔奇兵",
    start: 4,
    treasures: [13, 24, 17, 20, 11, 0],
    solutionPath: [4, 13, 24, 17, 20, 11, 0],
  },
  {
    id: "ck-05",
    name: "王座巡礼",
    start: 10,
    treasures: [1, 8, 19, 22, 6, 13],
    solutionPath: [10, 1, 8, 19, 22, 15, 6, 13],
  },
  {
    id: "ck-06",
    name: "百廿加冕",
    start: 24,
    treasures: [13, 4, 7, 0, 11, 15],
    solutionPath: [24, 13, 4, 7, 0, 11, 22, 15],
  },
];

export function verifyKnightBoardSolvable(board: ChessKnightBoardDef): boolean {
  if (board.solutionPath.length < 2) return false;
  if (board.solutionPath[0] !== board.start) return false;
  const seen = new Set<number>([board.start]);
  for (let i = 1; i < board.solutionPath.length; i += 1) {
    const prev = board.solutionPath[i - 1]!;
    const curr = board.solutionPath[i]!;
    if (!isKnightStep(prev, curr) || seen.has(curr)) {
      return false;
    }
    seen.add(curr);
  }
  const treasureSet = new Set(board.treasures);
  if (treasureSet.size !== board.treasures.length || treasureSet.has(board.start)) {
    return false;
  }
  for (const t of board.treasures) {
    if (!seen.has(t)) return false;
  }
  return true;
}

export class ChessKnightController {
  score = 0;
  combo = 0;
  elapsedMs = 0;
  boardIndex = 0;
  clearedBoards = 0;
  knightPos = 12;
  visited = new Set<number>();
  remainingTreasures = new Set<number>();
  statusMessage = "沿发光日字格跃动，收集全部皇家皇冠";
  phase: "idle" | "playing" | "paused" | "ended" = "idle";

  private scoredJumps = new Set<number>();
  private scoredTreasures = new Set<number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastWallMs: number | null = null;
  private destroyed = false;

  constructor(
    private readonly durSec: number,
    private readonly onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.loadBoard(0);
  }

  currentBoard(): ChessKnightBoardDef {
    return CHESS_KNIGHT_BOARDS[this.boardIndex % CHESS_KNIGHT_BOARDS.length]!;
  }

  getValidMoves(): number[] {
    return getValidKnightMoves(this.knightPos, this.visited);
  }

  private loadBoard(index: number): void {
    this.boardIndex = index % CHESS_KNIGHT_BOARDS.length;
    const def = this.currentBoard();
    this.knightPos = def.start;
    this.visited = new Set<number>([def.start]);
    this.remainingTreasures = new Set<number>(def.treasures);
    this.scoredJumps.clear();
    this.scoredTreasures.clear();
  }

  private startInterval(): void {
    if (this.destroyed || this.timer !== null) return;
    this.lastWallMs = this.now();
    this.timer = setInterval(() => {
      if (this.destroyed || this.phase !== "playing") return;
      const cur = this.now();
      const prev = this.lastWallMs ?? cur;
      this.lastWallMs = cur;
      const wallDelta = cur - prev;
      if (Number.isFinite(wallDelta) && wallDelta > 0) {
        this.tick(wallDelta);
      }
    }, 100);
  }

  private syncWallClock(): void {
    if (this.destroyed || this.phase !== "playing" || this.lastWallMs === null) {
      return;
    }
    const cur = this.now();
    const wallDelta = cur - this.lastWallMs;
    this.lastWallMs = cur;
    if (Number.isFinite(wallDelta) && wallDelta > 0) {
      this.tick(wallDelta);
    }
  }

  start(): void {
    if (this.destroyed) return;
    this.stop();
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.clearedBoards = 0;
    this.loadBoard(0);
    this.statusMessage = `${this.currentBoard().name} · 收集 ${this.remainingTreasures.size} 顶皇冠`;
    this.phase = "playing";
    const totalMs = Math.max(1, this.durSec * 1000);
    this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 });
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.startInterval();
    this.onUi?.();
  }

  moveTo(targetIndex: number): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    if (this.visited.has(targetIndex)) return false;
    if (!isKnightStep(this.knightPos, targetIndex)) return false;

    const prevCombo = this.combo;
    this.knightPos = targetIndex;
    this.visited.add(targetIndex);

    let gained = 0;
    if (!this.scoredJumps.has(targetIndex)) {
      this.scoredJumps.add(targetIndex);
      gained += KNIGHT_JUMP_POINTS;
    }

    const grabbedTreasure = this.remainingTreasures.delete(targetIndex);
    if (grabbedTreasure) {
      this.combo += 1;
      if (!this.scoredTreasures.has(targetIndex)) {
        this.scoredTreasures.add(targetIndex);
        const comboBonus = Math.min(20, Math.max(0, this.combo - 1) * 4);
        gained += KNIGHT_TREASURE_POINTS + comboBonus;
      }
    }

    if (this.remainingTreasures.size === 0) {
      this.clearedBoards += 1;
      gained += KNIGHT_BOARD_CLEAR_BONUS;
      const clearedName = this.currentBoard().name;
      this.loadBoard(this.boardIndex + 1);
      this.statusMessage = `「${clearedName}」皇冠全清 +${KNIGHT_BOARD_CLEAR_BONUS}！`;
    } else if (this.getValidMoves().length === 0) {
      this.combo = 0;
      this.statusMessage = "陷入死角！点击「重置本盘」继续夺宝";
    } else if (grabbedTreasure) {
      this.statusMessage = `夺得皇冠！还剩 ${this.remainingTreasures.size} 顶`;
    } else {
      this.statusMessage = `日字奇袭 +${KNIGHT_JUMP_POINTS}，锁定下一顶皇冠`;
    }

    if (gained > 0 || this.combo !== prevCombo) {
      const nextScore = clampChessKnightScore(this.score + gained);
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

  resetCurrentBoard(): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    const def = this.currentBoard();
    const hadCombo = this.combo > 0;
    this.knightPos = def.start;
    this.visited = new Set<number>([def.start]);
    this.remainingTreasures = new Set<number>(def.treasures);
    this.combo = 0;
    this.statusMessage = `已重置「${def.name}」，重新规划路线`;
    if (hadCombo) {
      this.onEmit({ kind: "score", score: this.score, delta: 0, combo: 0 });
    }
    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.elapsedMs += ms;
    const totalMs = Math.max(1, this.durSec * 1000);
    const clampedElapsed = Math.min(totalMs, this.elapsedMs);
    this.onEmit({
      kind: "progress",
      remainingMs: Math.max(0, totalMs - clampedElapsed),
      elapsedMs: clampedElapsed,
      progress: Math.min(1, clampedElapsed / totalMs),
    });
    if (this.elapsedMs >= totalMs) {
      this.elapsedMs = totalMs;
      this.phase = "ended";
      this.stop();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: totalMs,
        metrics: { clearedBoards: this.clearedBoards },
      });
      this.onUi?.();
    }
  }

  pause(): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.syncWallClock();
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.stop();
    this.onUi?.();
  }

  resume(): void {
    if (this.destroyed || this.phase !== "paused") return;
    this.phase = "playing";
    this.startInterval();
    this.onUi?.();
  }

  reset(): void {
    if (this.destroyed) return;
    this.stop();
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.clearedBoards = 0;
    this.loadBoard(0);
    this.statusMessage = "沿发光日字格跃动，收集全部皇家皇冠";
    this.onUi?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.lastWallMs = null;
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
  }
}

export const chessKnightModule: GameModule = {
  manifest: chessKnightManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: ChessKnightSkinConfig = resolveChessKnightSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "chess-knight";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:8px 14px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const boardPill = doc.createElement("span");
    const crownPill = doc.createElement("span");
    topBar.appendChild(boardPill);
    topBar.appendChild(crownPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const clearedPill = doc.createElement("span");
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-board";
    resetBtn.textContent = "↺ 重置本盘";
    controlsRow.appendChild(clearedPill);
    controlsRow.appendChild(resetBtn);

    const sync = () => {
      const def = ctrl.currentBoard();
      const totalTreasures = def.treasures.length;
      const collected = totalTreasures - ctrl.remainingTreasures.size;
      const validSet = new Set<number>(ctrl.getValidMoves());
      const cornered = validSet.size === 0 && ctrl.remainingTreasures.size > 0;

      boardPill.textContent = `第 ${ctrl.clearedBoards + 1} 盘 · ${def.name}`;
      boardPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(11,7,30,0.84);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;

      crownPill.textContent = `♛ 皇冠 ${collected}/${totalTreasures}`;
      crownPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(11,7,30,0.84);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `display:grid;grid-template-columns:repeat(5,48px);grid-template-rows:repeat(5,48px);gap:5px;padding:9px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.5),0 0 22px ${skin.themePrimary}33;`;
      boardFrame.textContent = "";

      for (let i = 0; i < KNIGHT_CELL_COUNT; i += 1) {
        const r = Math.floor(i / KNIGHT_BOARD_SIZE);
        const c = i % KNIGHT_BOARD_SIZE;
        const isLightTile = (r + c) % 2 === 0;
        const isKnight = ctrl.knightPos === i;
        const hasTreasure = ctrl.remainingTreasures.has(i);
        const isVisited = ctrl.visited.has(i) && !isKnight;
        const isValid = validSet.has(i);

        const cell = doc.createElement("button");
        cell.type = "button";
        cell.dataset["cellIndex"] = String(i);
        if (isKnight) cell.dataset["knight"] = "1";
        if (hasTreasure) cell.dataset["treasure"] = "1";
        if (isValid) cell.dataset["validMove"] = "1";

        cell.setAttribute(
          "aria-label",
          `第${r + 1}行第${c + 1}列${isKnight ? "骑士当前位置" : hasTreasure ? (isValid ? "可跃动皇冠宝藏" : "皇冠宝藏") : isValid ? "可跃动日字格" : isVisited ? "已巡游" : "棋格"}`,
        );

        const bg = isKnight
          ? `radial-gradient(circle at 35% 30%,#FFFFFF 0%,${skin.themePrimary} 60%,${skin.themeBgTop} 100%)`
          : isValid && hasTreasure
            ? `linear-gradient(145deg,${skin.accentColor}55,${skin.themePrimary}66)`
            : isValid
              ? `${skin.themePrimary}48`
              : isVisited
                ? "rgba(15,23,42,0.45)"
                : isLightTile
                  ? "rgba(255,255,255,0.11)"
                  : "rgba(11,7,30,0.62)";

        const border = isKnight
          ? `2px solid ${skin.accentColor}`
          : isValid
            ? `2px solid ${skin.accentColor}`
            : hasTreasure
              ? `1px solid ${skin.accentColor}88`
              : `1px solid ${skin.themePrimary}44`;

        cell.style.cssText = `width:48px;height:48px;border-radius:11px;border:${border};background:${bg};color:${isKnight ? "#0F172A" : hasTreasure ? skin.accentColor : isValid ? skin.accentColor : "rgba(148,163,184,0.45)"};font-size:${isKnight ? 25 : hasTreasure ? 20 : 14}px;font-weight:900;display:flex;align-items:center;justify-content:center;cursor:${isValid ? "pointer" : "default"};padding:0;box-shadow:${isKnight ? `0 0 16px ${skin.themePrimary}` : isValid ? `0 0 12px ${skin.accentColor}66` : "none"};`;

        cell.textContent = isKnight
          ? "♘"
          : hasTreasure
            ? "♛"
            : isValid
              ? "✦"
              : isVisited
                ? "•"
                : "";

        if (isValid) {
          cell.addEventListener("click", () => ctrl.moveTo(i));
        }
        boardFrame.appendChild(cell);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = cornered ? "#FDA4AF" : skin.accentColor;

      clearedPill.textContent = `已通关 ${ctrl.clearedBoards} 盘 · 步 +${KNIGHT_JUMP_POINTS} / 冠 +${KNIGHT_TREASURE_POINTS}`;
      clearedPill.style.cssText = `padding:5px 10px;border-radius:999px;background:rgba(11,7,30,0.78);border:1px solid rgba(255,255,255,0.16);color:#E2E8F0;font-size:10px;font-weight:700;`;

      resetBtn.style.cssText = cornered
        ? `height:32px;padding:0 14px;border-radius:999px;border:2px solid #FB7185;background:linear-gradient(135deg,#E11D48,${skin.themePrimary});color:#FFFBEB;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 0 14px rgba(251,113,133,0.65);`
        : `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;
    };

    const ctrl = new ChessKnightController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    resetBtn.addEventListener("click", () => ctrl.resetCurrentBoard());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.resetCurrentBoard();
      }
    };
    doc.addEventListener("keydown", onKeyDown);

    root.appendChild(topBar);
    root.appendChild(boardFrame);
    root.appendChild(statusLine);
    root.appendChild(controlsRow);
    ctx.container.textContent = "";
    ctx.container.appendChild(root);
    sync();

    let destroyed = false;

    return {
      start: () => {
        if (!destroyed) ctrl.start();
      },
      pause: () => {
        if (!destroyed) ctrl.pause();
      },
      resume: () => {
        if (!destroyed) ctrl.resume();
      },
      reset: () => {
        if (!destroyed) ctrl.reset();
      },
      setMuted: () => {},
      applySkin: (nextSkin) => {
        if (destroyed) return;
        skin = resolveChessKnightSkin(nextSkin);
        sync();
      },
      dispatch: (_command: ShellCommand) => {},
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        doc.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  chessKnightEngineParamsSchema,
  chessKnightManifest,
  DEFAULT_CHESS_KNIGHT_SKIN,
  engineParamsSchema,
  resolveChessKnightSkin,
  type ChessKnightEngineParams,
  type ChessKnightSkinConfig,
};
