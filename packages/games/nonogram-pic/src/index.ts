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
  DEFAULT_NONOGRAM_PIC_SKIN,
  engineParamsSchema,
  nonogramPicEngineParamsSchema,
  nonogramPicManifest,
  resolveNonogramPicSkin,
  type NonogramPicEngineParams,
  type NonogramPicSkinConfig,
} from "./manifest.js";

export const NONOGRAM_SIZE = 5;
export const NONOGRAM_CELL_COUNT = 25;
export const MAX_NONOGRAM_SCORE = 2000;
export const NONOGRAM_CLEAR_BASE_POINTS = 55;

export interface NonogramPattern {
  readonly id: string;
  readonly name: string;
  readonly grid: readonly boolean[];
}

function fromBitRows(rows: readonly string[]): readonly boolean[] {
  const cells: boolean[] = [];
  for (const row of rows) {
    for (let i = 0; i < row.length; i += 1) {
      cells.push(row[i] === "#");
    }
  }
  return cells;
}

/**
 * 6 cute 5x5 pixel art patterns with unique run-length clue solutions.
 */
export const NONOGRAM_PATTERNS: readonly NonogramPattern[] = [
  {
    id: "ng5-heart",
    name: "爱心",
    grid: fromBitRows([
      ".#.#.",
      "#####",
      "#####",
      ".###.",
      "..#..",
    ]),
  },
  {
    id: "ng5-star",
    name: "星星",
    grid: fromBitRows([
      "..#..",
      ".###.",
      "#####",
      ".###.",
      ".#.#.",
    ]),
  },
  {
    id: "ng5-crown",
    name: "皇冠",
    grid: fromBitRows([
      "#.#.#",
      "#.#.#",
      "#####",
      "#####",
      ".###.",
    ]),
  },
  {
    id: "ng5-gift",
    name: "礼盒",
    grid: fromBitRows([
      ".#.#.",
      "#####",
      "#.#.#",
      "#####",
      "#.#.#",
    ]),
  },
  {
    id: "ng5-note",
    name: "音符",
    grid: fromBitRows([
      "..###",
      "..#.#",
      "..#..",
      "###..",
      "###..",
    ]),
  },
  {
    id: "ng5-diamond",
    name: "钻石",
    grid: fromBitRows([
      ".###.",
      "#####",
      "#.#.#",
      ".###.",
      "..#..",
    ]),
  },
];

export function clampNonogramScore(value: number): number {
  return Math.max(0, Math.min(MAX_NONOGRAM_SCORE, Math.round(value)));
}

export function computeLineClues(line: readonly boolean[]): number[] {
  const clues: number[] = [];
  let run = 0;
  for (const filled of line) {
    if (filled) {
      run += 1;
    } else if (run > 0) {
      clues.push(run);
      run = 0;
    }
  }
  if (run > 0) {
    clues.push(run);
  }
  return clues.length > 0 ? clues : [0];
}

export function getRowSlice(grid: readonly boolean[], row: number): boolean[] {
  const start = row * NONOGRAM_SIZE;
  const line: boolean[] = [];
  for (let c = 0; c < NONOGRAM_SIZE; c += 1) {
    line.push(Boolean(grid[start + c]));
  }
  return line;
}

export function getColSlice(grid: readonly boolean[], col: number): boolean[] {
  const line: boolean[] = [];
  for (let r = 0; r < NONOGRAM_SIZE; r += 1) {
    line.push(Boolean(grid[r * NONOGRAM_SIZE + col]));
  }
  return line;
}

export function computePatternClues(grid: readonly boolean[]): {
  readonly rows: readonly (readonly number[])[];
  readonly cols: readonly (readonly number[])[];
} {
  const rows: number[][] = [];
  const cols: number[][] = [];
  for (let i = 0; i < NONOGRAM_SIZE; i += 1) {
    rows.push(computeLineClues(getRowSlice(grid, i)));
    cols.push(computeLineClues(getColSlice(grid, i)));
  }
  return { rows, cols };
}

export function cluesEqual(
  a: readonly number[],
  b: readonly number[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function isGridMatchingClues(
  board: readonly boolean[],
  targetClues: {
    readonly rows: readonly (readonly number[])[];
    readonly cols: readonly (readonly number[])[];
  },
): boolean {
  for (let r = 0; r < NONOGRAM_SIZE; r += 1) {
    if (!cluesEqual(computeLineClues(getRowSlice(board, r)), targetClues.rows[r]!)) {
      return false;
    }
  }
  for (let c = 0; c < NONOGRAM_SIZE; c += 1) {
    if (!cluesEqual(computeLineClues(getColSlice(board, c)), targetClues.cols[c]!)) {
      return false;
    }
  }
  return true;
}

export class NonogramPicController {
  patternIndex = 0;
  solvedCount = 0;
  lastSolvedName: string | null = null;
  board: boolean[] = Array(NONOGRAM_CELL_COUNT).fill(false);

  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    now: () => number = () => Date.now(),
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_NONOGRAM_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({ solvedPictures: this.solvedCount }),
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

  set combo(value: number) {
    this.timer.setScore(this.score, value);
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  currentPattern(): NonogramPattern {
    return NONOGRAM_PATTERNS[this.patternIndex % NONOGRAM_PATTERNS.length]!;
  }

  currentClues(): {
    readonly rows: readonly (readonly number[])[];
    readonly cols: readonly (readonly number[])[];
  } {
    return computePatternClues(this.currentPattern().grid);
  }

  getRowSatisfaction(): boolean[] {
    const clues = this.currentClues();
    return clues.rows.map((target, r) =>
      cluesEqual(computeLineClues(getRowSlice(this.board, r)), target),
    );
  }

  getColSatisfaction(): boolean[] {
    const clues = this.currentClues();
    return clues.cols.map((target, c) =>
      cluesEqual(computeLineClues(getColSlice(this.board, c)), target),
    );
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.patternIndex = 0;
    this.solvedCount = 0;
    this.lastSolvedName = null;
    this.board = Array(NONOGRAM_CELL_COUNT).fill(false);
    this.timer.start();
    this.onUi?.();
  }

  clearBoard(): void {
    if (!this.timer.syncClock()) return;
    this.board = Array(NONOGRAM_CELL_COUNT).fill(false);
    this.onUi?.();
  }

  toggleCell(index: number): boolean {
    if (!this.timer.syncClock()) return false;
    if (index < 0 || index >= NONOGRAM_CELL_COUNT) return false;
    this.board[index] = !this.board[index];

    const clues = this.currentClues();
    if (isGridMatchingClues(this.board, clues)) {
      const completed = this.currentPattern();
      const nextCombo = this.combo + 1;
      this.solvedCount += 1;
      this.lastSolvedName = completed.name;
      const comboBonus = Math.min(35, (nextCombo - 1) * 10);
      const award = NONOGRAM_CLEAR_BASE_POINTS + comboBonus;
      this.patternIndex = (this.patternIndex + 1) % NONOGRAM_PATTERNS.length;
      this.board = Array(NONOGRAM_CELL_COUNT).fill(false);
      this.timer.addScore(award, nextCombo, { syncClock: false });
      this.onUi?.();
      return true;
    }

    this.onUi?.();
    return false;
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
    this.patternIndex = 0;
    this.solvedCount = 0;
    this.lastSolvedName = null;
    this.board = Array(NONOGRAM_CELL_COUNT).fill(false);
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

export const nonogramPicModule: GameModule = {
  manifest: nonogramPicManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: NonogramPicSkinConfig = resolveNonogramPicSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px 14px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:308px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const titlePill = doc.createElement("span");
    const clearBtn = doc.createElement("button");
    clearBtn.type = "button";
    clearBtn.textContent = "清空画布";
    topBar.appendChild(titlePill);
    topBar.appendChild(clearBtn);

    const boardCard = doc.createElement("div");
    boardCard.style.cssText =
      "display:grid;grid-template-columns:56px repeat(5,44px);grid-template-rows:52px repeat(5,44px);gap:4px;padding:10px;border-radius:18px;box-shadow:0 14px 32px rgba(0,0,0,0.45);";

    const sync = () => {
      if (destroyed) return;
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      const clues = ctrl.currentClues();
      const rowSat = ctrl.getRowSatisfaction();
      const colSat = ctrl.getColSatisfaction();

      titlePill.textContent = ctrl.lastSolvedName
        ? `✨ 点亮「${ctrl.lastSolvedName}」· 下一幅 #${ctrl.solvedCount + 1}`
        : `像素画 #${ctrl.solvedCount + 1} · 点击点亮方块`;
      titlePill.style.cssText = `padding:5px 11px;border-radius:999px;background:rgba(15,7,40,0.78);border:1px solid ${skin.accentColor};color:#F8FAFC;font-size:12px;font-weight:700;`;

      clearBtn.style.cssText = `padding:5px 11px;border-radius:999px;border:1px solid ${skin.themePrimary};background:rgba(15,7,40,0.78);color:#E2E8F0;font-size:11px;font-weight:700;cursor:pointer;`;

      boardCard.style.background = `linear-gradient(160deg, ${skin.themeBgTop}E6, ${skin.themeBgBottom}F2)`;
      boardCard.style.border = `2px solid ${skin.themePrimary}`;
      boardCard.textContent = "";

      const corner = doc.createElement("div");
      corner.textContent = "5×5";
      corner.style.cssText = `display:flex;align-items:center;justify-content:center;border-radius:10px;background:rgba(15,23,42,0.55);color:${skin.accentColor};font-size:12px;font-weight:900;`;
      boardCard.appendChild(corner);

      for (let c = 0; c < NONOGRAM_SIZE; c += 1) {
        const colHeader = doc.createElement("div");
        const satisfied = colSat[c] ?? false;
        colHeader.style.cssText = `display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:1px;padding:4px 2px;border-radius:10px;background:${satisfied ? `${skin.accentColor}33` : "rgba(15,23,42,0.55)"};border:1px solid ${satisfied ? skin.accentColor : "rgba(255,255,255,0.12)"};color:${satisfied ? skin.accentColor : "#E2E8F0"};font-size:12px;font-weight:800;line-height:1.1;`;
        for (const num of clues.cols[c]!) {
          const line = doc.createElement("span");
          line.textContent = String(num);
          colHeader.appendChild(line);
        }
        boardCard.appendChild(colHeader);
      }

      for (let r = 0; r < NONOGRAM_SIZE; r += 1) {
        const rowHeader = doc.createElement("div");
        const satisfied = rowSat[r] ?? false;
        rowHeader.style.cssText = `display:flex;align-items:center;justify-content:flex-end;gap:4px;padding:0 7px;border-radius:10px;background:${satisfied ? `${skin.accentColor}33` : "rgba(15,23,42,0.55)"};border:1px solid ${satisfied ? skin.accentColor : "rgba(255,255,255,0.12)"};color:${satisfied ? skin.accentColor : "#E2E8F0"};font-size:12px;font-weight:800;`;
        for (const num of clues.rows[r]!) {
          const item = doc.createElement("span");
          item.textContent = String(num);
          rowHeader.appendChild(item);
        }
        boardCard.appendChild(rowHeader);

        for (let c = 0; c < NONOGRAM_SIZE; c += 1) {
          const idx = r * NONOGRAM_SIZE + c;
          const filled = ctrl.board[idx] ?? false;
          const cell = doc.createElement("button");
          cell.type = "button";
          cell.dataset["cellIndex"] = String(idx);
          cell.setAttribute(
            "aria-label",
            `第${r + 1}行第${c + 1}列${filled ? "已点亮" : "未点亮"}`,
          );
          cell.style.cssText = `width:44px;height:44px;border-radius:10px;border:2px solid ${filled ? skin.accentColor : "rgba(255,255,255,0.16)"};background:${filled ? `linear-gradient(135deg,${skin.themePrimary},${skin.accentColor})` : "rgba(15,23,42,0.72)"};box-shadow:${filled ? `0 0 12px ${skin.accentColor}66` : "inset 0 2px 6px rgba(0,0,0,0.4)"};cursor:pointer;transition:transform 0.08s ease;`;
          cell.addEventListener("click", () => ctrl.toggleCell(idx));
          boardCard.appendChild(cell);
        }
      }
    };

    let destroyed = false;

    const ctrl = new NonogramPicController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => {
        if (!destroyed) ctx.emit(e);
      },
      sync,
    );
    clearBtn.addEventListener("click", () => {
      if (!destroyed) ctrl.clearBoard();
    });

    root.appendChild(topBar);
    root.appendChild(boardCard);
    ctx.container.textContent = "";
    ctx.container.appendChild(root);
    sync();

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
        skin = resolveNonogramPicSkin(nextSkin);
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
  DEFAULT_NONOGRAM_PIC_SKIN,
  engineParamsSchema,
  nonogramPicEngineParamsSchema,
  nonogramPicManifest,
  resolveNonogramPicSkin,
  type NonogramPicEngineParams,
  type NonogramPicSkinConfig,
};
