import { afterEach, describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_MATH_BLITZ_SKIN,
  MathBlitzController,
  buildMathRound,
  mathBlitzEngineParamsSchema,
  mathBlitzManifest,
  resolveMathBlitzSkin,
} from "../src/index.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("math-blitz manifest, round generator, and strict params", () => {
  it("conforms to GameEngineManifestSchema with expected skin slots", () => {
    expect(GameEngineManifestSchema.safeParse(mathBlitzManifest).success).toBe(true);
    expect(mathBlitzManifest.engineId).toBe("math-blitz");
    expect(mathBlitzManifest.mode).toBe("score");
    expect(mathBlitzManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "bgImage",
      "boardBg",
      "chalkAccent",
    ]);

    expect(
      mathBlitzEngineParamsSchema.safeParse({
        correctPoints: 15,
        wrongPenalty: 5,
      }).success,
    ).toBe(true);
    expect(mathBlitzEngineParamsSchema.safeParse({ wrongPenalty: 99 }).success).toBe(false);
    expect(mathBlitzEngineParamsSchema.safeParse({ bonus: 5 }).success).toBe(false);

    const skin = resolveMathBlitzSkin({ chalkAccent: "#FEF08A" });
    expect(skin.chalkAccent).toBe("#FEF08A");
    expect(skin.boardBg).toBe(DEFAULT_MATH_BLITZ_SKIN.boardBg);
  });

  it("produces clean positive answers, 4 unique choices, and unlocks multiplication from round 5+", () => {
    let seed = 31;
    const rng = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };

    for (let r = 1; r <= 4; r += 1) {
      const round = buildMathRound(r, rng);
      expect(["+", "-"]).toContain(round.operator);
      expect(round.answer).toBeGreaterThan(0);
      expect(round.choices.length).toBe(4);
      expect(new Set(round.choices).size).toBe(4);
      expect(round.choices).toContain(round.answer);
      for (const c of round.choices) {
        expect(c).toBeGreaterThan(0);
      }
    }

    let sawMultiply = false;
    for (let i = 0; i < 60; i += 1) {
      const round = buildMathRound(5 + i, rng);
      if (round.operator === "×") {
        sawMultiply = true;
        expect(round.answer).toBe(round.a * round.b);
      }
      expect(round.answer).toBeGreaterThan(0);
      expect(new Set(round.choices).size).toBe(4);
    }
    expect(sawMultiply).toBe(true);
  });
});

describe("MathBlitzController scoring, clamping, pause, and finish lifecycle", () => {
  it("scores with streak bonus, floors penalty at 0, clamps at 2000, pauses cleanly, and finishes", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new MathBlitzController({
      durationSec: 10,
      correctPoints: 15,
      wrongPenalty: 5,
      rng: () => 0.35,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    expect(controller.submitAnswer(controller.getState().round.answer)).toBe(15);
    expect(controller.submitAnswer(controller.getState().round.answer)).toBe(15);
    expect(controller.submitAnswer(controller.getState().round.answer)).toBe(20);
    expect(controller.getState().score).toBe(50);
    expect(controller.getState().combo).toBe(3);

    const wrong = controller
      .getState()
      .round.choices.find((c) => c !== controller.getState().round.answer)!;
    expect(controller.submitAnswer(wrong)).toBe(-5);
    expect(controller.getState().score).toBe(45);
    expect(controller.getState().combo).toBe(0);
    expect(controller.getState().shakeActive).toBe(true);

    // Floor at 0
    for (let i = 0; i < 12; i += 1) {
      const bad = controller
        .getState()
        .round.choices.find((c) => c !== controller.getState().round.answer)!;
      controller.submitAnswer(bad);
    }
    expect(controller.getState().score).toBe(0);

    // Clamp at 2000
    for (let i = 0; i < 150; i += 1) {
      controller.submitAnswer(controller.getState().round.answer);
    }
    expect(controller.getState().score).toBe(2000);

    // Pause freezes timer
    const pausedMs = controller.getState().remainingMs;
    controller.pause();
    expect(controller.submitAnswer(controller.getState().round.answer)).toBe(0);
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

  it("enforces wall-clock deadline under delayed callbacks, excludes paused time, rejects post-deadline answers, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    let wallMs = 50_000;
    const events: GameEvent[] = [];
    const controller = new MathBlitzController({
      durationSec: 10,
      correctPoints: 15,
      wrongPenalty: 5,
      rng: () => 0.35,
      now: () => wallMs,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    wallMs += 3000;
    vi.advanceTimersByTime(100);
    expect(controller.getState().remainingMs).toBe(7000);

    controller.pause();
    wallMs += 20_000;
    vi.advanceTimersByTime(1000);
    expect(controller.submitAnswer(controller.getState().round.answer)).toBe(0);
    expect(controller.getState().remainingMs).toBe(7000);

    controller.resume();
    wallMs += 2000;
    expect(controller.submitAnswer(controller.getState().round.answer)).toBe(15);
    vi.advanceTimersByTime(100);
    expect(controller.getState().remainingMs).toBe(5000);
    expect(controller.getState().score).toBe(15);

    const scoreBeforeDeadline = controller.getState().score;
    wallMs += 6000;
    expect(controller.submitAnswer(controller.getState().round.answer)).toBe(0);
    expect(controller.getState().status).toBe("finished");
    expect(controller.getState().score).toBe(scoreBeforeDeadline);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    controller.destroy();

    const events2: GameEvent[] = [];
    const ctrl2 = new MathBlitzController({
      durationSec: 10,
      rng: () => 0.35,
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
    expect(ctrl2.submitAnswer(ctrl2.getState().round.answer)).toBe(0);
    expect(events2.length).toBe(countAfterDestroy);
  });
});
