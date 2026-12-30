import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  knifeHitEngineParamsSchema,
  knifeHitManifest,
  resolveKnifeHitSkin,
} from "../src/manifest.js";
import {
  createKnifeHitSimulation,
  normalizeAngle,
  shortestAngleDiff,
} from "../src/simulation.js";
import {
  resolveKnifeBackdropMode,
  shouldAcceptKnifeInput,
  shouldAssignKnifeRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-knife-hit", () => {
  it("validates strict engine params, canonical skin slots, and transparent backdrop mode", () => {
    expect(
      knifeHitEngineParamsSchema.safeParse({
        stickPoints: 15,
        applePoints: 30,
        clearBonus: 35,
        spinSpeed: 2.0,
      }).success,
    ).toBe(true);
    expect(
      knifeHitEngineParamsSchema.safeParse({ spinSpeed: 6 }).success,
    ).toBe(false);
    expect(
      knifeHitEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = knifeHitManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "knifeImage",
        "appleImage",
        "wheelAccent",
      ]),
    );
    expect(resolveKnifeBackdropMode(resolveKnifeHitSkin({ bgImage: "" }))).toBe("gradient");
    expect(
      resolveKnifeBackdropMode(
        resolveKnifeHitSkin({ bgImage: "/assets/nano-banana/knife-hit-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignKnifeRelativePosition("static")).toBe(true);
    expect(shouldAcceptKnifeInput("running", true)).toBe(false);
    expect(shouldAcceptKnifeInput("running", false, { isContentEditable: true })).toBe(false);
  });

  it("sticks cleanly, slices apples, bounces with -10 penalty without early end, and clears stage after 6 knives", () => {
    expect(shortestAngleDiff(0.05, Math.PI * 2 - 0.05)).toBeCloseTo(0.1, 5);
    expect(normalizeAngle(-0.5)).toBeCloseTo(Math.PI * 2 - 0.5, 5);

    const sim = createKnifeHitSimulation({
      durationSec: 30,
      stickPoints: 15,
      applePoints: 30,
      clearBonus: 35,
      spinSpeed: 1.0,
      collisionPenalty: 10,
    });
    sim.start();

    // Freeze wheel angle expectation at PI/2 impact using minimal dt
    sim.setWheelStateForTest({
      wheelAngle: 0,
      stuckAngles: [0],
      appleAngles: [Math.PI * 0.5],
      stuckInStage: 0,
    });
    expect(sim.throwKnife()).toBe(true);
    // Knife travels (825 - 482) = 343px at 2400px/s => ~143ms
    let evs = sim.step(150);
    expect(evs.some((e) => e.kind === "stick" && e.appleSliced)).toBe(true);
    expect(sim.getSnapshot().score).toBe(45); // 15 + 30

    // Collision bounce with stuck knife resets combo, applies -10, keeps running
    sim.setWheelStateForTest({
      wheelAngle: 0,
      stuckAngles: [Math.PI * 0.5],
    });
    sim.throwKnife();
    evs = sim.step(150);
    expect(evs.some((e) => e.kind === "bounce")).toBe(true);
    expect(sim.getSnapshot().score).toBe(35);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // 6th knife clears stage (+15 + 35 = +50)
    sim.setWheelStateForTest({
      wheelAngle: 0,
      stuckAngles: [0],
      appleAngles: [],
      stuckInStage: 5,
    });
    sim.throwKnife();
    evs = sim.step(150);
    expect(evs.some((e) => e.kind === "stick" && e.stageCleared)).toBe(true);
    expect(sim.getSnapshot().score).toBe(85);
    expect(sim.getSnapshot().stage).toBe(2);
  });

  it("clamps score <= 2000, finishes cleanly at timer expiry, and avoids ctx.roundRect", () => {
    const sim = createKnifeHitSimulation({ durationSec: 30, stickPoints: 30, clearBonus: 60 });
    sim.start();
    for (let i = 0; i < 60; i += 1) {
      sim.setWheelStateForTest({ wheelAngle: 0, stuckAngles: [0], stuckInStage: 5 });
      sim.throwKnife();
      sim.step(160);
    }
    expect(sim.getSnapshot().score).toBe(2000);

    let finishEvent: { durationMs: number } | null = null;
    for (let i = 0; i < 250; i += 1) {
      for (const ev of sim.step(100)) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(29_900);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
