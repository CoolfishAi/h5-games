import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  bindSkinCssVars,
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";
import {
  DEFAULT_REVERSI_BLITZ_SKIN,
  engineParamsSchema,
  resolveReversiBlitzSkin,
  reversiBlitzEngineParamsSchema,
  reversiBlitzManifest,
  type ReversiBlitzEngineParams,
  type ReversiBlitzSkinConfig,
} from "./manifest.js";

export const REVERSI_SIZE = 4;
export const REVERSI_CELL_COUNT = 16;
export const MAX_REVERSI_SCORE = 2000;
export const REVERSI_FLIP_POINTS = 12;
export const REVERSI_WIN_BONUS = 45;
export const REVERSI_TIE_BONUS = 20;

export type ReversiCell = 0 | 1 | 2;
export type ReversiPlayer = 1 | 2;

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const CORNERS = new Set<number>([0, 3, 12, 15]);

export function clampReversiScore(value: number): number {
  return Math.max(0, Math.min(MAX_REVERSI_SCORE, Math.round(value)));
}

export function createInitialReversiBoard(variant = 0): ReversiCell[] {
  const board: ReversiCell[] = Array.from({ length: REVERSI_CELL_COUNT }, () => 0);
  if (variant % 2 === 0) {
    board[5] = 2; // (1,1) Obsidian
    board[6] = 1; // (1,2) Gold
    board[9] = 1; // (2,1) Gold
    board[10] = 2; // (2,2) Obsidian
  } else {
    board[5] = 1; // (1,1) Gold
    board[6] = 2; // (1,2) Obsidian
    board[9] = 2; // (2,1) Obsidian
    board[10] = 1; // (2,2) Gold
  }
  return board;
}

export function countReversiDiscs(board: readonly ReversiCell[]): {
  readonly gold: number;
  readonly obsidian: number;
  readonly empty: number;
} {
  let gold = 0;
  let obsidian = 0;
  let empty = 0;
  for (const cell of board) {
    if (cell === 1) gold += 1;
    else if (cell === 2) obsidian += 1;
    else empty += 1;
  }
  return { gold, obsidian, empty };
}

export function getReversiFlips(
  board: readonly ReversiCell[],
  index: number,
  player: ReversiPlayer,
): number[] {
  if (board.length !== REVERSI_CELL_COUNT) return [];
  if (index < 0 || index >= REVERSI_CELL_COUNT) return [];
  if (board[index] !== 0) return [];

  const opponent: ReversiPlayer = player === 1 ? 2 : 1;
  const startR = Math.floor(index / REVERSI_SIZE);
  const startC = index % REVERSI_SIZE;
  const allFlips: number[] = [];

  for (const [dr, dc] of DIRECTIONS) {
    let r = startR + dr;
    let c = startC + dc;
    const ray: number[] = [];
    while (r >= 0 && r < REVERSI_SIZE && c >= 0 && c < REVERSI_SIZE) {
      const idx = r * REVERSI_SIZE + c;
      const cell = board[idx];
      if (cell === opponent) {
        ray.push(idx);
      } else if (cell === player) {
        if (ray.length > 0) {
          allFlips.push(...ray);
        }
        break;
      } else {
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return allFlips;
}

export function getValidReversiMoves(
  board: readonly ReversiCell[],
  player: ReversiPlayer,
): Map<number, number[]> {
  const moves = new Map<number, number[]>();
  for (let i = 0; i < REVERSI_CELL_COUNT; i += 1) {
    if (board[i] !== 0) continue;
    const flips = getReversiFlips(board, i, player);
    if (flips.length > 0) {
      moves.set(i, flips);
    }
  }
  return moves;
}

export function applyReversiMove(
  board: readonly ReversiCell[],
  index: number,
  player: ReversiPlayer,
): { readonly board: ReversiCell[]; readonly flipped: number[] } | null {
  const flipped = getReversiFlips(board, index, player);
  if (flipped.length === 0) return null;
  const next = [...board];
  next[index] = player;
  for (const idx of flipped) {
    next[idx] = player;
  }
  return { board: next, flipped };
}

/**
 * Brisk tactical AI for Obsidian (player 2): picks legal captures decisively
 * while allowing clever Gold players to fight for corners and win boards.
 */
export function chooseAiReversiMove(
  board: readonly ReversiCell[],
  turnCounter = 0,
): number | null {
  const moves = [...getValidReversiMoves(board, 2).entries()];
  if (moves.length === 0) return null;

  const nonCornerMoves = moves.filter(([idx]) => !CORNERS.has(idx));
  const pool = nonCornerMoves.length > 0 ? nonCornerMoves : moves;
  pool.sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);

  // Pick top or second-best candidate deterministically for lively variety
  const pickIdx = pool.length > 1 && turnCounter % 3 === 2 ? 1 : 0;
  return pool[pickIdx]?.[0] ?? pool[0]![0];
}

export class ReversiBlitzController {
  boardNumber = 1;
  boardsWon = 0;
  boardsCompleted = 0;
  board: ReversiCell[] = createInitialReversiBoard(0);
  turn: ReversiPlayer = 1;
  lastFlipped = new Set<number>();
  statusMessage = "执金先手，点选发光格夹击翻转黑子";

  private aiTurnCount = 0;
  private aiTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly aiDelayMs = 240,
    now: () => number = () => Date.now(),
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_REVERSI_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({
        boardsWon: this.boardsWon,
        boardsCompleted: this.boardsCompleted,
      }),
      onFinish: () => {
        this.clearAiTimer();
        this.onUi?.();
      },
    });
  }

  get phase(): ScoreTimerPhase {
    return this.timer.getSnapshot().phase;
  }

  get score(): number {
    return this.timer.getSnapshot().score;
  }

  set score(value: number) {
    this.timer.setScore(value);
  }

  get combo(): number {
    return this.timer.getSnapshot().combo;
  }

  set combo(value: number) {
    this.timer.setScore(this.score, value);
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  getValidPlayerMoves(): Map<number, number[]> {
    return this.turn === 1 ? getValidReversiMoves(this.board, 1) : new Map();
  }

  private clearAiTimer(): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private scheduleAiMove(): void {
    this.clearAiTimer();
    if (this.phase !== "playing" || this.turn !== 2) return;
    if (this.aiDelayMs <= 0) {
      this.stepAiTurn();
      return;
    }
    this.aiTimer = setTimeout(() => {
      this.aiTimer = null;
      this.stepAiTurn();
    }, this.aiDelayMs);
  }

  private finishCurrentBoard(): void {
    const counts = countReversiDiscs(this.board);
    this.boardsCompleted += 1;
    let bonus = 0;
    let nextCombo = this.combo;
    let resetCombo = false;
    if (counts.gold > counts.obsidian) {
      this.boardsWon += 1;
      nextCombo += 1;
      bonus = REVERSI_WIN_BONUS;
      this.statusMessage = `金子胜出 (${counts.gold}:${counts.obsidian}) +${bonus}！开启第 ${this.boardNumber + 1} 盘`;
    } else if (counts.gold === counts.obsidian) {
      bonus = REVERSI_TIE_BONUS;
      this.statusMessage = `势均力敌 (${counts.gold}:${counts.obsidian}) +${bonus}！开启第 ${this.boardNumber + 1} 盘`;
    } else {
      resetCombo = true;
      this.statusMessage = `黑子险胜 (${counts.gold}:${counts.obsidian})，换新盘再战！`;
    }

    this.boardNumber += 1;
    this.board = createInitialReversiBoard(this.boardNumber - 1);
    this.turn = 1;
    this.lastFlipped.clear();
    this.clearAiTimer();
    if (bonus > 0) {
      this.timer.addScore(bonus, nextCombo);
    } else if (resetCombo) {
      this.timer.resetCombo({ emit: true });
    }
  }

  private advanceTurnAfter(mover: ReversiPlayer): void {
    const other: ReversiPlayer = mover === 1 ? 2 : 1;
    const otherMoves = getValidReversiMoves(this.board, other);
    if (otherMoves.size > 0) {
      this.turn = other;
      if (other === 2) {
        this.statusMessage = "黑子应招中...";
        this.scheduleAiMove();
      }
      return;
    }

    const sameMoves = getValidReversiMoves(this.board, mover);
    if (sameMoves.size > 0) {
      this.turn = mover;
      if (mover === 1) {
        this.statusMessage = "黑子无步可走，金子连下！";
      } else {
        this.statusMessage = "金子无步可走，黑子连下！";
        this.scheduleAiMove();
      }
      return;
    }

    this.finishCurrentBoard();
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.clearAiTimer();
    this.boardNumber = 1;
    this.boardsWon = 0;
    this.boardsCompleted = 0;
    this.aiTurnCount = 0;
    this.board = createInitialReversiBoard(0);
    this.turn = 1;
    this.lastFlipped.clear();
    this.statusMessage = "执金先手，点选发光格夹击翻转黑子";
    this.timer.start();
    this.onUi?.();
  }

  placePlayerDisc(index: number): boolean {
    if (!this.timer.syncClock() || this.turn !== 1) return false;
    const result = applyReversiMove(this.board, index, 1);
    if (!result) return false;

    this.board = result.board;
    this.lastFlipped = new Set(result.flipped);
    const nextCombo = this.combo + 1;
    const comboBonus = Math.min(18, Math.max(0, nextCombo - 1) * 3);
    const gained = result.flipped.length * REVERSI_FLIP_POINTS + comboBonus;
    this.statusMessage = `翻转 ${result.flipped.length} 子 +${gained}`;
    this.timer.addScore(gained, nextCombo);

    this.advanceTurnAfter(1);
    this.onUi?.();
    return true;
  }

  stepAiTurn(): boolean {
    if (!this.timer.syncClock() || this.turn !== 2) return false;
    this.clearAiTimer();
    const aiMove = chooseAiReversiMove(this.board, this.aiTurnCount);
    this.aiTurnCount += 1;
    if (aiMove === null) {
      this.advanceTurnAfter(2);
      this.onUi?.();
      return false;
    }

    const result = applyReversiMove(this.board, aiMove, 2);
    if (!result) return false;
    this.board = result.board;
    this.lastFlipped = new Set(result.flipped);
    this.statusMessage = `黑子落子翻 ${result.flipped.length} 枚，轮到金子`;
    this.advanceTurnAfter(2);
    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    this.timer.tick(ms);
  }

  pause(): void {
    if (this.timer.isDestroyed || this.phase !== "playing") return;
    this.timer.pause();
    this.clearAiTimer();
    this.onUi?.();
  }

  resume(): void {
    if (this.timer.isDestroyed || this.phase !== "paused") return;
    this.timer.resume();
    if (
      this.timer.getSnapshot().phase === "playing" &&
      this.turn === 2 &&
      this.aiTimer === null
    ) {
      this.scheduleAiMove();
    }
    this.onUi?.();
  }

  reset(): void {
    if (this.timer.isDestroyed) return;
    this.clearAiTimer();
    this.boardNumber = 1;
    this.boardsWon = 0;
    this.boardsCompleted = 0;
    this.board = createInitialReversiBoard(0);
    this.turn = 1;
    this.lastFlipped.clear();
    this.statusMessage = "执金先手，点选发光格夹击翻转黑子";
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.stop();
    this.clearAiTimer();
  }

  destroy(): void {
    this.timer.destroy();
    this.clearAiTimer();
  }
}

export const reversiBlitzModule: GameModule = {
  manifest: reversiBlitzManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: ReversiBlitzSkinConfig = resolveReversiBlitzSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "reversi-blitz";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px 14px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const countPill = doc.createElement("span");
    const turnPill = doc.createElement("span");
    topBar.appendChild(countPill);
    topBar.appendChild(turnPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:12px;font-weight:700;text-align:center;";

    const legendRow = doc.createElement("div");
    legendRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;font-weight:700;";
    const boardTag = doc.createElement("span");
    const winTag = doc.createElement("span");
    legendRow.appendChild(boardTag);
    legendRow.appendChild(winTag);

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      const counts = countReversiDiscs(ctrl.board);
      const validMoves = ctrl.getValidPlayerMoves();

      countPill.textContent = `● 金子 ${counts.gold}  vs  黑子 ${counts.obsidian}`;
      countPill.style.cssText = `padding:5px 11px;border-radius:999px;background:rgba(6,24,26,0.86);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;

      turnPill.textContent = ctrl.turn === 1 ? "轮到金子" : "黑子思考";
      turnPill.style.cssText = `padding:5px 11px;border-radius:999px;background:rgba(6,24,26,0.86);border:1px solid ${ctrl.turn === 1 ? skin.accentColor : "rgba(148,163,184,0.4)"};color:${ctrl.turn === 1 ? skin.accentColor : "#CBD5E1"};`;

      boardFrame.style.cssText = `display:grid;grid-template-columns:repeat(4,62px);grid-template-rows:repeat(4,62px);gap:6px;padding:10px;border-radius:20px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.48);`;
      boardFrame.textContent = "";

      for (let i = 0; i < REVERSI_CELL_COUNT; i += 1) {
        const cellVal = ctrl.board[i] ?? 0;
        const flips = validMoves.get(i);
        const isValid = flips !== undefined && flips.length > 0;
        const isRecentFlip = ctrl.lastFlipped.has(i);
        const r = Math.floor(i / REVERSI_SIZE);
        const c = i % REVERSI_SIZE;

        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["cellIndex"] = String(i);
        btn.dataset["cellVal"] = String(cellVal);
        if (isValid) {
          btn.dataset["validMove"] = String(flips.length);
        }
        btn.setAttribute(
          "aria-label",
          `第${r + 1}行第${c + 1}列${cellVal === 1 ? "金子" : cellVal === 2 ? "黑子" : isValid ? `可落子翻${flips.length}枚` : "空位"}`,
        );

        btn.style.cssText = `width:62px;height:62px;border-radius:14px;border:${isValid ? `2px solid ${skin.accentColor}` : `1px solid ${skin.themePrimary}66`};background:${isValid ? `${skin.themePrimary}44` : "rgba(6,24,26,0.58)"};display:flex;align-items:center;justify-content:center;cursor:${isValid ? "pointer" : "default"};padding:0;box-shadow:${isValid ? `0 0 12px ${skin.accentColor}66` : "inset 0 2px 6px rgba(0,0,0,0.35)"};`;

        if (cellVal === 1 || cellVal === 2) {
          const disc = doc.createElement("span");
          disc.style.cssText =
            cellVal === 1
              ? `width:44px;height:44px;border-radius:999px;background:radial-gradient(circle at 32% 28%,#FFFBEB 0%,${skin.accentColor} 45%,#B45309 100%);border:2px solid #FEF08A;box-shadow:${isRecentFlip ? `0 0 14px ${skin.accentColor}` : "0 4px 10px rgba(0,0,0,0.45)"};display:block;`
              : `width:44px;height:44px;border-radius:999px;background:radial-gradient(circle at 32% 28%,#475569 0%,#1E293B 45%,#020617 100%);border:2px solid rgba(148,163,184,0.45);box-shadow:${isRecentFlip ? "0 0 12px rgba(148,163,184,0.75)" : "0 4px 10px rgba(0,0,0,0.55)"};display:block;`;
          btn.appendChild(disc);
        } else if (isValid) {
          const ring = doc.createElement("span");
          ring.textContent = `+${flips.length}`;
          ring.style.cssText = `width:34px;height:34px;border-radius:999px;border:2px dashed ${skin.accentColor};color:${skin.accentColor};font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.22);`;
          btn.appendChild(ring);
          btn.addEventListener("click", () => ctrl.placePlayerDisc(i));
        }

        boardFrame.appendChild(btn);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      boardTag.textContent = `第 ${ctrl.boardNumber} 盘 · 胜 ${ctrl.boardsWon} 局`;
      boardTag.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(6,24,26,0.76);border:1px solid ${skin.themePrimary}88;color:#E2E8F0;`;
      winTag.textContent = `翻子 +${REVERSI_FLIP_POINTS} · 胜盘 +${REVERSI_WIN_BONUS}`;
      winTag.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(6,24,26,0.76);color:${skin.accentColor};`;
    };

    const ctrl = new ReversiBlitzController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    root.appendChild(topBar);
    root.appendChild(boardFrame);
    root.appendChild(statusLine);
    root.appendChild(legendRow);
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
        skin = resolveReversiBlitzSkin(nextSkin);
        sync();
      },
      dispatch: (_command: ShellCommand) => {},
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_REVERSI_BLITZ_SKIN,
  engineParamsSchema,
  resolveReversiBlitzSkin,
  reversiBlitzEngineParamsSchema,
  reversiBlitzManifest,
  type ReversiBlitzEngineParams,
  type ReversiBlitzSkinConfig,
};
