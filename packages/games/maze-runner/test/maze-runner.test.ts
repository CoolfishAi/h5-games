import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  clampMazeScore,
  DEFAULT_MAZE_RUNNER_SKIN,
  engineParamsSchema,
  findMazeShortestPath,
  generateMaze7x7,
  MAZE_CELL_COUNT,
  MAZE_EXIT_BASE_POINTS,
  MAZE_GEM_COUNT,
  MAZE_GEM_POINTS,
  MAZE_SIZE,
  mazeCoords,
  mazeIndex,
  MazeRunnerController,
  mazeRunnerManifest,
  resolveMazeRunnerSkin,
} from "../src/index.js";

describe("maze-runner DOM strategy engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(mazeRunnerManifest.engineId).toBe("maze-runner");
    expect(mazeRunnerManifest.mode).toBe("score");
    expect(mazeRunnerManifest.logicalWidth).toBe(390);
    expect(mazeRunnerManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ seed: 1 }).success).toBe(false);

    const skin = resolveMazeRunnerSkin({ themePrimary: "#22D3EE" });
    expect(skin.themePrimary).toBe("#22D3EE");
    expect(skin.accentColor).toBe(DEFAULT_MAZE_RUNNER_SKIN.accentColor);
  });

  it("generates 100% solvable 7x7 mazes with symmetric walls and 3 reachable gems", () => {
    for (let s = 1; s <= 12; s += 1) {
      const maze = generateMaze7x7(s * 1337);
      expect(maze.size).toBe(MAZE_SIZE);
      expect(maze.cells).toHaveLength(MAZE_CELL_COUNT);
      expect(maze.start).toBe(0);
      expect(maze.exit).toBe(MAZE_CELL_COUNT - 1);
      expect(maze.gems).toHaveLength(MAZE_GEM_COUNT);

      // Verify wall symmetry across every adjacent cell pair
      for (let r = 0; r < MAZE_SIZE; r += 1) {
        for (let c = 0; c < MAZE_SIZE; c += 1) {
          const idx = mazeIndex(r, c);
          const cell = maze.cells[idx]!;
          if (c + 1 < MAZE_SIZE) {
            expect(cell.right).toBe(maze.cells[mazeIndex(r, c + 1)]!.left);
          }
          if (r + 1 < MAZE_SIZE) {
            expect(cell.bottom).toBe(maze.cells[mazeIndex(r + 1, c)]!.top);
          }
        }
      }

      // Path from (0,0) to (6,6) must exist
      const path = findMazeShortestPath(maze.cells, maze.start, maze.exit);
      expect(path).not.toBeNull();
      expect(path![0]).toBe(0);
      expect(path![path!.length - 1]).toBe(MAZE_CELL_COUNT - 1);

      // Every gem must be distinct from start/exit and reachable
      const gemSet = new Set(maze.gems);
      expect(gemSet.size).toBe(MAZE_GEM_COUNT);
      for (const gemIdx of maze.gems) {
        expect(gemIdx).not.toBe(maze.start);
        expect(gemIdx).not.toBe(maze.exit);
        expect(findMazeShortestPath(maze.cells, maze.start, gemIdx)).not.toBeNull();
      }
    }
  });

  it("moves along open corridors, collects gems (+15), and exits portal (+45 + combo) to next floor", () => {
    const events: GameEvent[] = [];
    const ctrl = new MazeRunnerController(40, (e) => events.push(e), undefined, 4242);
    ctrl.start();

    // Moving outside boundary must fail
    expect(ctrl.move("up")).toBe(false);
    expect(ctrl.move("left")).toBe(false);

    // Walk shortest path to first gem and verify +15
    const targetGem = ctrl.maze.gems[0]!;
    const pathToGem = findMazeShortestPath(ctrl.maze.cells, ctrl.playerPos, targetGem)!;
    for (let i = 1; i < pathToGem.length; i += 1) {
      expect(ctrl.tapCell(pathToGem[i]!)).toBe(true);
    }
    expect(ctrl.collectedGems.has(targetGem)).toBe(true);
    expect(ctrl.score).toBeGreaterThanOrEqual(MAZE_GEM_POINTS);

    const scoreBeforeExit = ctrl.score;
    const pathToExit = findMazeShortestPath(ctrl.maze.cells, ctrl.playerPos, ctrl.maze.exit)!;
    for (let i = 1; i < pathToExit.length; i += 1) {
      const from = mazeCoords(ctrl.playerPos);
      const to = mazeCoords(pathToExit[i]!);
      const dir =
        to.row < from.row
          ? "up"
          : to.row > from.row
            ? "down"
            : to.col < from.col
              ? "left"
              : "right";
      expect(ctrl.move(dir)).toBe(true);
    }

    expect(ctrl.floor).toBe(2);
    expect(ctrl.playerPos).toBe(0);
    expect(ctrl.score).toBeGreaterThanOrEqual(scoreBeforeExit + MAZE_EXIT_BASE_POINTS);
    ctrl.stop();
  });

  it("clamps score to [0, 2000] and finishes cleanly when timer expires", () => {
    expect(clampMazeScore(-5)).toBe(0);
    expect(clampMazeScore(4000)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new MazeRunnerController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1995;
    const gem = ctrl.maze.gems[0]!;
    const path = findMazeShortestPath(ctrl.maze.cells, 0, gem)!;
    for (let i = 1; i < path.length; i += 1) {
      ctrl.tapCell(path[i]!);
    }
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
      let wallMs = 35_000;
      const events: GameEvent[] = [];
      const ctrl = new MazeRunnerController(10, (e) => events.push(e), undefined, 4242, () => wallMs);
      ctrl.start();

      // Delayed wall-clock tracking + zero-delta interval non-double-count
      const gem = ctrl.maze.gems[0]!;
      const path = findMazeShortestPath(ctrl.maze.cells, ctrl.playerPos, gem)!;
      wallMs += 500;
      expect(ctrl.tapCell(path[1]!)).toBe(true);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);

      // Pause excludes wall-clock time and rejects gameplay input
      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      wallMs += 25_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.tapCell(path[2] ?? path[0]!)).toBe(false);

      ctrl.resume();
      wallMs += 2500;
      vi.advanceTimersByTime(100);
      expect(ctrl.phase).toBe("playing");
      expect(ctrl.elapsedMs).toBe(3000);
      ctrl.destroy();

      // Post-deadline input before interval fires rejects with 0 extra points
      const ctrlLate = new MazeRunnerController(10, () => {}, undefined, 4242, () => wallMs);
      ctrlLate.start();
      const lateGem = ctrlLate.maze.gems[0]!;
      const latePath = findMazeShortestPath(ctrlLate.maze.cells, ctrlLate.playerPos, lateGem)!;
      for (let i = 1; i < latePath.length - 1; i += 1) {
        ctrlLate.tapCell(latePath[i]!);
      }
      const scoreBeforeLate = ctrlLate.score;
      wallMs += 10_001;
      expect(ctrlLate.tapCell(lateGem)).toBe(false);
      expect(ctrlLate.phase).toBe("ended");
      expect(ctrlLate.score).toBe(scoreBeforeLate);
      ctrlLate.destroy();

      // Destroy while paused prevents resume() timer resurrection
      const pausedEvents: GameEvent[] = [];
      const ctrlPaused = new MazeRunnerController(10, (e) => pausedEvents.push(e), undefined, 4242, () => wallMs);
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
