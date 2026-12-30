import { describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  Merge2048Controller,
  merge2048EngineParamsSchema,
  merge2048Manifest,
  slideBoard,
} from "../src/index.js";

describe("@h5-games/game-merge-2048", () => {
  it("exposes a valid manifest and strict engineParamsSchema without roundDurationSec", () => {
    expect(GameEngineManifestSchema.safeParse(merge2048Manifest).success).toBe(true);
    expect(merge2048Manifest.engineId).toBe("merge-2048");
    expect(merge2048Manifest.mode).toBe("score");
    expect(merge2048Manifest.skinSlots.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "boardBg",
        "tileAccent",
      ]),
    );

    expect(merge2048EngineParamsSchema.safeParse({ targetTile: 256 }).success).toBe(true);
    expect(
      merge2048EngineParamsSchema.safeParse({ targetTile: 256, roundDurationSec: 45 }).success,
    ).toBe(false);
    expect(merge2048EngineParamsSchema.safeParse({ targetTile: 16 }).success).toBe(false);
  });

  it("slides and merges rows deterministically with single-merge-per-tile rules across all 4 directions", () => {
    const left1 = slideBoard(
      [2, 2, 4, 0, 2, 2, 2, 2, 0, 4, 4, 8, 2, 4, 8, 16],
      "left",
    );
    expect(left1.moved).toBe(true);
    expect(left1.nextGrid.slice(0, 4)).toEqual([4, 4, 0, 0]);
    expect(left1.nextGrid.slice(4, 8)).toEqual([4, 4, 0, 0]);
    expect(left1.nextGrid.slice(8, 12)).toEqual([8, 8, 0, 0]);
    expect(left1.nextGrid.slice(12, 16)).toEqual([2, 4, 8, 16]);
    expect(left1.mergedValues).toEqual([4, 4, 4, 8]);

    const right1 = slideBoard(
      [0, 2, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      "right",
    );
    expect(right1.nextGrid.slice(0, 4)).toEqual([0, 0, 4, 4]);

    const up1 = slideBoard(
      [2, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0],
      "up",
    );
    expect([up1.nextGrid[0], up1.nextGrid[4], up1.nextGrid[8], up1.nextGrid[12]]).toEqual([
      4, 4, 0, 0,
    ]);

    const down1 = slideBoard(
      [4, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0],
      "down",
    );
    expect([down1.nextGrid[0], down1.nextGrid[4], down1.nextGrid[8], down1.nextGrid[12]]).toEqual([
      0, 0, 4, 4,
    ]);
  });

  it("awards milestone bonus once, clamps score <= 2000, recovers early deadlock < 1600ms, and finishes cleanly on late deadlock or timeout", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new Merge2048Controller({
      durationSec: 45,
      targetTile: 256,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    // Inject near-milestone board: merging two 128s -> 256 (+128 + 100 milestone = 228)
    controller.setGridForTest([
      128, 128, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(controller.move("left")).toBe(true);
    expect(controller.getState().score).toBe(228);
    expect(controller.getState().milestoneReached).toBe(true);

    // Second 256 merge must NOT grant milestone bonus again
    controller.setGridForTest([
      128, 128, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(controller.move("left")).toBe(true);
    expect(controller.getState().score).toBe(356);

    // Early deadlock at elapsed < 1600ms must clear 2 lowest tiles instead of premature finish
    controller.setGridForTest([
      2, 4, 8, 16,
      32, 64, 128, 2,
      4, 8, 16, 32,
      64, 128, 2, 2,
    ]);
    // After sliding left on bottom row (2+2 -> 4), inject a deadlocked board right after
    controller.setGridForTest([
      2, 4, 8, 16,
      4, 8, 16, 32,
      8, 16, 32, 64,
      16, 32, 64, 128,
    ]);
    controller.ensurePlayableOrFinish();
    expect(controller.getState().kind).toBe("running");
    expect(controller.getState().grid.filter((v) => v === 0).length).toBeGreaterThanOrEqual(2);
    expect(events.some((e) => e.kind === "finish")).toBe(false);

    // Advance >= 2000ms and trigger deadlock -> finishes cleanly with durationMs >= 1500 and clamped score
    vi.advanceTimersByTime(2200);
    controller.setScoreForTest(1995);
    controller.setGridForTest([
      64, 64, 8, 16,
      4, 8, 16, 32,
      8, 16, 32, 64,
      16, 32, 64, 128,
    ]);
    controller.move("left");
    expect(controller.getState().score).toBe(2000);

    controller.setGridForTest([
      2, 4, 8, 16,
      4, 8, 16, 32,
      8, 16, 32, 64,
      16, 32, 64, 128,
    ]);
    controller.ensurePlayableOrFinish();
    expect(controller.getState().kind).toBe("finished");
    const finishEvent = events.find((e) => e.kind === "finish");
    expect(finishEvent).toBeDefined();
    if (finishEvent && finishEvent.kind === "finish") {
      expect(finishEvent.score).toBe(2000);
      expect(finishEvent.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
    vi.useRealTimers();
  });
});
