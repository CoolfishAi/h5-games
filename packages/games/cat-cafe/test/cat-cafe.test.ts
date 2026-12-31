import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  CatCafeController,
  DEFAULT_CAT_CAFE_SKIN,
  catCafeManifest,
  engineParamsSchema,
  resolveCatCafeSkin,
} from "../src/index.js";

describe("cat-cafe DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(catCafeManifest.engineId).toBe("cat-cafe");
    expect(catCafeManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ unknown: 1 }).success).toBe(false);

    const resolved = resolveCatCafeSkin({
      themePrimary: "#DB2777",
      catImage: "/assets/custom-cat.png",
    });
    expect(resolved.themePrimary).toBe("#DB2777");
    expect(resolved.accentColor).toBe(DEFAULT_CAT_CAFE_SKIN.accentColor);
    expect(resolved.catImage).toBe("/assets/custom-cat.png");
  });

  it("serves the most urgent cat wanting a treat (+15+combo) and resets combo on wrong treat", () => {
    const events: GameEvent[] = [];
    const ctrl = new CatCafeController(35, (e) => events.push(e), undefined, () => 0.1);
    ctrl.start();

    // Configure deterministic orders: two cats want fish with different patience, none want matcha
    ctrl.seats[0]!.treat = "fish";
    ctrl.seats[0]!.patienceMs = 5000;
    ctrl.seats[1]!.treat = "fish";
    ctrl.seats[1]!.patienceMs = 1800; // most urgent
    ctrl.seats[2]!.treat = "milk";
    ctrl.seats[3]!.treat = "cake";

    expect(ctrl.serveTreat("fish")).toBe(true);
    expect(ctrl.seats[1]!.mood).toBe("happy");
    expect(ctrl.seats[0]!.mood).toBe("waiting");
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(15);

    // Serve second fish -> combo 2 -> +18
    expect(ctrl.serveTreat("fish")).toBe(true);
    expect(ctrl.combo).toBe(2);
    expect(ctrl.score).toBe(33);

    // Wrong treat (no cat wants matcha) resets combo
    expect(ctrl.serveTreat("matcha")).toBe(false);
    expect(ctrl.combo).toBe(0);
    ctrl.stop();
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const events: GameEvent[] = [];
    const ctrl = new CatCafeController(1, (e) => events.push(e), undefined, () => 0);
    ctrl.start();
    ctrl.score = 1992;
    ctrl.seats[0]!.treat = "fish";
    ctrl.serveTreat("fish");
    expect(ctrl.score).toBe(2000);

    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish" && e.score === 2000)).toBe(true);
    ctrl.stop();
  });

  it("enforces wall-clock deadline under throttled callbacks, avoids zero-delta double counting, excludes paused time, rejects post-deadline input, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 20_000;
      const events: GameEvent[] = [];
      const ctrl = new CatCafeController(10, (e) => events.push(e), undefined, () => 0, () => wallMs);
      ctrl.start();

      // Delayed wall-clock tracking via input sync + zero-delta interval non-double-count
      wallMs += 500;
      ctrl.seats[0]!.treat = "fish";
      expect(ctrl.serveTreat("fish")).toBe(true);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(500);

      // Pause excludes wall-clock time and rejects gameplay input
      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      wallMs += 25_000;
      vi.advanceTimersByTime(500);
      ctrl.seats[1]!.treat = "milk";
      expect(ctrl.serveTreat("milk")).toBe(false);

      ctrl.resume();
      wallMs += 2500;
      vi.advanceTimersByTime(100);
      expect(ctrl.phase).toBe("playing");
      expect(ctrl.elapsedMs).toBe(3000);
      ctrl.destroy();

      // Post-deadline input before interval fires rejects with 0 extra points
      const ctrlLate = new CatCafeController(10, () => {}, undefined, () => 0, () => wallMs);
      ctrlLate.start();
      ctrlLate.seats[0]!.treat = "fish";
      wallMs += 10_001;
      expect(ctrlLate.serveTreat("fish")).toBe(false);
      expect(ctrlLate.phase).toBe("ended");
      expect(ctrlLate.score).toBe(0);
      ctrlLate.destroy();

      // Destroy while paused prevents resume() timer resurrection
      const pausedEvents: GameEvent[] = [];
      const ctrlPaused = new CatCafeController(10, (e) => pausedEvents.push(e), undefined, () => 0, () => wallMs);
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
