import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  applyFloodColor,
  clampFloodScore,
  ColorFloodController,
  colorFloodManifest,
  computeFloodTerritory,
  DEFAULT_COLOR_FLOOD_SKIN,
  engineParamsSchema,
  estimateGreedyFloodMoves,
  FLOOD_CELL_COUNT,
  FLOOD_CLEAR_BASE_POINTS,
  FLOOD_COLOR_COUNT,
  FLOOD_MAX_MOVES,
  FLOOD_REMAINING_MOVE_BONUS,
  FLOOD_TILE_POINTS,
  generateFloodBoard,
  resolveColorFloodSkin,
} from "../src/index.js";

describe("color-flood DOM strategy engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(colorFloodManifest.engineId).toBe("color-flood");
    expect(colorFloodManifest.mode).toBe("score");
    expect(colorFloodManifest.logicalWidth).toBe(390);
    expect(colorFloodManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ colors: 6 }).success).toBe(false);

    const skin = resolveColorFloodSkin({ themePrimary: "#DB2777" });
    expect(skin.themePrimary).toBe("#DB2777");
    expect(skin.accentColor).toBe(DEFAULT_COLOR_FLOOD_SKIN.accentColor);
  });

  it("generates 6x6 boards solvable within 14 moves and expands BFS territory accurately", () => {
    for (let i = 1; i <= 10; i += 1) {
      const board = generateFloodBoard(202616 + i * 6133);
      expect(board).toHaveLength(FLOOD_CELL_COUNT);
      expect(computeFloodTerritory(board).size).toBeLessThan(FLOOD_CELL_COUNT);
      const greedyMoves = estimateGreedyFloodMoves(board, FLOOD_MAX_MOVES);
      expect(greedyMoves).not.toBeNull();
      expect(greedyMoves!).toBeLessThanOrEqual(FLOOD_MAX_MOVES);
    }

    // Controlled 6x6 board: top row all color 0, rest color 1 -> 1 move to color 1 unifies all 36!
    const almostUnified = Array.from({ length: FLOOD_CELL_COUNT }, (_, idx) =>
      idx < 6 ? 0 : 1,
    );
    expect(computeFloodTerritory(almostUnified).size).toBe(6);
    const step = applyFloodColor(almostUnified, 1);
    expect(step.previousSize).toBe(6);
    expect(step.nextTerritory.size).toBe(FLOOD_CELL_COUNT);
  });

  it("scores +2 per absorbed tile, awards +55 + remaining-moves bonus on unify, and ignores current color", () => {
    const events: GameEvent[] = [];
    const ctrl = new ColorFloodController(45, (e) => events.push(e));
    ctrl.start();

    // Tapping current color must be a no-op
    expect(ctrl.pickColor(ctrl.currentColor())).toBe(false);
    expect(ctrl.movesLeft).toBe(FLOOD_MAX_MOVES);

    // Put controller on a 1-move-to-unify board
    ctrl.board = Array.from({ length: FLOOD_CELL_COUNT }, (_, idx) =>
      idx < 10 ? 0 : 2,
    );
    ctrl.territory = computeFloodTerritory(ctrl.board);
    ctrl.movesLeft = 10;

    expect(ctrl.pickColor(2)).toBe(true);
    const absorbed = FLOOD_CELL_COUNT - 10;
    const expected =
      absorbed * FLOOD_TILE_POINTS +
      FLOOD_CLEAR_BASE_POINTS +
      9 * FLOOD_REMAINING_MOVE_BONUS;
    expect(ctrl.score).toBe(expected);
    expect(ctrl.clearedBoards).toBe(1);
    expect(ctrl.boardNumber).toBe(2);
    expect(ctrl.movesLeft).toBe(FLOOD_MAX_MOVES);
    ctrl.stop();
  });

  it("resets to a fresh board when 14 moves run out without ending the timer early", () => {
    const events: GameEvent[] = [];
    const ctrl = new ColorFloodController(45, (e) => events.push(e));
    ctrl.start();
    ctrl.combo = 3;
    const initialBoardNum = ctrl.boardNumber;

    // Spend 14 moves alternating between two colors that don't clear the board
    ctrl.board = Array.from(
      { length: FLOOD_CELL_COUNT },
      (_, idx) => (idx === 0 ? 0 : 1 + (idx % (FLOOD_COLOR_COUNT - 1))),
    );
    ctrl.territory = computeFloodTerritory(ctrl.board);
    ctrl.movesLeft = 1;
    // Choose a color not adjacent to cell 0 so it cannot unify in 1 move
    const nonAdjacentColor = [0, 1, 2, 3, 4].find(
      (c) => c !== ctrl.board[0] && c !== ctrl.board[1] && c !== ctrl.board[6],
    )!;
    expect(ctrl.pickColor(nonAdjacentColor)).toBe(true);

    expect(ctrl.phase).toBe("playing");
    expect(ctrl.combo).toBe(0);
    expect(ctrl.boardNumber).toBe(initialBoardNum + 1);
    expect(ctrl.movesLeft).toBe(FLOOD_MAX_MOVES);
    expect(events.some((e) => e.kind === "finish")).toBe(false);
    ctrl.stop();
  });

  it("clamps score to [0, 2000] and finishes cleanly after duration expires", () => {
    expect(clampFloodScore(-20)).toBe(0);
    expect(clampFloodScore(5000)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new ColorFloodController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1990;
    ctrl.board = Array.from({ length: FLOOD_CELL_COUNT }, (_, idx) =>
      idx === 0 ? 0 : 3,
    );
    ctrl.territory = computeFloodTerritory(ctrl.board);
    ctrl.pickColor(3);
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
      let wallMs = 30_000;
      const events: GameEvent[] = [];
      const ctrl = new ColorFloodController(10, (e) => events.push(e), undefined, 202616, () => wallMs);
      ctrl.start();

      // Delayed wall-clock tracking + zero-delta interval non-double-count
      const nextColor = (ctrl.currentColor() + 1) % FLOOD_COLOR_COUNT;
      wallMs += 500;
      expect(ctrl.pickColor(nextColor)).toBe(true);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);

      // Pause excludes wall-clock time and rejects gameplay input
      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      wallMs += 25_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.pickColor((ctrl.currentColor() + 1) % FLOOD_COLOR_COUNT)).toBe(false);

      ctrl.resume();
      wallMs += 2500;
      vi.advanceTimersByTime(100);
      expect(ctrl.phase).toBe("playing");
      expect(ctrl.elapsedMs).toBe(3000);
      ctrl.destroy();

      // Post-deadline input before interval fires rejects with 0 extra points
      const ctrlLate = new ColorFloodController(10, () => {}, undefined, 202616, () => wallMs);
      ctrlLate.start();
      ctrlLate.board = Array.from({ length: FLOOD_CELL_COUNT }, (_, idx) => (idx < 10 ? 0 : 2));
      ctrlLate.territory = computeFloodTerritory(ctrlLate.board);
      wallMs += 10_001;
      expect(ctrlLate.pickColor(2)).toBe(false);
      expect(ctrlLate.phase).toBe("ended");
      expect(ctrlLate.score).toBe(0);
      ctrlLate.destroy();

      // Destroy while paused prevents resume() timer resurrection
      const pausedEvents: GameEvent[] = [];
      const ctrlPaused = new ColorFloodController(10, (e) => pausedEvents.push(e), undefined, 202616, () => wallMs);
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
