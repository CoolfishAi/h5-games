import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  archeryTargetEngineParamsSchema,
  archeryTargetManifest,
  resolveArcheryTargetSkin,
} from "../src/manifest.js";
import { createArcheryTargetSimulation } from "../src/simulation.js";
import {
  resolveArcheryBackdropMode,
  shouldAcceptArcheryInput,
  shouldAssignArcheryRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-archery-target", () => {
  it("validates strict params, canonical skin slots, and backdrop transparency", () => {
    expect(
      archeryTargetEngineParamsSchema.safeParse({
        bullseyePoints: 30,
        innerPoints: 20,
        outerPoints: 10,
        targetSpeed: 180,
      }).success,
    ).toBe(true);
    expect(
      archeryTargetEngineParamsSchema.safeParse({ targetSpeed: 999 }).success,
    ).toBe(false);
    expect(
      archeryTargetEngineParamsSchema.safeParse({ extra: true }).success,
    ).toBe(false);

    const keys = archeryTargetManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "arrowImage",
        "targetRingColor",
      ]),
    );
    expect(
      resolveArcheryBackdropMode(resolveArcheryTargetSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveArcheryBackdropMode(
        resolveArcheryTargetSkin({
          bgImage: "/assets/nano-banana/archery-target-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignArcheryRelativePosition("static")).toBe(true);
    expect(shouldAssignArcheryRelativePosition("absolute")).toBe(false);
  });

  it("scores bullseye, inner, outer, streak bonus, handles misses safely, and guards pause/editable", () => {
    const sim = createArcheryTargetSimulation({
      durationSec: 25,
      bullseyePoints: 30,
      innerPoints: 20,
      outerPoints: 10,
      targetSpeed: 180,
    });
    expect(sim.fireArrow()).toBe(false);
    sim.start();

    // Target starts centered at x=375, moving slowly; position it so arrow hits dead center bullseye
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    expect(sim.fireArrow()).toBe(true);
    expect(sim.fireArrow()).toBe(false); // arrow in flight guard
    const ev1 = sim.step(200);
    expect(ev1.some((e) => e.kind === "hit" && e.ring === "bullseye")).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(1);

    // Wait reload and hit consecutive bullseye (+30 + 5 streak = +35 -> 65)
    sim.step(300);
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    expect(sim.fireArrow()).toBe(true);
    const ev2 = sim.step(200);
    expect(ev2.some((e) => e.kind === "hit" && e.ring === "bullseye")).toBe(true);
    expect(sim.getSnapshot().score).toBe(65);
    expect(sim.getSnapshot().combo).toBe(2);

    // Miss far left resets combo without ending game
    sim.step(300);
    sim.setTargetPositionForTest(160);
    expect(sim.fireArrow()).toBe(true);
    const missEvs = sim.step(200);
    expect(missEvs.some((e) => e.kind === "miss")).toBe(true);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Pause & editable guards
    sim.pause();
    expect(shouldAcceptArcheryInput("running", true)).toBe(false);
    expect(
      shouldAcceptArcheryInput("running", false, { isContentEditable: true }),
    ).toBe(false);
    expect(
      shouldAcceptArcheryInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptArcheryInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(sim.fireArrow()).toBe(false);
  });

  it("clamps score <= 2000, finishes cleanly at countdown end, and avoids ctx.roundRect", () => {
    const sim = createArcheryTargetSimulation({
      durationSec: 25,
      bullseyePoints: 50,
      targetSpeed: 100,
    });
    sim.start();
    for (let i = 0; i < 60; i += 1) {
      if (sim.getSnapshot().status === "finished") break;
      sim.setTargetPositionForTest(375 - 100 * 0.16);
      sim.fireArrow();
      sim.step(200);
      sim.step(260);
    }
    expect(sim.getSnapshot().score).toBeLessThanOrEqual(2000);

    let finishEv: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 300; i += 1) {
      if (sim.getSnapshot().status === "finished") {
        break;
      }
      const evs = sim.step(100);
      for (const ev of evs) {
        if (ev.kind === "finish") finishEv = ev;
      }
    }
    if (finishEv) {
      expect(finishEv.score).toBeLessThanOrEqual(2000);
      expect(finishEv.durationMs).toBeGreaterThanOrEqual(24_900);
    }
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
