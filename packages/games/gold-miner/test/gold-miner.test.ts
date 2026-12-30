import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  goldMinerEngineParamsSchema,
  goldMinerManifest,
  resolveGoldMinerSkin,
} from "../src/manifest.js";
import { createGoldMinerSimulation } from "../src/simulation.js";
import {
  resolveGoldMinerBackdropMode,
  shouldAcceptGoldMinerInput,
  shouldAssignGoldMinerRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-gold-miner", () => {
  it("validates strict engine params, canonical skin slots, and backdrop mode", () => {
    expect(
      goldMinerEngineParamsSchema.safeParse({
        goldPoints: 20,
        diamondPoints: 45,
        hazardPenalty: 15,
        swingSpeed: 1.8,
      }).success,
    ).toBe(true);
    expect(
      goldMinerEngineParamsSchema.safeParse({ goldPoints: 99 }).success,
    ).toBe(false);
    expect(
      goldMinerEngineParamsSchema.safeParse({ swingSpeed: 5 }).success,
    ).toBe(false);
    expect(
      goldMinerEngineParamsSchema.safeParse({ extra: true }).success,
    ).toBe(false);

    const keys = goldMinerManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "hookImage",
        "goldImage",
        "diamondImage",
        "hazardImage",
      ]),
    );
    expect(
      resolveGoldMinerBackdropMode(resolveGoldMinerSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveGoldMinerBackdropMode(
        resolveGoldMinerSkin({
          bgImage: "/assets/nano-banana/gold-miner-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignGoldMinerRelativePosition("static")).toBe(true);
    expect(shouldAcceptGoldMinerInput("running", true)).toBe(false);
    expect(
      shouldAcceptGoldMinerInput("running", false, { tagName: "SELECT" }),
    ).toBe(false);
  });

  it("collects gold and diamonds, penalizes TNT without early finish, and clamps score <= 2000", () => {
    const sim = createGoldMinerSimulation({
      durationSec: 30,
      goldPoints: 20,
      diamondPoints: 45,
      hazardPenalty: 15,
      swingSpeed: 1.8,
    });

    expect(sim.launchHook()).toEqual([]);
    sim.start();
    sim.clearItems();

    // Put a gold nugget straight below the pivot
    sim.spawnItem({ kind: "gold", x: 375, y: 420, radius: 36, weight: 1.2 });
    sim.setHookAngle(0);
    expect(sim.launchHook()).toHaveLength(1);
    for (let i = 0; i < 60; i += 1) sim.step(50);
    expect(sim.getSnapshot().score).toBe(20);
    expect(sim.getSnapshot().combo).toBe(1);

    // Put a TNT hazard straight below the pivot
    sim.clearItems();
    sim.spawnItem({ kind: "hazard", x: 375, y: 420, radius: 32, weight: 1.0 });
    sim.setHookAngle(0);
    sim.launchHook();
    let hitHazard = false;
    for (let i = 0; i < 60; i += 1) {
      if (sim.step(50).some((e) => e.kind === "hazard_hit")) hitHazard = true;
    }
    expect(hitHazard).toBe(true);
    expect(sim.getSnapshot().score).toBe(5);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Verify TNT penalty floors at 0
    sim.clearItems();
    sim.spawnItem({ kind: "hazard", x: 375, y: 400, radius: 32, weight: 1.0 });
    sim.setHookAngle(0);
    sim.launchHook();
    for (let i = 0; i < 60; i += 1) sim.step(50);
    expect(sim.getSnapshot().score).toBe(0);

    // Pause blocks launch
    sim.pause();
    expect(sim.launchHook()).toEqual([]);
    sim.resume();

    // Verify score ceiling <= 2000
    for (let k = 0; k < 60; k += 1) {
      sim.clearItems();
      sim.spawnItem({
        kind: "diamond",
        x: 375,
        y: 320,
        radius: 30,
        weight: 0.5,
      });
      sim.setHookAngle(0);
      sim.launchHook();
      for (let i = 0; i < 40; i += 1) {
        if (sim.getSnapshot().hookState === "swinging") break;
        sim.step(20);
      }
    }
    expect(sim.getSnapshot().score).toBeLessThanOrEqual(2000);
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly at duration expiry with durationMs >= 1500 and avoids ctx.roundRect", () => {
    const sim = createGoldMinerSimulation({ durationSec: 30 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 310; i += 1) {
      const evs = sim.step(100);
      for (const ev of evs) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(29_900);
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
