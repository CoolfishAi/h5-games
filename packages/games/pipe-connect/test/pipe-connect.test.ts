import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  clampPipeScore,
  computeEnergizedTiles,
  DEFAULT_PIPE_CONNECT_SKIN,
  engineParamsSchema,
  getPipePorts,
  PIPE_CELL_COUNT,
  PIPE_CIRCUIT_BASE_POINTS,
  PIPE_CIRCUIT_LEVELS,
  PIPE_SOURCE_INDEX,
  PIPE_TARGET_INDEX,
  PipeConnectController,
  pipeConnectManifest,
  resolvePipeConnectSkin,
} from "../src/index.js";

describe("pipe-connect DOM circuit puzzle engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(pipeConnectManifest.engineId).toBe("pipe-connect");
    expect(pipeConnectManifest.mode).toBe("score");
    expect(pipeConnectManifest.logicalWidth).toBe(390);
    expect(pipeConnectManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ gridSize: 5 }).success).toBe(false);

    const skin = resolvePipeConnectSkin({
      themePrimary: "#0284C7",
      accentColor: "#FACC15",
    });
    expect(skin.themePrimary).toBe("#0284C7");
    expect(skin.accentColor).toBe("#FACC15");
    expect(skin.themeBgTop).toBe(DEFAULT_PIPE_CONNECT_SKIN.themeBgTop);
  });

  it("verifies pipe port rotations and proves all 6 circuits are scrambled initially and solvable", () => {
    expect(getPipePorts("straight", 0)).toEqual([0, 2]);
    expect(getPipePorts("straight", 1)).toEqual([1, 3]);
    expect(getPipePorts("elbow", 0)).toEqual([0, 1]);
    expect(getPipePorts("elbow", 2)).toEqual([2, 3]);
    expect(getPipePorts("tee", 1)).toEqual([1, 2, 3]);
    expect(getPipePorts("cross", 3)).toEqual([3, 0, 1, 2]);

    expect(PIPE_CIRCUIT_LEVELS).toHaveLength(6);
    for (const level of PIPE_CIRCUIT_LEVELS) {
      expect(level.tiles).toHaveLength(PIPE_CELL_COUNT);

      const scrambled = level.tiles.map((t) => ({
        type: t.type,
        rotation: t.initialRotation,
      }));
      const initialEnergized = computeEnergizedTiles(scrambled);
      expect(initialEnergized.has(PIPE_SOURCE_INDEX)).toBe(true);
      expect(initialEnergized.has(PIPE_TARGET_INDEX)).toBe(false);

      const solved = level.tiles.map((t) => ({
        type: t.type,
        rotation: t.solvedRotation,
      }));
      const solvedEnergized = computeEnergizedTiles(solved);
      expect(solvedEnergized.has(PIPE_SOURCE_INDEX)).toBe(true);
      expect(solvedEnergized.has(PIPE_TARGET_INDEX)).toBe(true);
    }
  });

  it("rotates tiles to align circuit, scores +55 + combo bonus, and advances to next circuit", () => {
    const events: GameEvent[] = [];
    const ctrl = new PipeConnectController(45, (e) => events.push(e));
    ctrl.start();

    const solveCurrentCircuit = () => {
      const level = ctrl.currentLevel();
      const targetSolvedCount = ctrl.solvedCount + 1;
      for (let i = 0; i < PIPE_CELL_COUNT; i += 1) {
        if (ctrl.solvedCount >= targetSolvedCount) break;
        const wanted = level.tiles[i]!.solvedRotation;
        while (
          ctrl.solvedCount < targetSolvedCount &&
          ctrl.tiles[i]!.rotation !== wanted
        ) {
          ctrl.rotate(i);
        }
      }
    };

    solveCurrentCircuit();
    expect(ctrl.solvedCount).toBe(1);
    expect(ctrl.levelIndex).toBe(1);
    expect(ctrl.score).toBe(PIPE_CIRCUIT_BASE_POINTS);

    solveCurrentCircuit();
    expect(ctrl.solvedCount).toBe(2);
    expect(ctrl.levelIndex).toBe(2);
    expect(ctrl.score).toBe(PIPE_CIRCUIT_BASE_POINTS + (PIPE_CIRCUIT_BASE_POINTS + 10));
    ctrl.stop();
  });

  it("clamps score to [0, 2000] and emits progress + finish on timer expiration", () => {
    expect(clampPipeScore(-1)).toBe(0);
    expect(clampPipeScore(9999)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new PipeConnectController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1970;

    const level = ctrl.currentLevel();
    for (let i = 0; i < PIPE_CELL_COUNT; i += 1) {
      if (ctrl.solvedCount > 0) break;
      const wanted = level.tiles[i]!.solvedRotation;
      while (ctrl.solvedCount === 0 && ctrl.tiles[i]!.rotation !== wanted) {
        ctrl.rotate(i);
      }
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
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      const ctrl = new PipeConnectController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      // Delayed wall-clock tracking + zero-delta interval non-double-count
      const initialRot = ctrl.tiles[0]!.rotation;
      wallMs += 500;
      ctrl.rotate(0);
      expect(ctrl.tiles[0]!.rotation).not.toBe(initialRot);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);

      // Pause excludes wall-clock time and rejects gameplay input
      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      const pausedRot = ctrl.tiles[1]!.rotation;
      wallMs += 25_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.rotate(1)).toBe(false);
      expect(ctrl.tiles[1]!.rotation).toBe(pausedRot);

      ctrl.resume();
      wallMs += 2500;
      vi.advanceTimersByTime(100);
      expect(ctrl.phase).toBe("playing");
      expect(ctrl.elapsedMs).toBe(3000);
      ctrl.destroy();

      // Post-deadline input before interval fires rejects with 0 extra points
      const ctrlLate = new PipeConnectController(10, () => {}, undefined, () => wallMs);
      ctrlLate.start();
      const level = ctrlLate.currentLevel();
      for (let i = 0; i < PIPE_CELL_COUNT - 1; i += 1) {
        ctrlLate.tiles[i]!.rotation = level.tiles[i]!.solvedRotation;
      }
      ctrlLate.tiles[PIPE_TARGET_INDEX]!.rotation =
        level.tiles[PIPE_TARGET_INDEX]!.solvedRotation === 0 ? 3 : 0;
      wallMs += 10_001;
      expect(ctrlLate.rotate(PIPE_TARGET_INDEX)).toBe(false);
      expect(ctrlLate.phase).toBe("ended");
      expect(ctrlLate.score).toBe(0);
      ctrlLate.destroy();

      // Destroy while paused prevents resume() timer resurrection
      const pausedEvents: GameEvent[] = [];
      const ctrlPaused = new PipeConnectController(10, (e) => pausedEvents.push(e), undefined, () => wallMs);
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
