import { afterEach, describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  ColorStroopController,
  DEFAULT_COLOR_STROOP_SKIN,
  STROOP_COLORS,
  buildStroopRound,
  colorStroopEngineParamsSchema,
  colorStroopManifest,
  resolveColorStroopSkin,
} from "../src/index.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("color-stroop manifest, invariants, and strict params", () => {
  it("conforms to GameEngineManifestSchema with expected skin slots", () => {
    expect(GameEngineManifestSchema.safeParse(colorStroopManifest).success).toBe(true);
    expect(colorStroopManifest.engineId).toBe("color-stroop");
    expect(colorStroopManifest.mode).toBe("score");
    expect(colorStroopManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "bgImage",
      "cardBg",
      "promptAccent",
    ]);

    expect(
      colorStroopEngineParamsSchema.safeParse({
        correctPoints: 15,
        wrongPenalty: 5,
      }).success,
    ).toBe(true);
    expect(colorStroopEngineParamsSchema.safeParse({ correctPoints: 100 }).success).toBe(false);
    expect(colorStroopEngineParamsSchema.safeParse({ foo: "bar" }).success).toBe(false);

    const skin = resolveColorStroopSkin({ cardBg: "#F8FAFC" });
    expect(skin.cardBg).toBe("#F8FAFC");
    expect(skin.promptAccent).toBe(DEFAULT_COLOR_STROOP_SKIN.promptAccent);
  });

  it("always generates mismatching word and ink colors with distinct shapes", () => {
    const shapes = STROOP_COLORS.map((c) => c.shape);
    expect(new Set(shapes).size).toBe(4);

    let seed = 17;
    const rng = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 100; i += 1) {
      const round = buildStroopRound(rng);
      expect(round.wordColor.id).not.toBe(round.inkColor.id);
    }
  });
});

describe("ColorStroopController scoring, clamping, pause, and finish lifecycle", () => {
  it("awards points with 3-streak bonus, penalizes wrong picks floored at 0, clamps at 2000, and finishes cleanly", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new ColorStroopController({
      durationSec: 10,
      correctPoints: 15,
      wrongPenalty: 5,
      rng: () => 0.25,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    expect(controller.pickColor(controller.getState().round.inkColor.id)).toBe(15);
    expect(controller.pickColor(controller.getState().round.inkColor.id)).toBe(15);
    expect(controller.pickColor(controller.getState().round.inkColor.id)).toBe(20); // +5 streak
    expect(controller.getState().score).toBe(50);
    expect(controller.getState().combo).toBe(3);

    // Picking wordColor instead of inkColor must count as wrong
    const wrongId = controller.getState().round.wordColor.id;
    expect(controller.pickColor(wrongId)).toBe(-5);
    expect(controller.getState().score).toBe(45);
    expect(controller.getState().combo).toBe(0);
    expect(controller.getState().shakeActive).toBe(true);

    // Floor at 0
    for (let i = 0; i < 15; i += 1) {
      controller.pickColor(controller.getState().round.wordColor.id);
    }
    expect(controller.getState().score).toBe(0);

    // Clamp at 2000
    for (let i = 0; i < 150; i += 1) {
      controller.pickColor(controller.getState().round.inkColor.id);
    }
    expect(controller.getState().score).toBe(2000);

    // Pause freezes timer
    const pausedMs = controller.getState().remainingMs;
    controller.pause();
    expect(controller.pickColor(controller.getState().round.inkColor.id)).toBe(0);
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
});
