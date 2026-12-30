import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  resolveTowerStackSkin,
  towerStackEngineParamsSchema,
  towerStackManifest,
} from "../src/manifest.js";
import { createTowerStackSimulation } from "../src/simulation.js";
import {
  resolveTowerStackBackdropMode,
  shouldAcceptTowerStackInput,
  shouldAssignTowerStackRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-tower-stack", () => {
  it("validates strict engineParams, canonical skin slots, and backdrop mode", () => {
    expect(
      towerStackEngineParamsSchema.safeParse({
        stackPoints: 15,
        perfectPoints: 30,
        swingSpeed: 210,
      }).success,
    ).toBe(true);
    expect(
      towerStackEngineParamsSchema.safeParse({ swingSpeed: 500 }).success,
    ).toBe(false);
    expect(
      towerStackEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = towerStackManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "blockImage",
        "craneAccent",
        "perfectGlow",
      ]),
    );
    expect(
      resolveTowerStackBackdropMode(resolveTowerStackSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveTowerStackBackdropMode(
        resolveTowerStackSkin({ bgImage: "https://example.com/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignTowerStackRelativePosition("static")).toBe(true);
    expect(
      shouldAcceptTowerStackInput("running", false, { isContentEditable: true }),
    ).toBe(false);
  });

  it("rewards perfect drops (+streak bonus), partial overlaps, miss penalties, and clamps <= 2000", () => {
    const sim = createTowerStackSimulation({
      durationSec: 30,
      stackPoints: 15,
      perfectPoints: 30,
      swingSpeed: 210,
    });
    sim.start();

    // Perfect drop #1 (aligned at center 375)
    sim.setCraneXForTest(375);
    expect(sim.drop()).toBe(true);
    for (let i = 0; i < 30; i += 1) sim.step(30);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(1);
    expect(sim.getSnapshot().floor).toBe(1);

    // Perfect drop #2 (+5 streak bonus = +35)
    sim.setCraneXForTest(378);
    expect(sim.drop()).toBe(true);
    for (let i = 0; i < 30; i += 1) sim.step(30);
    expect(sim.getSnapshot().score).toBe(65);
    expect(sim.getSnapshot().combo).toBe(2);

    // Partial overlap (+15, resets combo)
    sim.setCraneXForTest(375 + 90);
    expect(sim.drop()).toBe(true);
    for (let i = 0; i < 30; i += 1) sim.step(30);
    expect(sim.getSnapshot().score).toBe(80);
    expect(sim.getSnapshot().combo).toBe(0);

    // Complete miss (-5)
    sim.setCraneXForTest(120);
    expect(sim.drop()).toBe(true);
    for (let i = 0; i < 40; i += 1) sim.step(30);
    expect(sim.getSnapshot().score).toBe(75);
    expect(sim.getSnapshot().hasSwingingBlock).toBe(true);

    // Clamp at 2000 using a longer round so the timer doesn't expire first
    const clampSim = createTowerStackSimulation({
      durationSec: 120,
      stackPoints: 15,
      perfectPoints: 30,
      swingSpeed: 210,
    });
    clampSim.start();
    for (let round = 0; round < 70; round += 1) {
      const top = clampSim.getSnapshot().blocks.at(-1)!;
      clampSim.setCraneXForTest(top.x);
      clampSim.drop();
      for (let i = 0; i < 30; i += 1) clampSim.step(30);
    }
    expect(clampSim.getSnapshot().score).toBe(2000);
  });

  it("finishes at durationSec >= 1500ms and avoids ctx.roundRect", () => {
    const sim = createTowerStackSimulation({ durationSec: 30 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 700; i += 1) {
      const evs = sim.step(50);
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
