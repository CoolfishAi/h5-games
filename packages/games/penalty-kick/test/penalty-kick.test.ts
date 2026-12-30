import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  penaltyKickEngineParamsSchema,
  penaltyKickManifest,
  resolvePenaltyKickSkin,
} from "../src/manifest.js";
import {
  DEFAULT_GOAL_BOUNDS,
  createPenaltyKickSimulation,
  isCornerGoalX,
} from "../src/simulation.js";
import {
  resolvePenaltyBackdropMode,
  shouldAcceptPenaltyInput,
  shouldAssignPenaltyRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-penalty-kick", () => {
  it("validates strict engine params, canonical skin slots, and transparent backdrop mode", () => {
    expect(
      penaltyKickEngineParamsSchema.safeParse({
        cornerPoints: 30,
        goalPoints: 20,
        keeperSpeed: 160,
      }).success,
    ).toBe(true);
    expect(
      penaltyKickEngineParamsSchema.safeParse({ keeperSpeed: 500 }).success,
    ).toBe(false);
    expect(
      penaltyKickEngineParamsSchema.safeParse({ unknown: true }).success,
    ).toBe(false);

    const keys = penaltyKickManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "ballImage",
        "keeperImage",
        "goalAccent",
      ]),
    );
    expect(resolvePenaltyBackdropMode(resolvePenaltyKickSkin({ bgImage: "" }))).toBe("gradient");
    expect(
      resolvePenaltyBackdropMode(
        resolvePenaltyKickSkin({ bgImage: "/assets/nano-banana/penalty-kick-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignPenaltyRelativePosition("static")).toBe(true);
    expect(shouldAcceptPenaltyInput("running", true)).toBe(false);
    expect(shouldAcceptPenaltyInput("running", false, { tagName: "INPUT" })).toBe(false);
  });

  it("scores corner/center goals, awards hat-trick streak bonus, handles keeper saves and 280ms reload, and clamps score <= 2000", () => {
    expect(isCornerGoalX(160, DEFAULT_GOAL_BOUNDS)).toBe(true);
    expect(isCornerGoalX(375, DEFAULT_GOAL_BOUNDS)).toBe(false);

    const sim = createPenaltyKickSimulation({
      durationSec: 25,
      cornerPoints: 30,
      goalPoints: 20,
      keeperSpeed: 160,
      reloadMs: 280,
      flightMs: 300,
    });
    sim.start();

    // Shoot corner left while keeper is on right
    sim.setKeeperPositionForTest(540, -1);
    expect(sim.shootLane("left")).toBe(true);
    expect(sim.shootLane("right")).toBe(false); // blocked while flying
    let events = sim.step(310);
    expect(events.some((e) => e.kind === "goal" && e.corner)).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().ballPhase).toBe("reloading");

    // Finish 280ms reload
    sim.step(290);
    expect(sim.getSnapshot().ballPhase).toBe("ready");

    // Center goal (+20)
    sim.setKeeperPositionForTest(540, -1);
    expect(sim.shootLane("center")).toBe(true);
    sim.step(310);
    expect(sim.getSnapshot().score).toBe(50);
    expect(sim.getSnapshot().combo).toBe(2);
    sim.step(290);

    // Hat-trick corner goal (+30 + 5 = 35)
    sim.setKeeperPositionForTest(540, -1);
    expect(sim.shootLane("left")).toBe(true);
    events = sim.step(310);
    expect(events.some((e) => e.kind === "goal" && e.hatTrickBonus)).toBe(true);
    expect(sim.getSnapshot().score).toBe(85);
    sim.step(290);

    // Keeper save resets combo without premature end
    sim.setKeeperPositionForTest(375, 1);
    expect(sim.shootLane("center")).toBe(true);
    events = sim.step(310);
    expect(events.some((e) => e.kind === "saved")).toBe(true);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");
  });

  it("finishes cleanly at timer expiration, clamps score <= 2000, and avoids ctx.roundRect", () => {
    const sim = createPenaltyKickSimulation({ durationSec: 25, cornerPoints: 45, reloadMs: 100, flightMs: 100 });
    sim.start();
    for (let i = 0; i < 80; i += 1) {
      sim.setKeeperPositionForTest(540, -1);
      sim.shootLane("left");
      sim.step(120);
      sim.step(120);
    }
    expect(sim.getSnapshot().score).toBeLessThanOrEqual(2000);
    let finished: { durationMs: number } | null = null;
    for (let i = 0; i < 100; i += 1) {
      for (const ev of sim.step(100)) {
        if (ev.kind === "finish") finished = ev;
      }
    }
    expect(finished).not.toBeNull();
    expect(finished!.durationMs).toBeGreaterThanOrEqual(24_900);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
