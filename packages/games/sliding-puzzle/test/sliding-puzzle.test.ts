import { describe, expect, it, vi } from "vitest";
import {
  slidingPuzzleEngineParamsSchema,
  slidingPuzzleManifest,
} from "../src/manifest.js";
import {
  createShuffledBoard,
  createSlidingPuzzleController,
  isSolved3x3,
  isSolvable3x3,
} from "../src/controller.js";
import { shouldAcceptSlidingPuzzleKey } from "../src/index.js";

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("@h5-games/game-sliding-puzzle", () => {
  it("validates strict params, canonical skin slots, and 100% solvable 3x3 shuffles across 50 seeds", () => {
    expect(
      slidingPuzzleEngineParamsSchema.safeParse({
        clearPoints: 80,
        shuffleSteps: 16,
      }).success,
    ).toBe(true);
    expect(
      slidingPuzzleEngineParamsSchema.safeParse({ clearPoints: 500 }).success,
    ).toBe(false);
    expect(
      slidingPuzzleEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = slidingPuzzleManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "puzzleImage",
        "boardBg",
      ]),
    );

    expect(isSolvable3x3([1, 2, 3, 4, 5, 6, 7, 8, 0])).toBe(true);
    expect(isSolvable3x3([1, 2, 3, 4, 5, 6, 8, 7, 0])).toBe(false);

    for (let seed = 1; seed <= 50; seed += 1) {
      const board = createShuffledBoard(16, seededRng(seed));
      expect(board).toHaveLength(9);
      expect(isSolvable3x3(board)).toBe(true);
      expect(isSolved3x3(board)).toBe(false);
    }
  });

  it("slides adjacent tiles, awards home progress (+5) and full clear (+80), guards pause/editable, clamps <= 2000", () => {
    vi.useFakeTimers();
    const events: { kind: string; score?: number; durationMs?: number }[] = [];
    // One move away from solved: [1,2,3,4,5,6,7,0,8]
    const controller = createSlidingPuzzleController({
      durationSec: 45,
      clearPoints: 80,
      shuffleSteps: 16,
      initialBoard: [1, 2, 3, 4, 5, 6, 7, 0, 8],
      rng: seededRng(42),
      onEvent: (ev) => {
        events.push({
          kind: ev.kind,
          score: "score" in ev ? ev.score : undefined,
          durationMs: "durationMs" in ev ? ev.durationMs : undefined,
        });
      },
    });

    expect(controller.slideTile(8)).toBe(false); // idle
    controller.start();

    // Non-adjacent tap (index 0) is a safe no-op
    expect(controller.slideTile(0)).toBe(false);

    // Pause & editable guards
    controller.pause();
    expect(controller.slideTile(8)).toBe(false);
    expect(controller.slideDirection("left")).toBe(false);
    expect(shouldAcceptSlidingPuzzleKey("running", true)).toBe(false);
    expect(
      shouldAcceptSlidingPuzzleKey("running", false, { tagName: "INPUT" }),
    ).toBe(false);
    controller.resume();

    // Peek toggle
    controller.setPeek(true);
    expect(controller.getSnapshot().peeking).toBe(true);
    controller.setPeek(false);
    expect(controller.getSnapshot().peeking).toBe(false);

    // Slide tile 8 left into blank at index 7 -> tile 8 enters home? Actually home for tile 8 is index 7!
    // Board [1,2,3,4,5,6,7,0,8] -> slideDirection("left") moves index 8 (value 8) into index 7 => [1,2,3,4,5,6,7,8,0] SOLVED!
    expect(controller.slideDirection("left")).toBe(true);
    const snapAfterClear = controller.getSnapshot();
    expect(snapAfterClear.clears).toBe(1);
    expect(snapAfterClear.score).toBe(85); // +5 home milestone for tile 8 + 80 clearPoints
    expect(isSolvable3x3(snapAfterClear.tiles)).toBe(true);
    expect(isSolved3x3(snapAfterClear.tiles)).toBe(false);

    // Finish on timer expiry
    vi.advanceTimersByTime(45_100);
    const finish = events.find((e) => e.kind === "finish");
    expect(finish).toBeDefined();
    expect(finish!.score).toBeLessThanOrEqual(2000);
    expect(finish!.durationMs).toBeGreaterThanOrEqual(45_000);

    controller.destroy();
    vi.useRealTimers();
  });

  it("clamps total score strictly <= 2000 across repeated solves", () => {
    vi.useFakeTimers();
    let clears = 0;
    const controller = createSlidingPuzzleController({
      durationSec: 60,
      clearPoints: 200,
      shuffleSteps: 8,
      boardFactory: () => [1, 2, 3, 4, 5, 6, 7, 0, 8],
      onEvent: () => {},
    });
    controller.start();
    for (let i = 0; i < 15; i += 1) {
      if (controller.slideTile(8)) clears += 1;
    }
    expect(clears).toBe(15);
    expect(controller.getSnapshot().score).toBe(2000);
    controller.destroy();
    vi.useRealTimers();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes pause, rejects post-deadline slides with 0 extra points, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 70_000;
      const events: { kind: string; score?: number }[] = [];
      const controller = createSlidingPuzzleController({
        durationSec: 10,
        clearPoints: 80,
        shuffleSteps: 8,
        boardFactory: () => [1, 2, 3, 4, 5, 6, 7, 0, 8],
        now: () => wallMs,
        onEvent: (ev) => {
          events.push({
            kind: ev.kind,
            score: "score" in ev ? ev.score : undefined,
          });
        },
      });

      controller.start();
      for (let i = 0; i < 4; i += 1) {
        wallMs += 500;
        vi.advanceTimersByTime(100);
      }
      expect(controller.getSnapshot().remainingMs).toBe(8000);

      controller.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(controller.getSnapshot().status).toBe("paused");
      expect(controller.slideTile(8)).toBe(false);
      expect(controller.getSnapshot().remainingMs).toBe(8000);

      controller.resume();
      expect(controller.slideTile(8)).toBe(true);
      const scoreBeforeDeadline = controller.getSnapshot().score;
      expect(scoreBeforeDeadline).toBe(85);
      expect(controller.getSnapshot().clearFlash).toBe(true);

      // clearFlash TTL expires cleanly via onTick(deltaMs)
      wallMs += 500;
      vi.advanceTimersByTime(100);
      expect(controller.getSnapshot().clearFlash).toBe(false);

      // Post-deadline slide expires immediately with 0 extra points
      wallMs += 8_000;
      expect(controller.slideTile(8)).toBe(false);
      expect(controller.getSnapshot().status).toBe("finished");
      expect(controller.getSnapshot().score).toBe(scoreBeforeDeadline);
      expect(events.filter((e) => e.kind === "finish")).toHaveLength(1);

      // Destroy while paused prevents timer resurrection on resume()
      const events2: string[] = [];
      const ctrl2 = createSlidingPuzzleController({
        durationSec: 10,
        clearPoints: 80,
        shuffleSteps: 8,
        boardFactory: () => [1, 2, 3, 4, 5, 6, 7, 0, 8],
        now: () => wallMs,
        onEvent: (ev) => events2.push(ev.kind),
      });
      ctrl2.start();
      wallMs += 500;
      vi.advanceTimersByTime(100);
      ctrl2.pause();
      ctrl2.destroy();
      const eventCountAfterDestroy = events2.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events2.length).toBe(eventCountAfterDestroy);
      expect(ctrl2.slideTile(8)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
