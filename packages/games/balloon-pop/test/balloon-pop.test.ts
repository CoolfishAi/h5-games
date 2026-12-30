import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  balloonPopEngineParamsSchema,
  balloonPopManifest,
  resolveBalloonPopSkin,
} from "../src/manifest.js";
import {
  comboMultiplierFor,
  createBalloonPopSimulation,
} from "../src/simulation.js";
import {
  resolveBalloonBackdropMode,
  shouldAcceptBalloonInput,
  shouldAssignBalloonRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-balloon-pop", () => {
  it("validates strict engine params, canonical skin slots, and transparent backdrop mode", () => {
    expect(
      balloonPopEngineParamsSchema.safeParse({
        normalPoints: 10,
        starPoints: 25,
        hazardPenalty: 15,
        spawnIntervalMs: 580,
      }).success,
    ).toBe(true);
    expect(
      balloonPopEngineParamsSchema.safeParse({ spawnIntervalMs: 100 }).success,
    ).toBe(false);
    expect(
      balloonPopEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = balloonPopManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "balloonImage",
        "starBalloonImage",
        "hazardBalloonImage",
      ]),
    );
    expect(resolveBalloonBackdropMode(resolveBalloonPopSkin({ bgImage: "" }))).toBe("gradient");
    expect(
      resolveBalloonBackdropMode(
        resolveBalloonPopSkin({ bgImage: "/assets/nano-banana/balloon-pop-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignBalloonRelativePosition("static")).toBe(true);
    expect(shouldAcceptBalloonInput("running", true)).toBe(false);
    expect(shouldAcceptBalloonInput("running", false, { tagName: "SELECT" })).toBe(false);
  });

  it("pops normal/star balloons with combo multiplier, penalizes hazards without early end, and clamps score <= 2000", () => {
    expect(comboMultiplierFor(1)).toBe(1);
    expect(comboMultiplierFor(3)).toBe(1.2);
    expect(comboMultiplierFor(6)).toBe(1.5);

    const sim = createBalloonPopSimulation({
      durationSec: 25,
      normalPoints: 10,
      starPoints: 25,
      hazardPenalty: 15,
      spawnIntervalMs: 580,
    });
    sim.start();

    sim.spawnBalloonForTest({ kind: "normal", x: 200, y: 500 });
    sim.spawnBalloonForTest({ kind: "star", x: 400, y: 500 });
    sim.spawnBalloonForTest({ kind: "hazard", x: 600, y: 500 });

    const pop1 = sim.tap(200, 500);
    expect(pop1.some((e) => e.kind === "popped" && e.balloonKind === "normal")).toBe(true);
    expect(sim.getSnapshot().score).toBe(10);

    const pop2 = sim.popNearestSafe();
    expect(pop2.some((e) => e.kind === "popped" && e.balloonKind === "star")).toBe(true);
    expect(sim.getSnapshot().score).toBe(35);
    expect(sim.getSnapshot().combo).toBe(2);

    // Hazard deducts penalty (floored at 0), resets combo, stays running
    const haz = sim.tap(600, 500);
    expect(haz.some((e) => e.kind === "hazard_hit")).toBe(true);
    expect(sim.getSnapshot().score).toBe(20);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Ceiling clamp <= 2000
    for (let i = 0; i < 120; i += 1) {
      sim.spawnBalloonForTest({ kind: "star", x: 375, y: 500 });
      sim.popNearestSafe();
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly at timer expiry with durationMs >= 1500 and avoids ctx.roundRect", () => {
    const sim = createBalloonPopSimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { durationMs: number } | null = null;
    for (let i = 0; i < 260; i += 1) {
      for (const ev of sim.step(100)) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(24_900);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
