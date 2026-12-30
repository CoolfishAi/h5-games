import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  CoffeeLatteController,
  DEFAULT_COFFEE_LATTE_SKIN,
  coffeeLatteManifest,
  engineParamsSchema,
  resolveCoffeeLatteSkin,
} from "../src/index.js";

describe("coffee-latte DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(coffeeLatteManifest.engineId).toBe("coffee-latte");
    expect(coffeeLatteManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolveCoffeeLatteSkin({
      themePrimary: "#9A3412",
      cupImage: "/assets/custom-cup.png",
    });
    expect(resolved.themePrimary).toBe("#9A3412");
    expect(resolved.accentColor).toBe(DEFAULT_COFFEE_LATTE_SKIN.accentColor);
    expect(resolved.cupImage).toBe("/assets/custom-cup.png");
  });

  it("scores +25 for golden milk froth zone and +30+combo upon lighting all 3 latte pearls", () => {
    const events: GameEvent[] = [];
    const ctrl = new CoffeeLatteController(35, (e) => events.push(e));
    ctrl.start();

    // Release outside golden zone resets combo and stays on froth step
    ctrl.startPour();
    ctrl.gauge = 30;
    expect(ctrl.releasePour()).toBe(false);
    expect(ctrl.step).toBe("froth");
    expect(ctrl.score).toBe(0);

    // Release inside golden zone (65%-85%) scores +25 and enters Step B (art)
    ctrl.startPour();
    ctrl.gauge = 75;
    expect(ctrl.releasePour()).toBe(true);
    expect(ctrl.step).toBe("art");
    expect(ctrl.score).toBe(25);

    // Tap 3 pearls to complete cup (+30 + combo) and advance to next pattern
    const firstPattern = ctrl.currentPattern.id;
    expect(ctrl.tapPearl(0)).toBe(true);
    expect(ctrl.tapPearl(0)).toBe(false); // already lit
    expect(ctrl.tapPearl(1)).toBe(true);
    expect(ctrl.tapPearl(2)).toBe(true);

    expect(ctrl.cupsServed).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.step).toBe("froth");
    expect(ctrl.currentPattern.id).not.toBe(firstPattern);
    expect(ctrl.score).toBe(60); // 25 + 30 + 5
    ctrl.stop();
  });

  it("finishes cleanly after duration expires and clamps score to [0, 2000]", () => {
    const events: GameEvent[] = [];
    const ctrl = new CoffeeLatteController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1990;
    ctrl.startPour();
    ctrl.gauge = 74;
    ctrl.releasePour();
    expect(ctrl.score).toBe(2000);

    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish" && e.score === 2000)).toBe(true);
    ctrl.stop();
  });
});
