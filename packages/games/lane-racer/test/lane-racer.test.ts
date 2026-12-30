import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  laneRacerEngineParamsSchema,
  laneRacerManifest,
  resolveLaneRacerSkin,
} from "../src/manifest.js";
import { createLaneRacerSimulation } from "../src/simulation.js";
import {
  resolveLaneRacerBackdropMode,
  shouldAcceptLaneRacerInput,
  shouldAssignLaneRacerRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-lane-racer", () => {
  it("validates strict engineParams, canonical skin slots, and backdrop mode", () => {
    expect(
      laneRacerEngineParamsSchema.safeParse({
        coinPoints: 15,
        nitroPoints: 30,
        crashPenalty: 15,
        roadSpeed: 420,
      }).success,
    ).toBe(true);
    expect(
      laneRacerEngineParamsSchema.safeParse({ roadSpeed: 999 }).success,
    ).toBe(false);
    expect(
      laneRacerEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = laneRacerManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "carImage",
        "coinImage",
        "coneImage",
      ]),
    );
    expect(
      resolveLaneRacerBackdropMode(resolveLaneRacerSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveLaneRacerBackdropMode(
        resolveLaneRacerSkin({ bgImage: "https://example.com/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignLaneRacerRelativePosition("static")).toBe(true);
    expect(
      shouldAcceptLaneRacerInput("running", false, { tagName: "SELECT" }),
    ).toBe(false);
  });

  it("collects coins/nitro, handles cone crash with 800ms invincibility, and clamps score <= 2000", () => {
    const sim = createLaneRacerSimulation({
      durationSec: 25,
      coinPoints: 15,
      nitroPoints: 30,
      crashPenalty: 15,
      roadSpeed: 420,
    });
    sim.start();

    sim.spawnEntityForTest("coin", 1, 795);
    let evs = sim.step(40);
    expect(evs.some((e) => e.kind === "collected" && e.item === "coin")).toBe(
      true,
    );
    expect(sim.getSnapshot().score).toBe(15);

    sim.spawnEntityForTest("nitro", 1, 795);
    evs = sim.step(40);
    expect(evs.some((e) => e.kind === "collected" && e.item === "nitro")).toBe(
      true,
    );
    expect(sim.getSnapshot().score).toBe(45);
    expect(sim.getSnapshot().combo).toBe(2);

    // Crash cone -> -15, combo reset, 800ms invincibility
    sim.spawnEntityForTest("cone", 1, 795);
    evs = sim.step(40);
    expect(evs.some((e) => e.kind === "crashed")).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().invincibleSec).toBeGreaterThan(0.7);

    // Second cone during invincibility does NOT deduct again
    sim.spawnEntityForTest("cone", 1, 795);
    evs = sim.step(40);
    expect(evs.some((e) => e.kind === "crashed")).toBe(false);
    expect(sim.getSnapshot().score).toBe(30);

    // Lane switching bounds
    sim.shiftLane(-1);
    sim.shiftLane(-1);
    expect(sim.getSnapshot().lane).toBe(0);
    sim.shiftLane(1);
    sim.shiftLane(1);
    sim.shiftLane(1);
    expect(sim.getSnapshot().lane).toBe(2);

    // Clamp at 2000
    sim.setLane(1);
    for (let i = 0; i < 80; i += 1) {
      sim.spawnEntityForTest("nitro", 1, 795);
      sim.step(30);
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes at durationSec >= 1500ms and avoids ctx.roundRect", () => {
    const sim = createLaneRacerSimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 600; i += 1) {
      const evs = sim.step(50);
      for (const ev of evs) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(24_900);
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
