import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  clampNonogramScore,
  cluesEqual,
  computeLineClues,
  computePatternClues,
  DEFAULT_NONOGRAM_PIC_SKIN,
  engineParamsSchema,
  getColSlice,
  isGridMatchingClues,
  NONOGRAM_CLEAR_BASE_POINTS,
  NONOGRAM_PATTERNS,
  NONOGRAM_SIZE,
  NonogramPicController,
  nonogramPicManifest,
  resolveNonogramPicSkin,
} from "../src/index.js";

function countNonogramSolutions(
  targetClues: {
    readonly rows: readonly (readonly number[])[];
    readonly cols: readonly (readonly number[])[];
  },
  limit = 2,
): number {
  const validRowsPerIdx: boolean[][][] = [];
  for (let r = 0; r < NONOGRAM_SIZE; r += 1) {
    const matches: boolean[][] = [];
    for (let mask = 0; mask < 1 << NONOGRAM_SIZE; mask += 1) {
      const row: boolean[] = [];
      for (let c = 0; c < NONOGRAM_SIZE; c += 1) {
        row.push(((mask >> c) & 1) === 1);
      }
      if (cluesEqual(computeLineClues(row), targetClues.rows[r]!)) {
        matches.push(row);
      }
    }
    validRowsPerIdx.push(matches);
  }

  let count = 0;
  const chosen: boolean[][] = [];
  const search = (rowIdx: number): void => {
    if (count >= limit) return;
    if (rowIdx === NONOGRAM_SIZE) {
      const flat = chosen.flat();
      for (let c = 0; c < NONOGRAM_SIZE; c += 1) {
        if (!cluesEqual(computeLineClues(getColSlice(flat, c)), targetClues.cols[c]!)) {
          return;
        }
      }
      count += 1;
      return;
    }
    for (const candidate of validRowsPerIdx[rowIdx]!) {
      chosen.push(candidate);
      search(rowIdx + 1);
      chosen.pop();
    }
  };
  search(0);
  return count;
}

describe("nonogram-pic DOM puzzle engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(nonogramPicManifest.engineId).toBe("nonogram-pic");
    expect(nonogramPicManifest.mode).toBe("score");
    expect(nonogramPicManifest.logicalWidth).toBe(390);
    expect(nonogramPicManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ bad: true }).success).toBe(false);

    const resolved = resolveNonogramPicSkin({
      themePrimary: "#7C3AED",
      accentColor: "#0EA5E9",
    });
    expect(resolved.themePrimary).toBe("#7C3AED");
    expect(resolved.accentColor).toBe("#0EA5E9");
    expect(resolved.themeBgBottom).toBe(DEFAULT_NONOGRAM_PIC_SKIN.themeBgBottom);
  });

  it("computes accurate run-length clues and proves all 6 pixel art patterns are uniquely solvable", () => {
    expect(computeLineClues([false, false, false, false, false])).toEqual([0]);
    expect(computeLineClues([true, false, true, true, false])).toEqual([1, 2]);
    expect(computeLineClues([true, true, true, true, true])).toEqual([5]);

    expect(NONOGRAM_PATTERNS).toHaveLength(6);
    expect(NONOGRAM_PATTERNS.map((p) => p.name)).toEqual([
      "爱心",
      "星星",
      "皇冠",
      "礼盒",
      "音符",
      "钻石",
    ]);

    for (const pattern of NONOGRAM_PATTERNS) {
      expect(pattern.grid).toHaveLength(25);
      const clues = computePatternClues(pattern.grid);
      expect(isGridMatchingClues(pattern.grid, clues)).toBe(true);
      expect(countNonogramSolutions(clues, 2)).toBe(1);
    }
  });

  it("highlights satisfied rows/cols, awards +55 + combo bonus on solve, and advances pattern", () => {
    const events: GameEvent[] = [];
    const ctrl = new NonogramPicController(45, (e) => events.push(e));
    ctrl.start();

    const heart = NONOGRAM_PATTERNS[0]!;
    // Toggle row 1 completely (all 5 cells filled -> satisfies [5])
    for (let c = 0; c < 5; c += 1) {
      ctrl.toggleCell(5 + c);
    }
    expect(ctrl.getRowSatisfaction()[1]).toBe(true);

    // Clear and fill the entire Heart pattern
    ctrl.clearBoard();
    let completed = false;
    heart.grid.forEach((filled, idx) => {
      if (filled) {
        completed = ctrl.toggleCell(idx);
      }
    });
    expect(completed).toBe(true);
    expect(ctrl.score).toBe(NONOGRAM_CLEAR_BASE_POINTS);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.solvedCount).toBe(1);
    expect(ctrl.lastSolvedName).toBe("爱心");
    expect(ctrl.patternIndex).toBe(1);

    // Solve second pattern (Star) -> gets +55 + 10 combo bonus = +65
    const star = NONOGRAM_PATTERNS[1]!;
    star.grid.forEach((filled, idx) => {
      if (filled) {
        ctrl.toggleCell(idx);
      }
    });
    expect(ctrl.score).toBe(NONOGRAM_CLEAR_BASE_POINTS + (NONOGRAM_CLEAR_BASE_POINTS + 10));
    expect(ctrl.combo).toBe(2);
    expect(ctrl.solvedCount).toBe(2);
    ctrl.stop();
  });

  it("clamps score to [0, 2000] and emits progress + finish on duration expiration", () => {
    expect(clampNonogramScore(-10)).toBe(0);
    expect(clampNonogramScore(3500)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new NonogramPicController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1980;
    const heart = NONOGRAM_PATTERNS[0]!;
    heart.grid.forEach((filled, idx) => {
      if (filled) ctrl.toggleCell(idx);
    });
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

  it("enforces wall-clock deadline under throttled callbacks, avoids zero-delta double counting, excludes paused time, rejects post-deadline input, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 45_000;
      const events: GameEvent[] = [];
      const ctrl = new NonogramPicController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      // Delayed wall-clock tracking + zero-delta interval non-double-count
      wallMs += 500;
      ctrl.toggleCell(0);
      expect(ctrl.board[0]).toBe(true);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);

      // Pause excludes wall-clock time and rejects gameplay input
      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      wallMs += 25_000;
      vi.advanceTimersByTime(500);
      ctrl.toggleCell(1);
      expect(ctrl.board[1]).toBe(false);

      ctrl.resume();
      wallMs += 2500;
      vi.advanceTimersByTime(100);
      expect(ctrl.phase).toBe("playing");
      expect(ctrl.elapsedMs).toBe(3000);
      ctrl.destroy();

      // Post-deadline input before interval fires rejects with 0 extra points
      const ctrlLate = new NonogramPicController(10, () => {}, undefined, () => wallMs);
      ctrlLate.start();
      const heart = NONOGRAM_PATTERNS[0]!;
      const filledIndices = heart.grid
        .map((filled, idx) => (filled ? idx : -1))
        .filter((idx) => idx >= 0);
      for (const idx of filledIndices.slice(0, -1)) {
        ctrlLate.toggleCell(idx);
      }
      wallMs += 10_001;
      expect(ctrlLate.toggleCell(filledIndices[filledIndices.length - 1]!)).toBe(false);
      expect(ctrlLate.phase).toBe("ended");
      expect(ctrlLate.score).toBe(0);
      ctrlLate.destroy();

      // Destroy while paused prevents resume() timer resurrection
      const pausedEvents: GameEvent[] = [];
      const ctrlPaused = new NonogramPicController(10, (e) => pausedEvents.push(e), undefined, () => wallMs);
      ctrlPaused.start();
      wallMs += 2000;
      ctrlPaused.pause();
      expect(ctrlPaused.phase).toBe("paused");
      expect(ctrlPaused.elapsedMs).toBe(2000);
      ctrlPaused.destroy();
      const before = pausedEvents.length;
      ctrlPaused.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(pausedEvents.length).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
