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
  DEFAULT_GOMOKU_BLITZ_SKIN,
  engineParamsSchema,
  gomokuBlitzEngineParamsSchema,
  gomokuBlitzManifest,
  resolveGomokuBlitzSkin,
  type GomokuBlitzEngineParams,
  type GomokuBlitzSkinConfig,
} from "./manifest.js";

export const GOMOKU_SIZE = 9;
export const GOMOKU_CELL_COUNT = GOMOKU_SIZE * GOMOKU_SIZE;
export const MAX_GOMOKU_BLITZ_SCORE = 2000;
export const GOMOKU_LINE3_POINTS = 12;
export const GOMOKU_LINE4_POINTS = 20;
export const GOMOKU_WIN_POINTS = 50;

export type GomokuStone = 0 | 1 | 2;
export type GomokuActiveStone = 1 | 2;

export const GOMOKU_PLAYER = 1 as const;
export const GOMOKU_AI = 2 as const;

export const GOMOKU_STAR_POINTS: ReadonlySet<number> = new Set([
  2 * GOMOKU_SIZE + 2,
  2 * GOMOKU_SIZE + 6,
  4 * GOMOKU_SIZE + 4,
  6 * GOMOKU_SIZE + 2,
  6 * GOMOKU_SIZE + 6,
]);

const AXES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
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

export function clampGomokuBlitzScore(value: number): number {
  return Math.max(0, Math.min(MAX_GOMOKU_BLITZ_SCORE, Math.round(value)));
}

export function createEmptyGomokuBoard(): GomokuStone[] {
  return Array.from({ length: GOMOKU_CELL_COUNT }, () => 0);
}

export interface GomokuMoveAnalysis {
  readonly maxLen: number;
  readonly winningLine: readonly number[];
}

export function analyzeGomokuMove(
  board: readonly GomokuStone[],
  index: number,
  stone: 1 | 2,
): GomokuMoveAnalysis {
  if (index < 0 || index >= GOMOKU_CELL_COUNT || board.length !== GOMOKU_CELL_COUNT) {
    return { maxLen: 0, winningLine: [] };
  }
  const r0 = Math.floor(index / GOMOKU_SIZE);
  const c0 = index % GOMOKU_SIZE;
  let maxLen = 1;
  let bestLine: number[] = [index];

  for (const [dr, dc] of AXES) {
    const line: number[] = [index];
    for (const sign of [-1, 1] as const) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < GOMOKU_SIZE && c >= 0 && c < GOMOKU_SIZE) {
        const idx = r * GOMOKU_SIZE + c;
        if (board[idx] !== stone) break;
        line.push(idx);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length > maxLen) {
      maxLen = line.length;
      bestLine = line;
    }
  }

  return {
    maxLen,
    winningLine: maxLen >= 5 ? bestLine.sort((a, b) => a - b) : [],
  };
}

export function checkGomokuWinner(
  board: readonly GomokuStone[],
): { readonly winner: GomokuStone; readonly line: readonly number[] } {
  for (let i = 0; i < GOMOKU_CELL_COUNT; i += 1) {
    const stone = board[i];
    if (stone === 1 || stone === 2) {
      const res = analyzeGomokuMove(board, i, stone);
      if (res.maxLen >= 5) {
        return { winner: stone, line: res.winningLine };
      }
    }
  }
  return { winner: 0, line: [] };
}

export function evaluateGomokuCell(
  board: readonly GomokuStone[],
  index: number,
  stone: 1 | 2,
): number {
  if (board[index] !== 0) return -1;
  const r0 = Math.floor(index / GOMOKU_SIZE);
  const c0 = index % GOMOKU_SIZE;
  let total = 0;

  for (const [dr, dc] of AXES) {
    let count = 1;
    let openEnds = 0;

    for (const sign of [-1, 1] as const) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < GOMOKU_SIZE && c >= 0 && c < GOMOKU_SIZE) {
        const idx = r * GOMOKU_SIZE + c;
        if (board[idx] === stone) {
          count += 1;
          r += dr * sign;
          c += dc * sign;
        } else {
          if (board[idx] === 0) {
            openEnds += 1;
          }
          break;
        }
      }
    }

    if (count >= 5) {
      total += 100_000;
    } else if (count === 4) {
      total += openEnds === 2 ? 12_000 : openEnds === 1 ? 2_800 : 80;
    } else if (count === 3) {
      total += openEnds === 2 ? 2_200 : openEnds === 1 ? 350 : 25;
    } else if (count === 2) {
      total += openEnds === 2 ? 160 : openEnds === 1 ? 40 : 8;
    } else {
      total += openEnds === 2 ? 10 : 3;
    }
  }

  return total;
}

export function pickGomokuAiMove(
  board: readonly GomokuStone[],
  rng: () => number = () => 0.5,
): number {
  const emptyIndices: number[] = [];
  for (let i = 0; i < GOMOKU_CELL_COUNT; i += 1) {
    if (board[i] === 0) emptyIndices.push(i);
  }
  if (emptyIndices.length === 0) return -1;

  // Immediate AI win check
  for (const idx of emptyIndices) {
    if (evaluateGomokuCell(board, idx, GOMOKU_AI) >= 100_000) {
      return idx;
    }
  }

  // Immediate block of player 5-in-a-row threat
  for (const idx of emptyIndices) {
    if (evaluateGomokuCell(board, idx, GOMOKU_PLAYER) >= 100_000) {
      return idx;
    }
  }

  let bestIdx = emptyIndices[0]!;
  let bestWeight = -Infinity;
  const center = Math.floor(GOMOKU_SIZE / 2);

  for (const idx of emptyIndices) {
    const r = Math.floor(idx / GOMOKU_SIZE);
    const c = idx % GOMOKU_SIZE;
    const aiScore = evaluateGomokuCell(board, idx, GOMOKU_AI);
    const playerScore = evaluateGomokuCell(board, idx, GOMOKU_PLAYER);
    const centerBias = (GOMOKU_SIZE - (Math.abs(r - center) + Math.abs(c - center))) * 2.5;
    const weight = aiScore * 1.04 + playerScore * 1.0 + centerBias + rng() * 5;
    if (weight > bestWeight) {
      bestWeight = weight;
      bestIdx = idx;
    }
  }

  return bestIdx;
}

export class GomokuBlitzController {
  board: GomokuStone[] = createEmptyGomokuBoard();
  roundIndex = 1;
  playerWins = 0;
  aiWins = 0;
  movesCount = 0;
  lastPlayerMove: number | null = null;
  lastAiMove: number | null = null;
  statusMessage = "黑棋先行！9×9 棋盘连三/连四加分，五子连珠直接 +50";

  private rng: () => number;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 2026140,
    now: () => number = () => Date.now(),
  ) {
    this.rng = createMulberry32(this.baseSeed);
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_GOMOKU_BLITZ_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({
        playerWins: this.playerWins,
        aiWins: this.aiWins,
        movesCount: this.movesCount,
      }),
      onFinish: () => this.onUi?.(),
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

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  private clearBoardForNextRound(): void {
    this.board = createEmptyGomokuBoard();
    this.lastPlayerMove = null;
    this.lastAiMove = null;
    this.roundIndex += 1;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.rng = createMulberry32(this.baseSeed);
    this.board = createEmptyGomokuBoard();
    this.roundIndex = 1;
    this.playerWins = 0;
    this.aiWins = 0;
    this.movesCount = 0;
    this.lastPlayerMove = null;
    this.lastAiMove = null;
    this.statusMessage = "第 1 盘开战 · 黑棋先手，瞄准三连/四连/五子连珠！";
    this.timer.start();
    this.onUi?.();
  }

  placeStone(index: number): boolean {
    if (!this.timer.syncClock()) return false;
    if (index < 0 || index >= GOMOKU_CELL_COUNT) return false;
    if (this.board[index] !== 0) return false;

    const nextBoard = [...this.board];
    nextBoard[index] = GOMOKU_PLAYER;
    this.board = nextBoard;
    this.lastPlayerMove = index;
    this.movesCount += 1;

    const playerEval = analyzeGomokuMove(this.board, index, GOMOKU_PLAYER);
    if (playerEval.maxLen >= 5) {
      this.playerWins += 1;
      const nextCombo = this.combo + 1;
      const comboBonus = Math.min(20, Math.max(0, nextCombo - 1) * 5);
      const gained = GOMOKU_WIN_POINTS + comboBonus;
      this.clearBoardForNextRound();
      this.statusMessage = `五子连珠大捷 +${gained}！立即开启第 ${this.roundIndex} 盘`;
      this.timer.addScore(gained, nextCombo, { syncClock: false });
      this.onUi?.();
      return true;
    }

    let tacticalGain = 0;
    let tacticalMsg = "黑棋落子，AI 已即时应手";
    if (playerEval.maxLen === 4) {
      tacticalGain = GOMOKU_LINE4_POINTS;
      tacticalMsg = `四连压境 +${GOMOKU_LINE4_POINTS}！直指五子连珠`;
    } else if (playerEval.maxLen === 3) {
      tacticalGain = GOMOKU_LINE3_POINTS;
      tacticalMsg = `三连成势 +${GOMOKU_LINE3_POINTS}！继续布局双三`;
    }

    if (tacticalGain > 0) {
      this.timer.addScore(tacticalGain, this.combo, { syncClock: false });
    }

    // Check if board full after player move
    if (!this.board.includes(0)) {
      this.clearBoardForNextRound();
      this.statusMessage = `棋逢对手和棋！立即开启第 ${this.roundIndex} 盘`;
      this.onUi?.();
      return true;
    }

    // Heuristic AI immediate response
    const aiIdx = pickGomokuAiMove(this.board, this.rng);
    if (aiIdx >= 0) {
      const afterAi = [...this.board];
      afterAi[aiIdx] = GOMOKU_AI;
      this.board = afterAi;
      this.lastAiMove = aiIdx;

      const aiEval = analyzeGomokuMove(this.board, aiIdx, GOMOKU_AI);
      if (aiEval.maxLen >= 5) {
        this.aiWins += 1;
        this.clearBoardForNextRound();
        this.statusMessage = `AI 险胜一局！别灰心，第 ${this.roundIndex} 盘迅速反杀！`;
        this.timer.resetCombo({ emit: true, syncClock: false });
        this.onUi?.();
        return true;
      }

      if (!this.board.includes(0)) {
        this.clearBoardForNextRound();
        this.statusMessage = `棋逢对手和棋！立即开启第 ${this.roundIndex} 盘`;
        this.onUi?.();
        return true;
      }
    }

    this.statusMessage = tacticalMsg;
    this.onUi?.();
    return true;
  }

  resetCurrentBoard(): boolean {
    if (!this.timer.syncClock()) return false;
    this.board = createEmptyGomokuBoard();
    this.lastPlayerMove = null;
    this.lastAiMove = null;
    this.statusMessage = `已重置第 ${this.roundIndex} 盘，重新抢占天元先机`;
    this.timer.resetCombo({ emit: true, syncClock: false });
    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    this.timer.tick(ms);
  }

  pause(): void {
    if (this.timer.isDestroyed || this.phase !== "playing") return;
    this.timer.pause();
    this.onUi?.();
  }

  resume(): void {
    if (this.timer.isDestroyed || this.phase !== "paused") return;
    this.timer.resume();
    this.onUi?.();
  }

  reset(): void {
    if (this.timer.isDestroyed) return;
    this.board = createEmptyGomokuBoard();
    this.roundIndex = 1;
    this.playerWins = 0;
    this.aiWins = 0;
    this.movesCount = 0;
    this.lastPlayerMove = null;
    this.lastAiMove = null;
    this.statusMessage = "黑棋先行！9×9 棋盘连三/连四加分，五子连珠直接 +50";
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.stop();
  }

  destroy(): void {
    this.timer.destroy();
  }
}

export const gomokuBlitzModule: GameModule = {
  manifest: gomokuBlitzManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: GomokuBlitzSkinConfig = resolveGomokuBlitzSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "gomoku-blitz";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:6px 10px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const roundPill = doc.createElement("span");
    const winPill = doc.createElement("span");
    topBar.appendChild(roundPill);
    topBar.appendChild(winPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const legendPill = doc.createElement("span");
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-board";
    resetBtn.textContent = "↺ 重开本盘";
    controlsRow.appendChild(legendPill);
    controlsRow.appendChild(resetBtn);

    const CELL_PX = 30;

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      roundPill.textContent = `第 ${ctrl.roundIndex} 盘 · 9×9 星位盘`;
      roundPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(11,7,29,0.86);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;

      winPill.textContent = `胜 ${ctrl.playerWins} : ${ctrl.aiWins} AI`;
      winPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(11,7,29,0.86);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `display:grid;grid-template-columns:repeat(9,${CELL_PX}px);grid-template-rows:repeat(9,${CELL_PX}px);padding:10px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.52),0 0 24px ${skin.themePrimary}3A;`;
      boardFrame.textContent = "";

      for (let i = 0; i < GOMOKU_CELL_COUNT; i += 1) {
        const stone = ctrl.board[i] ?? 0;
        const r = Math.floor(i / GOMOKU_SIZE);
        const c = i % GOMOKU_SIZE;
        const isStar = GOMOKU_STAR_POINTS.has(i);
        const isLastPlayer = ctrl.lastPlayerMove === i;
        const isLastAi = ctrl.lastAiMove === i;

        const cell = doc.createElement("button");
        cell.type = "button";
        cell.dataset["cellIndex"] = String(i);
        cell.dataset["stone"] = String(stone);
        if (isLastAi) cell.dataset["lastAi"] = "1";
        cell.setAttribute(
          "aria-label",
          `第${r + 1}行第${c + 1}列${stone === GOMOKU_PLAYER ? "黑棋" : stone === GOMOKU_AI ? "白棋AI" : isStar ? "星位空位" : "空位"}`,
        );

        const gridLineColor = "rgba(255,255,255,0.22)";
        cell.style.cssText = `position:relative;width:${CELL_PX}px;height:${CELL_PX}px;border:none;padding:0;background:linear-gradient(to right,transparent 48%,${gridLineColor} 48%,${gridLineColor} 52%,transparent 52%),linear-gradient(to bottom,transparent 48%,${gridLineColor} 48%,${gridLineColor} 52%,transparent 52%);display:flex;align-items:center;justify-content:center;cursor:${stone === 0 ? "pointer" : "default"};`;

        if (stone === GOMOKU_PLAYER) {
          const piece = doc.createElement("span");
          piece.style.cssText = `width:24px;height:24px;border-radius:999px;background:radial-gradient(circle at 32% 28%,#64748B 0%,#1E1B4B 45%,#020617 100%);border:${isLastPlayer ? `2px solid ${skin.accentColor}` : `1.5px solid ${skin.themePrimary}`};box-shadow:${isLastPlayer ? `0 0 10px ${skin.accentColor}` : `0 0 8px ${skin.themePrimary}99`};display:block;`;
          cell.appendChild(piece);
        } else if (stone === GOMOKU_AI) {
          const piece = doc.createElement("span");
          piece.style.cssText = `width:24px;height:24px;border-radius:999px;background:radial-gradient(circle at 32% 28%,#FFFFFF 0%,#E2E8F0 58%,#94A3B8 100%);border:${isLastAi ? `2px solid ${skin.accentColor}` : "1.5px solid rgba(255,255,255,0.8)"};box-shadow:${isLastAi ? `0 0 12px ${skin.accentColor}` : "0 2px 6px rgba(0,0,0,0.45)"};display:block;`;
          cell.appendChild(piece);
        } else if (isStar) {
          const dot = doc.createElement("span");
          dot.style.cssText = `width:6px;height:6px;border-radius:999px;background:${skin.accentColor};box-shadow:0 0 6px ${skin.accentColor};display:block;pointer-events:none;`;
          cell.appendChild(dot);
        }

        if (stone === 0) {
          cell.addEventListener("click", () => ctrl.placeStone(i));
        }
        boardFrame.appendChild(cell);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      legendPill.textContent = `三连 +${GOMOKU_LINE3_POINTS} · 四连 +${GOMOKU_LINE4_POINTS} · 五子 +${GOMOKU_WIN_POINTS}`;
      legendPill.style.cssText = `padding:5px 10px;border-radius:999px;background:rgba(11,7,29,0.8);border:1px solid rgba(255,255,255,0.16);color:#E2E8F0;font-size:10px;font-weight:700;`;

      resetBtn.style.cssText = `height:32px;padding:0 12px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;
    };

    const ctrl = new GomokuBlitzController(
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
        skin = resolveGomokuBlitzSkin(nextSkin);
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
  DEFAULT_GOMOKU_BLITZ_SKIN,
  engineParamsSchema,
  gomokuBlitzEngineParamsSchema,
  gomokuBlitzManifest,
  resolveGomokuBlitzSkin,
  type GomokuBlitzEngineParams,
  type GomokuBlitzSkinConfig,
};
