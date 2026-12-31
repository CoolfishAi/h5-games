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
  DEFAULT_SUDOKU_MINI_SKIN,
  engineParamsSchema,
  resolveSudokuMiniSkin,
  sudokuMiniEngineParamsSchema,
  sudokuMiniManifest,
  type SudokuMiniEngineParams,
  type SudokuMiniSkinConfig,
} from "./manifest.js";

export const SUDOKU_SIZE = 4;
export const SUDOKU_CELL_COUNT = 16;
export const MAX_SUDOKU_SCORE = 2000;
export const SUDOKU_CELL_POINTS = 8;
export const SUDOKU_BOARD_BONUS = 50;

export interface SudokuMiniPuzzle {
  readonly id: string;
  readonly givens: readonly number[];
  readonly solution: readonly number[];
}

/**
 * Curated bank of 8 valid 4x4 Sudoku puzzles.
 * Each has 7-8 givens and a mathematically unique solution.
 */
export const SUDOKU_MINI_PUZZLES: readonly SudokuMiniPuzzle[] = [
  {
    id: "su4-01",
    givens: [
      1, 0, 3, 0,
      0, 4, 0, 2,
      2, 0, 4, 0,
      0, 3, 0, 1,
    ],
    solution: [
      1, 2, 3, 4,
      3, 4, 1, 2,
      2, 1, 4, 3,
      4, 3, 2, 1,
    ],
  },
  {
    id: "su4-02",
    givens: [
      0, 4, 0, 3,
      1, 0, 2, 0,
      0, 1, 0, 2,
      4, 0, 3, 0,
    ],
    solution: [
      2, 4, 1, 3,
      1, 3, 2, 4,
      3, 1, 4, 2,
      4, 2, 3, 1,
    ],
  },
  {
    id: "su4-03",
    givens: [
      3, 0, 0, 2,
      0, 2, 3, 0,
      1, 0, 2, 0,
      0, 4, 0, 3,
    ],
    solution: [
      3, 1, 4, 2,
      4, 2, 3, 1,
      1, 3, 2, 4,
      2, 4, 1, 3,
    ],
  },
  {
    id: "su4-04",
    givens: [
      4, 0, 2, 0,
      0, 1, 0, 3,
      3, 0, 1, 0,
      0, 0, 3, 4,
    ],
    solution: [
      4, 3, 2, 1,
      2, 1, 4, 3,
      3, 4, 1, 2,
      1, 2, 3, 4,
    ],
  },
  {
    id: "su4-05",
    givens: [
      0, 4, 2, 0,
      2, 0, 0, 4,
      0, 1, 3, 0,
      3, 0, 0, 1,
    ],
    solution: [
      1, 4, 2, 3,
      2, 3, 1, 4,
      4, 1, 3, 2,
      3, 2, 4, 1,
    ],
  },
  {
    id: "su4-06",
    givens: [
      2, 0, 0, 3,
      0, 3, 2, 0,
      1, 0, 0, 4,
      0, 4, 1, 0,
    ],
    solution: [
      2, 1, 4, 3,
      4, 3, 2, 1,
      1, 2, 3, 4,
      3, 4, 1, 2,
    ],
  },
  {
    id: "su4-07",
    givens: [
      4, 0, 1, 0,
      0, 1, 0, 2,
      0, 4, 3, 0,
      1, 0, 0, 4,
    ],
    solution: [
      4, 2, 1, 3,
      3, 1, 4, 2,
      2, 4, 3, 1,
      1, 3, 2, 4,
    ],
  },
  {
    id: "su4-08",
    givens: [
      0, 4, 0, 1,
      1, 0, 3, 0,
      4, 0, 0, 2,
      0, 1, 4, 0,
    ],
    solution: [
      3, 4, 2, 1,
      1, 2, 3, 4,
      4, 3, 1, 2,
      2, 1, 4, 3,
    ],
  },
];

export function clampSudokuScore(value: number): number {
  return Math.max(0, Math.min(MAX_SUDOKU_SCORE, Math.round(value)));
}

export function findSudokuConflicts(board: readonly number[]): Set<number> {
  const conflicts = new Set<number>();
  for (let i = 0; i < SUDOKU_CELL_COUNT; i += 1) {
    const val = board[i] ?? 0;
    if (val < 1 || val > 4) continue;
    const r = Math.floor(i / SUDOKU_SIZE);
    const c = i % SUDOKU_SIZE;
    const boxR = Math.floor(r / 2) * 2;
    const boxC = Math.floor(c / 2) * 2;

    for (let j = i + 1; j < SUDOKU_CELL_COUNT; j += 1) {
      if ((board[j] ?? 0) !== val) continue;
      const jr = Math.floor(j / SUDOKU_SIZE);
      const jc = j % SUDOKU_SIZE;
      const sameRow = r === jr;
      const sameCol = c === jc;
      const sameBox =
        jr >= boxR && jr < boxR + 2 && jc >= boxC && jc < boxC + 2;
      if (sameRow || sameCol || sameBox) {
        conflicts.add(i);
        conflicts.add(j);
      }
    }
  }
  return conflicts;
}

export function isSudokuBoardSolved(board: readonly number[]): boolean {
  if (board.length !== SUDOKU_CELL_COUNT) return false;
  for (let i = 0; i < SUDOKU_CELL_COUNT; i += 1) {
    const val = board[i] ?? 0;
    if (val < 1 || val > 4) return false;
  }
  return findSudokuConflicts(board).size === 0;
}

export function countSudokuSolutions(
  givens: readonly number[],
  limit = 2,
): number {
  if (givens.length !== SUDOKU_CELL_COUNT) return 0;
  const grid = [...givens];
  if (findSudokuConflicts(grid).size > 0) return 0;

  let count = 0;
  const canPlace = (idx: number, digit: number): boolean => {
    const r = Math.floor(idx / SUDOKU_SIZE);
    const c = idx % SUDOKU_SIZE;
    const boxR = Math.floor(r / 2) * 2;
    const boxC = Math.floor(c / 2) * 2;
    for (let k = 0; k < SUDOKU_SIZE; k += 1) {
      if (grid[r * SUDOKU_SIZE + k] === digit) return false;
      if (grid[k * SUDOKU_SIZE + c] === digit) return false;
    }
    for (let dr = 0; dr < 2; dr += 1) {
      for (let dc = 0; dc < 2; dc += 1) {
        if (grid[(boxR + dr) * SUDOKU_SIZE + (boxC + dc)] === digit) {
          return false;
        }
      }
    }
    return true;
  };

  const backtrack = (pos: number): void => {
    if (count >= limit) return;
    let nextEmpty = pos;
    while (nextEmpty < SUDOKU_CELL_COUNT && (grid[nextEmpty] ?? 0) !== 0) {
      nextEmpty += 1;
    }
    if (nextEmpty >= SUDOKU_CELL_COUNT) {
      count += 1;
      return;
    }
    for (let digit = 1; digit <= 4; digit += 1) {
      if (canPlace(nextEmpty, digit)) {
        grid[nextEmpty] = digit;
        backtrack(nextEmpty + 1);
        grid[nextEmpty] = 0;
      }
    }
  };

  backtrack(0);
  return count;
}

export class SudokuMiniController {
  puzzleIndex = 0;
  solvedCount = 0;
  board: number[] = [];
  selectedCell: number | null = null;
  statusMessage = "点选空格并填入 1-4";

  private scoredCells = new Set<number>();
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
      maxScore: MAX_SUDOKU_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({ solvedBoards: this.solvedCount }),
      onFinish: () => this.onUi?.(),
    });
    this.loadPuzzle(0);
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

  currentPuzzle(): SudokuMiniPuzzle {
    return SUDOKU_MINI_PUZZLES[this.puzzleIndex % SUDOKU_MINI_PUZZLES.length]!;
  }

  isGiven(index: number): boolean {
    return (this.currentPuzzle().givens[index] ?? 0) !== 0;
  }

  getConflicts(): Set<number> {
    return findSudokuConflicts(this.board);
  }

  private loadPuzzle(index: number): void {
    this.puzzleIndex = index % SUDOKU_MINI_PUZZLES.length;
    const puzzle = this.currentPuzzle();
    this.board = [...puzzle.givens];
    this.scoredCells.clear();
    this.selectedCell = this.findNextEmptyCell(0);
  }

  private findNextEmptyCell(fromIndex: number): number | null {
    for (let offset = 0; offset < SUDOKU_CELL_COUNT; offset += 1) {
      const idx = (fromIndex + offset) % SUDOKU_CELL_COUNT;
      if ((this.board[idx] ?? 0) === 0 && !this.isGiven(idx)) {
        return idx;
      }
    }
    return null;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.solvedCount = 0;
    this.statusMessage = "行列与2×2宫数字不重复";
    this.loadPuzzle(0);
    this.timer.start();
    this.onUi?.();
  }

  selectCell(index: number): boolean {
    if (!this.timer.syncClock()) return false;
    if (index < 0 || index >= SUDOKU_CELL_COUNT) return false;
    if (this.isGiven(index)) return false;
    this.selectedCell = index;
    this.onUi?.();
    return true;
  }

  clearSelected(): boolean {
    if (!this.timer.syncClock()) return false;
    if (this.selectedCell === null) return false;
    if (this.isGiven(this.selectedCell)) return false;
    if ((this.board[this.selectedCell] ?? 0) === 0) return false;
    this.board[this.selectedCell] = 0;
    this.statusMessage = "已清除当前格子";
    this.onUi?.();
    return true;
  }

  placeDigit(digit: number): boolean {
    if (!this.timer.syncClock()) return false;
    if (digit < 1 || digit > 4) return false;
    if (this.selectedCell === null || this.isGiven(this.selectedCell)) {
      this.selectedCell = this.findNextEmptyCell(0);
    }
    if (this.selectedCell === null) return false;

    const idx = this.selectedCell;
    const puzzle = this.currentPuzzle();
    this.board[idx] = digit;
    const conflicts = this.getConflicts();
    const hasConflict = conflicts.has(idx);

    if (hasConflict) {
      this.statusMessage = "行列或2×2宫存在数字冲突";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return false;
    }

    let gained = 0;
    let nextCombo = this.combo;
    let resetComboNeeded = false;
    if (puzzle.solution[idx] === digit && !this.scoredCells.has(idx)) {
      this.scoredCells.add(idx);
      nextCombo += 1;
      gained += SUDOKU_CELL_POINTS;
      this.statusMessage = `精准填数 +${SUDOKU_CELL_POINTS}`;
    } else if (puzzle.solution[idx] !== digit) {
      nextCombo = 0;
      resetComboNeeded = true;
      this.statusMessage = "数字无直接冲突，请继续推理";
    }

    const solved = isSudokuBoardSolved(this.board);
    if (solved) {
      this.solvedCount += 1;
      nextCombo += 1;
      gained += SUDOKU_BOARD_BONUS;
      this.statusMessage = `第 ${this.solvedCount} 盘通关 +${SUDOKU_BOARD_BONUS}!`;
      this.loadPuzzle(this.puzzleIndex + 1);
    } else if (puzzle.solution[idx] === digit) {
      const next = this.findNextEmptyCell(idx + 1);
      if (next !== null) {
        this.selectedCell = next;
      }
    }

    if (gained > 0) {
      this.timer.addScore(gained, nextCombo, { syncClock: false });
    } else if (resetComboNeeded) {
      this.timer.resetCombo({ emit: true, syncClock: false });
    }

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
    this.solvedCount = 0;
    this.statusMessage = "点选空格并填入 1-4";
    this.loadPuzzle(0);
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

export const sudokuMiniModule: GameModule = {
  manifest: sudokuMiniManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: SudokuMiniSkinConfig = resolveSudokuMiniSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:12px 16px;box-sizing:border-box;user-select:none;";

    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:700;color:#e2e8f0;";

    const levelTag = doc.createElement("span");
    const statusTag = doc.createElement("span");
    statusBar.appendChild(levelTag);
    statusBar.appendChild(statusTag);

    const boardFrame = doc.createElement("div");
    boardFrame.style.cssText =
      "display:grid;grid-template-columns:repeat(4,62px);grid-template-rows:repeat(4,62px);padding:8px;border-radius:18px;box-shadow:0 14px 32px rgba(0,0,0,0.42);";

    const keypad = doc.createElement("div");
    keypad.style.cssText =
      "width:100%;max-width:296px;display:grid;grid-template-columns:repeat(4,1fr) 48px;gap:8px;";

    const sync = () => {
      if (destroyed) return;
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      levelTag.textContent = `第 ${ctrl.solvedCount + 1} 盘 · 已通关 ${ctrl.solvedCount}`;
      levelTag.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(15,23,42,0.72);border:1px solid ${skin.themePrimary};color:#f8fafc;`;
      statusTag.textContent = ctrl.statusMessage;
      statusTag.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(15,23,42,0.72);color:${skin.accentColor};font-size:11px;max-width:165px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;`;

      boardFrame.style.background = `linear-gradient(160deg, ${skin.themeBgTop}E6, ${skin.themeBgBottom}F2)`;
      boardFrame.style.border = `2px solid ${skin.themePrimary}`;

      const conflicts = ctrl.getConflicts();
      boardFrame.textContent = "";
      for (let i = 0; i < SUDOKU_CELL_COUNT; i += 1) {
        const r = Math.floor(i / SUDOKU_SIZE);
        const c = i % SUDOKU_SIZE;
        const val = ctrl.board[i] ?? 0;
        const given = ctrl.isGiven(i);
        const selected = ctrl.selectedCell === i;
        const conflict = conflicts.has(i);

        const cell = doc.createElement("button");
        cell.type = "button";
        cell.dataset["cellIndex"] = String(i);
        cell.textContent = val > 0 ? String(val) : "";
        cell.setAttribute(
          "aria-label",
          `第${r + 1}行第${c + 1}列${val > 0 ? `数字${val}` : "空格"}`,
        );

        const mr = c === 1 ? "6px" : "2px";
        const mb = r === 1 ? "6px" : "2px";
        const bg = conflict
          ? "rgba(244,63,94,0.34)"
          : selected
            ? `${skin.themePrimary}66`
            : given
              ? "rgba(15,23,42,0.88)"
              : "rgba(30,41,59,0.62)";
        const borderColor = conflict
          ? "#FB7185"
          : selected
            ? skin.accentColor
            : given
              ? "rgba(148,163,184,0.38)"
              : "rgba(148,163,184,0.22)";
        const textColor = conflict
          ? "#FECDD3"
          : given
            ? "#F8FAFC"
            : skin.accentColor;

        cell.style.cssText = `width:56px;height:56px;margin:2px ${mr} ${mb} 2px;border-radius:12px;border:2px solid ${borderColor};background:${bg};color:${textColor};font-size:24px;font-weight:900;display:flex;align-items:center;justify-content:center;cursor:${given ? "default" : "pointer"};transition:transform 0.1s ease,border-color 0.1s ease;box-shadow:${selected ? `0 0 0 2px ${skin.accentColor}55` : "none"};`;
        if (!given) {
          cell.addEventListener("click", () => ctrl.selectCell(i));
        }
        boardFrame.appendChild(cell);
      }

      keypad.textContent = "";
      for (let d = 1; d <= 4; d += 1) {
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["digit"] = String(d);
        btn.textContent = String(d);
        btn.style.cssText = `height:48px;border-radius:14px;border:2px solid ${skin.accentColor};background:linear-gradient(145deg,${skin.themePrimary},${skin.themeBgTop});color:#FFFBEB;font-size:22px;font-weight:900;cursor:pointer;box-shadow:0 6px 14px rgba(0,0,0,0.32);`;
        btn.addEventListener("click", () => ctrl.placeDigit(d));
        keypad.appendChild(btn);
      }

      const clearBtn = doc.createElement("button");
      clearBtn.type = "button";
      clearBtn.textContent = "⌫";
      clearBtn.setAttribute("aria-label", "清除");
      clearBtn.style.cssText =
        "height:48px;border-radius:14px;border:1px solid rgba(255,255,255,0.28);background:rgba(15,23,42,0.78);color:#F8FAFC;font-size:18px;font-weight:800;cursor:pointer;";
      clearBtn.addEventListener("click", () => ctrl.clearSelected());
      keypad.appendChild(clearBtn);
    };

    let destroyed = false;

    const ctrl = new SudokuMiniController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => {
        if (!destroyed) ctx.emit(e);
      },
      sync,
    );

    const onKeyDown = (event: KeyboardEvent) => {
      if (destroyed || ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key >= "1" && event.key <= "4") {
        event.preventDefault();
        ctrl.placeDigit(Number(event.key));
      } else if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
        event.preventDefault();
        ctrl.clearSelected();
      }
    };
    doc.addEventListener("keydown", onKeyDown);

    root.appendChild(statusBar);
    root.appendChild(boardFrame);
    root.appendChild(keypad);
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
        skin = resolveSudokuMiniSkin(nextSkin);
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
  DEFAULT_SUDOKU_MINI_SKIN,
  engineParamsSchema,
  resolveSudokuMiniSkin,
  sudokuMiniEngineParamsSchema,
  sudokuMiniManifest,
  type SudokuMiniEngineParams,
  type SudokuMiniSkinConfig,
};
