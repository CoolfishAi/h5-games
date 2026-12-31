import { afterEach, describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_NUMBER_SPRINT_SKIN,
  NumberSprintController,
  gridSizeForBoard,
  numberSprintEngineParamsSchema,
  numberSprintManifest,
  resolveNumberSprintSkin,
} from "../src/index.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("number-sprint manifest and strict params", () => {
  it("conforms to GameEngineManifestSchema with expected skin slots", () => {
    expect(GameEngineManifestSchema.safeParse(numberSprintManifest).success).toBe(true);
    expect(numberSprintManifest.engineId).toBe("number-sprint");
    expect(numberSprintManifest.mode).toBe("score");
    expect(numberSprintManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "bgImage",
      "boardBg",
      "activeTileColor",
      "doneTileColor",
    ]);

    expect(
      numberSprintEngineParamsSchema.safeParse({
        tapPoints: 10,
        clearBonus: 35,
        wrongPenalty: 5,
      }).success,
    ).toBe(true);
    expect(numberSprintEngineParamsSchema.safeParse({ clearBonus: 999 }).success).toBe(false);
    expect(numberSprintEngineParamsSchema.safeParse({ unknown: 1 }).success).toBe(false);

    const skin = resolveNumberSprintSkin({ activeTileColor: "#22D3EE" });
    expect(skin.activeTileColor).toBe("#22D3EE");
    expect(skin.boardBg).toBe(DEFAULT_NUMBER_SPRINT_SKIN.boardBg);
  });

  it("progresses grid size 3x3 -> 4x4 -> 5x5+", () => {
    expect(gridSizeForBoard(1)).toBe(3);
    expect(gridSizeForBoard(2)).toBe(4);
    expect(gridSizeForBoard(3)).toBe(5);
    expect(gridSizeForBoard(7)).toBe(5);
  });
});

describe("NumberSprintController progression, scoring, clamping, and lifecycle", () => {
  it("advances boards 3x3 -> 4x4 -> 5x5 with clear bonuses, wrong tap penalties, and clamping", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new NumberSprintController({
      durationSec: 10,
      tapPoints: 10,
      clearBonus: 35,
      wrongPenalty: 5,
      rng: () => 0.4,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    expect(controller.getState().gridSize).toBe(3);
    expect(controller.getState().cells.length).toBe(9);
    expect(new Set(controller.getState().cells).size).toBe(9);

    // Wrong tap floors at 0 and shakes
    expect(controller.tapNumber(2)).toBe(-5);
    expect(controller.getState().score).toBe(0);
    expect(controller.getState().wrongCellValue).toBe(2);
    expect(controller.getState().combo).toBe(0);

    // Complete 3x3 board (1..9)
    for (let n = 1; n <= 8; n += 1) {
      expect(controller.tapNumber(n)).toBe(10);
      // Re-tapping already done cell is a no-op
      expect(controller.tapNumber(n)).toBe(0);
    }
    expect(controller.tapNumber(9)).toBe(45); // 10 + 35 clear bonus
    expect(controller.getState().score).toBe(125);
    expect(controller.getState().clearedBoards).toBe(1);
    expect(controller.getState().boardNumber).toBe(2);
    expect(controller.getState().gridSize).toBe(4);
    expect(controller.getState().expectedNumber).toBe(1);

    // Complete 4x4 board (1..16) -> 5x5
    for (let n = 1; n <= 16; n += 1) {
      controller.tapNumber(n);
    }
    expect(controller.getState().clearedBoards).toBe(2);
    expect(controller.getState().boardNumber).toBe(3);
    expect(controller.getState().gridSize).toBe(5);
    expect(controller.getState().cells.length).toBe(25);

    // Clamp ceiling at 2000
    for (let b = 0; b < 8; b += 1) {
      const total = controller.getState().gridSize * controller.getState().gridSize;
      for (let n = 1; n <= total; n += 1) {
        controller.tapNumber(n);
      }
    }
    expect(controller.getState().score).toBe(2000);

    // Pause freezes countdown
    const pausedMs = controller.getState().remainingMs;
    controller.pause();
    expect(controller.tapNumber(1)).toBe(0);
    vi.advanceTimersByTime(3000);
    expect(controller.getState().remainingMs).toBe(pausedMs);

    controller.resume();
    vi.advanceTimersByTime(10_500);
    expect(controller.getState().status).toBe("finished");

    const finishEv = events.find((e) => e.kind === "finish");
    expect(finishEv).toBeDefined();
    if (finishEv && finishEv.kind === "finish") {
      expect(finishEv.score).toBe(2000);
      expect(finishEv.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes pause, rejects post-deadline inputs with 0 extra points, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    let wallMs = 30_000;
    const events: GameEvent[] = [];
    const controller = new NumberSprintController({
      durationSec: 10,
      tapPoints: 10,
      rng: () => 0.4,
      now: () => wallMs,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    for (let i = 0; i < 4; i += 1) {
      wallMs += 500;
      vi.advanceTimersByTime(100);
    }
    expect(controller.getState().remainingMs).toBe(8000);

    controller.pause();
    wallMs += 15_000;
    vi.advanceTimersByTime(500);
    expect(controller.getState().status).toBe("paused");
    expect(controller.tapNumber(1)).toBe(0);
    expect(controller.getState().remainingMs).toBe(8000);

    controller.resume();
    expect(controller.tapNumber(1)).toBe(10);
    const scoreBeforeDeadline = controller.getState().score;
    expect(scoreBeforeDeadline).toBe(10);

    // Post-deadline input must expire cleanly with 0 extra points
    wallMs += 8_500;
    expect(controller.tapNumber(2)).toBe(0);
    expect(controller.getState().status).toBe("finished");
    expect(controller.getState().score).toBe(scoreBeforeDeadline);
    expect(events.filter((e) => e.kind === "finish")).toHaveLength(1);

    // Destroy while paused prevents timer resurrection on resume()
    const events2: GameEvent[] = [];
    const ctrl2 = new NumberSprintController({
      durationSec: 10,
      now: () => wallMs,
      onEmit: (ev) => events2.push(ev),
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
    expect(ctrl2.tapNumber(1)).toBe(0);
  });
});
