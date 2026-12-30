import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  fishingJoyEngineParamsSchema,
  fishingJoyManifest,
  resolveFishingJoySkin,
} from "../src/manifest.js";
import { createFishingJoySimulation } from "../src/simulation.js";
import {
  resolveFishingJoyBackdropMode,
  shouldAcceptFishingJoyInput,
  shouldAssignFishingJoyRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-fishing-joy", () => {
  it("validates strict engine params, canonical skin slots, and backdrop mode", () => {
    expect(
      fishingJoyEngineParamsSchema.safeParse({
        fishPoints: 10,
        koiPoints: 30,
        pufferPenalty: 15,
      }).success,
    ).toBe(true);
    expect(
      fishingJoyEngineParamsSchema.safeParse({ fishPoints: 99 }).success,
    ).toBe(false);
    expect(
      fishingJoyEngineParamsSchema.safeParse({ unknown: 1 }).success,
    ).toBe(false);

    const keys = fishingJoyManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "fishImage",
        "koiImage",
        "pufferImage",
        "netColor",
      ]),
    );
    expect(
      resolveFishingJoyBackdropMode(resolveFishingJoySkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveFishingJoyBackdropMode(
        resolveFishingJoySkin({
          bgImage: "/assets/nano-banana/fishing-joy-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignFishingJoyRelativePosition("static")).toBe(true);
    expect(shouldAcceptFishingJoyInput("running", true)).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, { tagName: "TEXTAREA" }),
    ).toBe(false);
  });

  it("applies multi-catch +5 bonus, penalizes pufferfish without early finish, and clamps score <= 2000", () => {
    const sim = createFishingJoySimulation({
      durationSec: 25,
      fishPoints: 10,
      koiPoints: 30,
      pufferPenalty: 15,
    });

    expect(sim.fireAt(375, 500)).toEqual([]);
    sim.start();
    sim.clearFishes();

    // Two fish in the same net -> 10 + 30 + 5 = 45
    sim.spawnFish({ kind: "clown", x: 360, y: 500, vx: 0 });
    sim.spawnFish({ kind: "koi", x: 400, y: 500, vx: 0 });
    sim.fireAt(380, 500);
    let caughtEv: { count: number; multiBonus: number; points: number } | null =
      null;
    for (let i = 0; i < 10; i += 1) {
      for (const ev of sim.step(30)) {
        if (ev.kind === "fish_caught") caughtEv = ev;
      }
    }
    expect(caughtEv).not.toBeNull();
    expect(caughtEv!.count).toBe(2);
    expect(caughtEv!.multiBonus).toBe(5);
    expect(caughtEv!.points).toBe(45);
    expect(sim.getSnapshot().score).toBe(45);
    expect(sim.getSnapshot().combo).toBe(2);

    // Pufferfish penalty resets combo and never ends early
    sim.clearFishes();
    sim.spawnFish({ kind: "puffer", x: 375, y: 450, vx: 0 });
    sim.fireAt(375, 450);
    let hitPuffer = false;
    for (let i = 0; i < 10; i += 1) {
      if (sim.step(30).some((e) => e.kind === "puffer_hit")) hitPuffer = true;
    }
    expect(hitPuffer).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Pause blocks firing
    sim.pause();
    expect(sim.quickFire()).toEqual([]);
    sim.resume();

    // Ceiling <= 2000
    for (let k = 0; k < 100; k += 1) {
      sim.clearFishes();
      sim.spawnFish({ kind: "koi", x: 375, y: 420, vx: 0 });
      sim.quickFire();
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly when duration expires with durationMs >= 1500 and avoids ctx.roundRect", () => {
    const sim = createFishingJoySimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 260; i += 1) {
      const evs = sim.step(100);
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
