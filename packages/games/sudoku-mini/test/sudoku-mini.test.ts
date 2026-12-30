import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  clampSudokuScore,
  countSudokuSolutions,
  DEFAULT_SUDOKU_MINI_SKIN,
  engineParamsSchema,
  findSudokuConflicts,
  isSudokuBoardSolved,
  resolveSudokuMiniSkin,
  SUDOKU_BOARD_BONUS,
  SUDOKU_CELL_POINTS,
  SUDOKU_MINI_PUZZLES,
  SudokuMiniController,
  sudokuMiniManifest,
} from "../src/index.js";

describe("sudoku-mini DOM puzzle engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(sudokuMiniManifest.engineId).toBe("sudoku-mini");
    expect(sudokuMiniManifest.mode).toBe("score");
    expect(sudokuMiniManifest.logicalWidth).toBe(390);
    expect(sudokuMiniManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const custom = resolveSudokuMiniSkin({
      themePrimary: "#1D4ED8",
      accentColor: "#FDE047",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#1D4ED8");
    expect(custom.accentColor).toBe("#FDE047");
    expect(custom.themeBgTop).toBe(DEFAULT_SUDOKU_MINI_SKIN.themeBgTop);
    expect(custom.bgImage).toBe("");
  });

  it("validates all 8 curated 4x4 puzzles have 7-8 givens and a unique valid solution", () => {
    expect(SUDOKU_MINI_PUZZLES).toHaveLength(8);
    for (const puzzle of SUDOKU_MINI_PUZZLES) {
      expect(puzzle.givens).toHaveLength(16);
      expect(puzzle.solution).toHaveLength(16);
      const givenCount = puzzle.givens.filter((v) => v > 0).length;
      expect(givenCount).toBeGreaterThanOrEqual(7);
      expect(givenCount).toBeLessThanOrEqual(8);
      expect(isSudokuBoardSolved(puzzle.solution)).toBe(true);
      for (let i = 0; i < 16; i += 1) {
        if (puzzle.givens[i]! > 0) {
          expect(puzzle.givens[i]).toBe(puzzle.solution[i]);
        }
      }
      expect(countSudokuSolutions(puzzle.givens, 2)).toBe(1);
    }
  });

  it("detects row, column, and 2x2 box conflicts in real time", () => {
    const events: GameEvent[] = [];
    const ctrl = new SudokuMiniController(45, (e) => events.push(e));
    ctrl.start();

    // Puzzle 1 row 0 is [1, 0, 3, 0]; placing 1 at index 1 creates a row + box conflict
    expect(ctrl.selectCell(1)).toBe(true);
    expect(ctrl.placeDigit(1)).toBe(false);
    const conflicts = ctrl.getConflicts();
    expect(conflicts.has(0)).toBe(true);
    expect(conflicts.has(1)).toBe(true);
    expect(ctrl.combo).toBe(0);

    // Also verify standalone conflict detection on column duplicate
    const colDup = [
      1, 0, 0, 0,
      0, 0, 0, 0,
      1, 0, 0, 0,
      0, 0, 0, 0,
    ];
    expect(findSudokuConflicts(colDup)).toEqual(new Set([0, 8]));
    ctrl.stop();
  });

  it("awards +8 per unique correct cell and +50 bonus on puzzle completion without double scoring", () => {
    const events: GameEvent[] = [];
    const ctrl = new SudokuMiniController(45, (e) => events.push(e));
    ctrl.start();

    const first = SUDOKU_MINI_PUZZLES[0]!;
    const emptyIndices = first.givens
      .map((val, idx) => (val === 0 ? idx : -1))
      .filter((idx) => idx >= 0);

    // Place first empty cell correctly, clear it, and re-place: should only score once
    const firstEmpty = emptyIndices[0]!;
    expect(ctrl.selectCell(firstEmpty)).toBe(true);
    expect(ctrl.placeDigit(first.solution[firstEmpty]!)).toBe(true);
    expect(ctrl.score).toBe(SUDOKU_CELL_POINTS);

    expect(ctrl.selectCell(firstEmpty)).toBe(true);
    expect(ctrl.clearSelected()).toBe(true);
    expect(ctrl.placeDigit(first.solution[firstEmpty]!)).toBe(true);
    expect(ctrl.score).toBe(SUDOKU_CELL_POINTS);

    // Fill the remaining empty cells to complete puzzle 1
    for (const idx of emptyIndices.slice(1)) {
      ctrl.selectCell(idx);
      expect(ctrl.placeDigit(first.solution[idx]!)).toBe(true);
    }

    const expected = emptyIndices.length * SUDOKU_CELL_POINTS + SUDOKU_BOARD_BONUS;
    expect(ctrl.score).toBe(expected);
    expect(ctrl.solvedCount).toBe(1);
    expect(ctrl.puzzleIndex).toBe(1);
    ctrl.stop();
  });

  it("clamps score to [0, 2000] and emits progress + finish on timer end", () => {
    expect(clampSudokuScore(-50)).toBe(0);
    expect(clampSudokuScore(2500)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new SudokuMiniController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1998;
    const first = SUDOKU_MINI_PUZZLES[0]!;
    const emptyIdx = first.givens.findIndex((v) => v === 0);
    ctrl.selectCell(emptyIdx);
    ctrl.placeDigit(first.solution[emptyIdx]!);
    expect(ctrl.score).toBe(2000);

    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    const finish = events.find((e) => e.kind === "finish");
    expect(finish).toBeDefined();
    if (finish?.kind === "finish") {
      expect(finish.score).toBe(2000);
    }
    ctrl.stop();
  });
});
