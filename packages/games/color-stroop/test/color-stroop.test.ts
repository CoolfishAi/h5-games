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

  it("enforces wall-clock deadline under delayed callbacks, excludes paused time, rejects post-deadline picks, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    let wallMs = 50_000;
    const events: GameEvent[] = [];
    const controller = new ColorStroopController({
      durationSec: 10,
      correctPoints: 15,
      wrongPenalty: 5,
      rng: () => 0.25,
      now: () => wallMs,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    // Throttled callback: 3000ms wall time elapses before a single 100ms timer fires
    wallMs += 3000;
    vi.advanceTimersByTime(100);
    expect(controller.getState().remainingMs).toBe(7000);

    // Pause excludes paused wall time and rejects input
    controller.pause();
    wallMs += 20_000;
    vi.advanceTimersByTime(1000);
    expect(controller.pickColor(controller.getState().round.inkColor.id)).toBe(0);
    expect(controller.getState().remainingMs).toBe(7000);

    // Resume resumes from remaining 7000ms
    controller.resume();
    wallMs += 2000;
    expect(controller.pickColor(controller.getState().round.inkColor.id)).toBe(15);
    vi.advanceTimersByTime(100);
    expect(controller.getState().remainingMs).toBe(5000);
    expect(controller.getState().score).toBe(15);

    // Wall clock passes deadline before interval ticks: input expires round with 0 extra points
    const scoreBeforeDeadline = controller.getState().score;
    wallMs += 6000;
    expect(controller.pickColor(controller.getState().round.inkColor.id)).toBe(0);
    expect(controller.getState().status).toBe("finished");
    expect(controller.getState().score).toBe(scoreBeforeDeadline);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    controller.destroy();

    // Destroy while paused prevents timer resurrection on resume()
    const events2: GameEvent[] = [];
    const ctrl2 = new ColorStroopController({
      durationSec: 10,
      rng: () => 0.25,
      now: () => wallMs,
      onEmit: (ev) => events2.push(ev),
    });
    ctrl2.start();
    wallMs += 1000;
    vi.advanceTimersByTime(100);
    ctrl2.pause();
    ctrl2.destroy();
    const countAfterDestroy = events2.length;
    ctrl2.resume();
    wallMs += 20_000;
    vi.advanceTimersByTime(2000);
    expect(ctrl2.pickColor(ctrl2.getState().round.inkColor.id)).toBe(0);
    expect(events2.length).toBe(countAfterDestroy);
  });
});
