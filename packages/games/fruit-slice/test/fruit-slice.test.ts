import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  fruitSliceEngineParamsSchema,
  fruitSliceManifest,
  resolveFruitSliceSkin,
} from "../src/manifest.js";
import {
  createFruitSliceSimulation,
  segmentIntersectsCircle,
} from "../src/simulation.js";
import {
  resolveFruitSliceBackdropMode,
  shouldAcceptFruitSliceInput,
  shouldAssignFruitSliceRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-fruit-slice", () => {
  it("validates strict engine params, canonical skin slots, and backdrop transparency mode", () => {
    expect(
      fruitSliceEngineParamsSchema.safeParse({
        fruitPoints: 10,
        bonusPoints: 25,
        bombPenalty: 20,
        spawnIntervalMs: 650,
      }).success,
    ).toBe(true);
    expect(
      fruitSliceEngineParamsSchema.safeParse({ fruitPoints: 999 }).success,
    ).toBe(false);
    expect(
      fruitSliceEngineParamsSchema.safeParse({ unknown: 1 }).success,
    ).toBe(false);

    const keys = fruitSliceManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "fruitImage",
        "bonusFruitImage",
        "bombImage",
        "bladeColor",
      ]),
    );
    expect(resolveFruitSliceBackdropMode(resolveFruitSliceSkin({ bgImage: "" }))).toBe(
      "gradient",
    );
    expect(
      resolveFruitSliceBackdropMode(
        resolveFruitSliceSkin({ bgImage: "/assets/nano-banana/fruit-slice-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignFruitSliceRelativePosition("static")).toBe(true);
    expect(shouldAssignFruitSliceRelativePosition("absolute")).toBe(false);
  });

  it("slices fruits with multi-slice combo, penalizes bombs without early finish, and clamps score <= 2000", () => {
    expect(segmentIntersectsCircle(0, 0, 100, 0, 50, 10, 15)).toBe(true);
    expect(segmentIntersectsCircle(0, 0, 100, 0, 50, 40, 15)).toBe(false);

    const sim = createFruitSliceSimulation({
      durationSec: 25,
      fruitPoints: 10,
      bonusPoints: 25,
      bombPenalty: 20,
      spawnIntervalMs: 500,
    });

    expect(sim.sliceSegment(0, 500, 750, 500)).toEqual([]);
    sim.start();

    // Inject two fruits and one bomb deterministically via spawnForTest
    sim.spawnTarget({ kind: "fruit", x: 240, y: 500, vx: 0, vy: 0, radius: 46 });
    sim.spawnTarget({ kind: "bonus", x: 460, y: 500, vx: 0, vy: 0, radius: 48 });
    const multiEvents = sim.sliceSegment(100, 500, 620, 500);
    // 10 + 25 + 5 multi-slice combo = 40
    expect(sim.getSnapshot().score).toBe(40);
    expect(sim.getSnapshot().combo).toBe(2);
    expect(multiEvents.some((e) => e.kind === "sliced")).toBe(true);

    // Bomb hit deducts penalty (floored at 0) and resets combo WITHOUT ending early
    sim.spawnTarget({ kind: "bomb", x: 375, y: 500, vx: 0, vy: 0, radius: 44 });
    const bombEvents = sim.sliceSegment(250, 500, 500, 500);
    expect(bombEvents.some((e) => e.kind === "bomb_hit")).toBe(true);
    expect(sim.getSnapshot().score).toBe(20);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Pause blocks input
    sim.pause();
    expect(shouldAcceptFruitSliceInput("running", true)).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, { tagName: "TEXTAREA" }),
    ).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, {
        tagName: "SPAN",
        closest: (sel: string) => (sel.includes("button") ? {} : null),
      }),
    ).toBe(false);
    sim.spawnTarget({ kind: "bonus", x: 375, y: 500, vx: 0, vy: 0, radius: 48 });
    expect(sim.quickSlash()).toEqual([]);

    // Resume and verify score ceiling <= 2000
    sim.resume();
    for (let i = 0; i < 120; i += 1) {
      sim.spawnTarget({ kind: "bonus", x: 375, y: 500, vx: 0, vy: 0, radius: 48 });
      sim.quickSlash();
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly when timer expires with durationMs >= 1500 and avoids ctx.roundRect", () => {
    const sim = createFruitSliceSimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 260; i += 1) {
      const evs = sim.step(100);
      for (const ev of evs) {
        if (ev.kind === "finish") {
          finishEvent = ev;
        }
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(24_900);
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
