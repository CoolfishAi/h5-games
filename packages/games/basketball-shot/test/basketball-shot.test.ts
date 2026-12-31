import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  basketballShotEngineParamsSchema,
  basketballShotManifest,
  resolveBasketballShotSkin,
} from "../src/manifest.js";
import { createBasketballShotSimulation } from "../src/simulation.js";
import {
  resolveBasketballBackdropMode,
  shouldAcceptBasketballInput,
  shouldAssignBasketballRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-basketball-shot", () => {
  it("validates strict params, canonical skin slots, and backdrop transparency", () => {
    expect(
      basketballShotEngineParamsSchema.safeParse({
        swishPoints: 20,
        bankPoints: 15,
        hoopMoveSpeed: 110,
      }).success,
    ).toBe(true);
    expect(
      basketballShotEngineParamsSchema.safeParse({ swishPoints: 999 }).success,
    ).toBe(false);
    expect(
      basketballShotEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = basketballShotManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "ballImage",
        "hoopAccent",
      ]),
    );
    expect(
      resolveBasketballBackdropMode(resolveBasketballShotSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveBasketballBackdropMode(
        resolveBasketballShotSkin({
          bgImage: "/assets/nano-banana/basketball-shot-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignBasketballRelativePosition("static")).toBe(true);
    expect(shouldAssignBasketballRelativePosition("absolute")).toBe(false);
  });

  it("scores swishes, bank makes, streak bonus, starts hoop sway at 3-streak, and clamps score <= 2000", () => {
    const sim = createBasketballShotSimulation({
      durationSec: 25,
      swishPoints: 20,
      bankPoints: 15,
      hoopMoveSpeed: 120,
    });
    expect(sim.quickShoot()).toBe(false);
    sim.start();

    // 1st centered swish (+20)
    expect(sim.shoot(0, 1)).toBe(true);
    expect(sim.shoot(0, 1)).toBe(false); // in-flight guard
    const ev1 = sim.step(900);
    expect(ev1.some((e) => e.kind === "scored" && e.shotKind === "swish")).toBe(true);
    expect(sim.getSnapshot().score).toBe(20);
    expect(sim.getSnapshot().combo).toBe(1);

    // Wait reload (250ms) and make bank shot (+15)
    sim.step(300);
    expect(sim.shoot(46, 1)).toBe(true);
    const ev2 = sim.step(900);
    expect(ev2.some((e) => e.kind === "scored" && e.shotKind === "bank")).toBe(true);
    expect(sim.getSnapshot().score).toBe(35);
    expect(sim.getSnapshot().combo).toBe(2);

    // 3rd make triggers 3-streak bonus (+20 + 5 = 25) and begins hoop horizontal sway
    sim.step(300);
    const hoopBefore = sim.getSnapshot().hoopX;
    expect(sim.shoot(0, 1)).toBe(true);
    sim.step(900);
    expect(sim.getSnapshot().score).toBe(60);
    expect(sim.getSnapshot().combo).toBe(3);
    sim.step(400);
    expect(sim.getSnapshot().hoopX).not.toBe(hoopBefore);

    // Wild miss resets combo without finishing early
    expect(sim.shoot(260, 1)).toBe(true);
    const missEvs = sim.step(900);
    expect(missEvs.some((e) => e.kind === "missed")).toBe(true);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Pause & editable guards
    sim.pause();
    expect(shouldAcceptBasketballInput("running", true)).toBe(false);
    expect(
      shouldAcceptBasketballInput("running", false, { tagName: "INPUT" }),
    ).toBe(false);
    expect(
      shouldAcceptBasketballInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptBasketballInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(sim.quickShoot()).toBe(false);
  });

  it("enforces score <= 2000 ceiling, emits finish at countdown end, and avoids ctx.roundRect", () => {
    const sim = createBasketballShotSimulation({
      durationSec: 60,
      swishPoints: 40,
      bankPoints: 20,
      hoopMoveSpeed: 0,
    });
    sim.start();
    let finished: { score: number; durationMs: number } | null = null;
    const capture = (evs: ReturnType<typeof sim.step>): void => {
      for (const ev of evs) {
        if (ev.kind === "finish") finished = ev;
      }
    };
    for (let i = 0; i < 60; i += 1) {
      if (sim.getSnapshot().status === "finished") break;
      const targetDx = sim.getSnapshot().hoopX - 375;
      sim.shoot(targetDx, 1);
      capture(sim.step(760));
      capture(sim.step(240));
    }
    expect(sim.getSnapshot().score).toBe(2000);
    for (let i = 0; i < 200 && !finished; i += 1) {
      capture(sim.step(100));
    }
    expect(finished).not.toBeNull();
    expect(finished!.score).toBe(2000);
    expect(finished!.durationMs).toBeGreaterThanOrEqual(59_900);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("reflects hoop wall-bounce accurately in shot prediction when combo >= 3 near wall", () => {
    const sim = createBasketballShotSimulation({
      durationSec: 40,
      swishPoints: 20,
      bankPoints: 15,
      hoopMoveSpeed: 240,
    });
    sim.start();
    // Reach combo === 3 with centered swishes
    for (let i = 0; i < 3; i += 1) {
      sim.shoot(0, 1);
      sim.step(900);
      sim.step(300);
    }
    expect(sim.getSnapshot().combo).toBe(3);

    // After 3rd make reload (300ms), hoopX is already 375 + 72 = 447;
    // stepping 400ms more moves +96px to x=543 (12px from right wall 555, still heading right).
    sim.step(400);
    const snapBefore = sim.getSnapshot();
    expect(snapBefore.hoopX).toBeGreaterThan(530);

    // Over impactSec = 0.72 * 0.72 = 0.5184s, hoop travels 240 * 0.5184 = 124.416px:
    // Hits right wall 555 after 12px, then bounces LEFT by 112.416px -> real rim X ~ 442.58!
    // Aiming at real reflected rim X (442.58 - 375 = +67.58) MUST register as swish!
    expect(sim.shoot(442.58 - 375, 1)).toBe(true);
    const evs = sim.step(900);
    expect(evs.some((e) => e.kind === "scored" && e.shotKind === "swish")).toBe(true);
    sim.destroy();
  });

  it("declares heavy tier and produces real Matter.js rim-bounce spin, bank deflection, and clean destroy", () => {
    expect(basketballShotManifest.tier).toBe("heavy");

    const sim = createBasketballShotSimulation({
      durationSec: 30,
      swishPoints: 20,
      bankPoints: 15,
      hoopMoveSpeed: 0,
    });
    try {
      sim.start();

      // 1. Clean swish passes through hoop with zero rim/backboard collision
      expect(sim.shoot(0, 1)).toBe(true);
      let swishEventSeen = false;
      let swishRimHits = 0;
      for (let i = 0; i < 60; i += 1) {
        const evs = sim.step(15);
        if (evs.some((e) => e.kind === "scored" && e.shotKind === "swish")) {
          swishEventSeen = true;
        }
        swishRimHits = Math.max(swishRimHits, sim.getSnapshot().rimHitCount);
      }
      expect(swishEventSeen).toBe(true);
      expect(swishRimHits).toBe(0);

      // 2. Bank shot physically collides with inner rim post, deflects inward, acquires spin, and scores "bank"
      expect(sim.shoot(46, 1)).toBe(true);
      let bankEventSeen = false;
      let bankRimHits = 0;
      let bankMaxSpin = 0;
      let bankDeflectedInward = false;
      for (let i = 0; i < 60; i += 1) {
        const evs = sim.step(15);
        const snap = sim.getSnapshot();
        if (evs.some((e) => e.kind === "scored" && e.shotKind === "bank")) {
          bankEventSeen = true;
        }
        bankRimHits = Math.max(bankRimHits, snap.rimHitCount);
        bankMaxSpin = Math.max(bankMaxSpin, Math.abs(snap.physicsAngle));
        if (snap.rimHitCount > 0 && snap.ballVx < -80) {
          bankDeflectedInward = true;
        }
      }
      expect(bankEventSeen).toBe(true);
      expect(bankRimHits).toBeGreaterThanOrEqual(1);
      expect(bankMaxSpin).toBeGreaterThan(0.05);
      expect(bankDeflectedInward).toBe(true);

      // 3. Outer rim / backboard miss physically bounces outward with Matter.js spin and velocity
      expect(sim.shoot(86, 1)).toBe(true);
      let rimMissSeen = false;
      let missRimHits = 0;
      let missMaxSpin = 0;
      let missBouncedOutward = false;
      for (let i = 0; i < 60; i += 1) {
        const evs = sim.step(15);
        const snap = sim.getSnapshot();
        if (evs.some((e) => e.kind === "missed")) {
          rimMissSeen = true;
        }
        missRimHits = Math.max(missRimHits, snap.rimHitCount);
        missMaxSpin = Math.max(missMaxSpin, Math.abs(snap.physicsAngle));
        if (snap.rimHitCount > 0 && snap.ballVx > 220) {
          missBouncedOutward = true;
        }
      }
      expect(rimMissSeen).toBe(true);
      expect(missRimHits).toBeGreaterThanOrEqual(1);
      expect(missMaxSpin).toBeGreaterThan(0.05);
      expect(missBouncedOutward).toBe(true);

      // 4. Symmetric left-side bank shot (-46) also ricochets inward and scores "bank"
      expect(sim.shoot(-46, 1)).toBe(true);
      const leftBankEvs = sim.step(900);
      expect(
        leftBankEvs.some((e) => e.kind === "scored" && e.shotKind === "bank"),
      ).toBe(true);

      // 5. Wide backboard bounce (125) physically collides with the backboard wing, spins, and misses
      expect(sim.shoot(125, 1)).toBe(true);
      let boardMissSeen = false;
      let boardHits = 0;
      let boardMaxSpin = 0;
      for (let i = 0; i < 60; i += 1) {
        const evs = sim.step(15);
        const snap = sim.getSnapshot();
        if (evs.some((e) => e.kind === "missed")) {
          boardMissSeen = true;
        }
        boardHits = Math.max(boardHits, snap.rimHitCount);
        boardMaxSpin = Math.max(boardMaxSpin, Math.abs(snap.physicsAngle));
      }
      expect(boardMissSeen).toBe(true);
      expect(boardHits).toBeGreaterThanOrEqual(1);
      expect(boardMaxSpin).toBeGreaterThan(0.05);
    } finally {
      sim.destroy();
      // Destroy is idempotent and prevents further simulation steps/shots
      sim.destroy();
      expect(sim.shoot(0, 1)).toBe(false);
      expect(sim.quickShoot()).toBe(false);
      expect(sim.step(100)).toEqual([]);
    }
  });

  it("reports true px/s Matter.js velocity and keeps post-bank trajectory consistent across variable timesteps", () => {
    const expectedVx = 100 / (0.72 * 0.72);
    for (const dtMs of [5, 16.6, 16.7, 50]) {
      const sim = createBasketballShotSimulation({
        durationSec: 25,
        hoopMoveSpeed: 0,
      });
      sim.start();
      expect(sim.shoot(100, 1)).toBe(true);
      sim.step(dtMs);
      expect(sim.getSnapshot().ballVx).toBeCloseTo(expectedVx, 0);
      sim.destroy();
    }

    // Bank shot at +46 must stay damped near the hoop centerline regardless of timestep partitioning
    const finalXs: number[] = [];
    for (const stepMs of [1, 5, 16.6, 16.667, 50]) {
      const sim = createBasketballShotSimulation({
        durationSec: 25,
        hoopMoveSpeed: 0,
      });
      sim.start();
      expect(sim.shoot(46, 1)).toBe(true);
      let scoredBank = false;
      let elapsed = 0;
      while (elapsed < 700) {
        const dt = Math.min(stepMs, 700 - elapsed);
        const evs = sim.step(dt);
        if (evs.some((e) => e.kind === "scored" && e.shotKind === "bank")) {
          scoredBank = true;
        }
        elapsed += dt;
      }
      const snap = sim.getSnapshot();
      expect(scoredBank).toBe(true);
      expect(Math.abs(snap.ballX - snap.hoopX)).toBeLessThan(65);
      finalXs.push(snap.ballX);
      sim.destroy();
    }
    expect(Math.max(...finalXs) - Math.min(...finalXs)).toBeLessThan(1);
  });
});
