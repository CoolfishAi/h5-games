import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  brickBreakerEngineParamsSchema,
  brickBreakerManifest,
  resolveBrickBreakerSkin,
} from "../src/manifest.js";
import { createBrickBreakerSimulation } from "../src/simulation.js";
import {
  resolveBrickBreakerBackdropMode,
  shouldAcceptBrickBreakerInput,
  shouldAssignBrickBreakerRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-brick-breaker", () => {
  it("validates strict engineParams, canonical skin slots, and backdrop mode", () => {
    expect(
      brickBreakerEngineParamsSchema.safeParse({
        brickPoints: 10,
        goldBrickPoints: 25,
        ballSpeed: 420,
      }).success,
    ).toBe(true);
    expect(
      brickBreakerEngineParamsSchema.safeParse({ brickPoints: 100 }).success,
    ).toBe(false);
    expect(
      brickBreakerEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = brickBreakerManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "orbImage",
        "paddleColor",
        "brickAccent",
      ]),
    );
    expect(
      resolveBrickBreakerBackdropMode(resolveBrickBreakerSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveBrickBreakerBackdropMode(
        resolveBrickBreakerSkin({ bgImage: "https://example.com/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignBrickBreakerRelativePosition("static")).toBe(true);
    expect(shouldAssignBrickBreakerRelativePosition("relative")).toBe(false);
    expect(
      shouldAcceptBrickBreakerInput("running", false, { tagName: "INPUT" }),
    ).toBe(false);
  });

  it("scores normal & gold bricks, clears wave for +40 bonus, penalizes miss and relaunches after 350ms", () => {
    const sim = createBrickBreakerSimulation({
      durationSec: 30,
      brickPoints: 10,
      goldBrickPoints: 25,
      ballSpeed: 420,
    });
    sim.start();

    // Place a single gold brick directly above the ball
    sim.setBricksForTest([
      { kind: "gold", x: 300, y: 260, width: 150, height: 40 },
      { kind: "normal", x: 100, y: 180, width: 100, height: 40 },
    ]);
    sim.setBallForTest(375, 330, 0, -400);
    let evs = sim.step(50);
    expect(evs.some((e) => e.kind === "brick_hit" && e.brickKind === "gold")).toBe(
      true,
    );
    expect(sim.getSnapshot().score).toBe(25);
    expect(sim.getSnapshot().combo).toBe(1);

    // Clear the final brick -> +10 + 40 clear bonus = +50
    sim.setBallForTest(150, 240, 0, -400);
    evs = sim.step(50);
    expect(evs.some((e) => e.kind === "wave_cleared" && e.bonus === 40)).toBe(true);
    expect(sim.getSnapshot().score).toBe(75);
    expect(sim.getSnapshot().wave).toBe(2);

    // Miss the ball -> -10, combo reset, relaunch after 350ms
    sim.setBallForTest(375, 1020, 0, 500);
    evs = sim.step(40);
    expect(evs.some((e) => e.kind === "ball_missed")).toBe(true);
    expect(sim.getSnapshot().score).toBe(65);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().ball.active).toBe(false);
    expect(sim.getSnapshot().status).toBe("running");

    for (let i = 0; i < 8; i += 1) sim.step(50);
    expect(sim.getSnapshot().ball.active).toBe(true);

    // Score clamped at 2000
    for (let i = 0; i < 90; i += 1) {
      sim.setBricksForTest([
        { kind: "gold", x: 300, y: 260, width: 150, height: 40 },
      ]);
      sim.setBallForTest(375, 320, 0, -400);
      sim.step(50);
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly at durationSec >= 1500ms and never calls ctx.roundRect", () => {
    const sim = createBrickBreakerSimulation({ durationSec: 30 });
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
