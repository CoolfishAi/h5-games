import { describe, expect, it } from "vitest";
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
});
