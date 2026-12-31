import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  parseActivityId,
  parsePrizeId,
  type GameEvent,
  type GameRuntimeContext,
} from "@h5-games/contract";
import {
  brickBreakerEngineParamsSchema,
  brickBreakerManifest,
  resolveBrickBreakerSkin,
} from "../src/manifest.js";
import { createBrickBreakerSimulation } from "../src/simulation.js";
import {
  brickBreakerModule,
  resolveBrickBreakerBackdropMode,
  shouldAcceptBrickBreakerInput,
  shouldAssignBrickBreakerRelativePosition,
} from "../src/index.js";

function createFakeMountHarness(
  skin: Record<string, string> = {},
): {
  readonly context: GameRuntimeContext;
  readonly events: GameEvent[];
  readonly shadowColors: string[];
  readonly renderCount: () => number;
} {
  const events: GameEvent[] = [];
  const shadowColors: string[] = [];
  let clearCount = 0;

  const fakeGrad = { addColorStop: (): void => {} };
  let currentShadow = "";
  const ctx = {
    clearRect: (): void => {
      clearCount += 1;
    },
    fillRect: (): void => {},
    createLinearGradient: () => fakeGrad,
    createRadialGradient: () => fakeGrad,
    setTransform: (): void => {},
    save: (): void => {},
    restore: (): void => {},
    translate: (): void => {},
    rotate: (): void => {},
    beginPath: (): void => {},
    closePath: (): void => {},
    moveTo: (): void => {},
    lineTo: (): void => {},
    arc: (): void => {},
    arcTo: (): void => {},
    fill: (): void => {
      if (currentShadow) shadowColors.push(currentShadow);
    },
    stroke: (): void => {},
    fillText: (): void => {},
    drawImage: (): void => {},
    lineWidth: 1,
    globalAlpha: 1,
    shadowBlur: 0,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    fillStyle: "",
    strokeStyle: "",
    get shadowColor(): string {
      return currentShadow;
    },
    set shadowColor(v: string) {
      currentShadow = v;
    },
  };

  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const canvas: Record<string, unknown> = {
    width: 750,
    height: 1000,
    style: { cssText: "", width: "", height: "", cursor: "" },
    parentElement: null,
    setAttribute: (): void => {},
    getContext: (kind: string) => (kind === "2d" ? ctx : null),
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 500,
    }),
    addEventListener: (type: string, fn: (...args: unknown[]) => void) => {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, fn: (...args: unknown[]) => void) => {
      listeners.get(type)?.delete(fn);
    },
  };

  const container: Record<string, unknown> = {
    clientWidth: 375,
    clientHeight: 500,
    textContent: "",
    style: { position: "relative" },
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 500,
    }),
    appendChild: (el: Record<string, unknown>) => {
      el.parentElement = container;
      return el;
    },
    removeChild: (el: Record<string, unknown>) => {
      el.parentElement = null;
      return el;
    },
    ownerDocument: {
      defaultView: {
        devicePixelRatio: 1,
        addEventListener: (): void => {},
        removeEventListener: (): void => {},
      },
      createElement: () => canvas,
    },
  };

  const context: GameRuntimeContext = {
    container: container as unknown as HTMLElement,
    hostEnv: "browser",
    muted: true,
    snapshot: {
      activityId: parseActivityId("act-brick-breaker"),
      engineId: brickBreakerManifest.engineId,
      title: brickBreakerManifest.name,
      subtitle: "",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin,
      rules: {
        maxPlaysPerDay: 5,
        minScoreToDraw: 55,
        gameDurationSec: 30,
        rulesText: [],
      },
      share: { title: "", description: "", imageUrl: "" },
      prizes: [
        {
          prizeId: parsePrizeId("bb-test-none"),
          kind: "none",
          name: "再接再厉",
          imageUrl: "",
          weight: 100,
        },
      ],
      engineParams: {},
    },
    emit: (ev) => {
      events.push(ev);
    },
  };

  return {
    context,
    events,
    shadowColors,
    renderCount: () => clearCount,
  };
}

describe("@h5-games/game-brick-breaker", () => {
  it("declares heavy tier, validates strict engineParams, canonical skin slots, and backdrop mode", () => {
    expect(brickBreakerManifest.tier).toBe("heavy");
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
    expect(
      shouldAcceptBrickBreakerInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptBrickBreakerInput("running", true),
    ).toBe(false);
  });

  it("scores normal & gold bricks, clears wave for +40 bonus, penalizes miss and relaunches after 350ms", () => {
    const sim = createBrickBreakerSimulation({
      durationSec: 30,
      brickPoints: 10,
      goldBrickPoints: 25,
      ballSpeed: 420,
    });
    try {
      sim.start();

      // Place a single gold brick directly above the ball
      sim.setBricksForTest([
        { kind: "gold", x: 300, y: 260, width: 150, height: 40 },
        { kind: "normal", x: 100, y: 180, width: 100, height: 40 },
      ]);
      sim.setBallForTest(375, 330, 0, -400);
      let evs = sim.step(50);
      expect(
        evs.some((e) => e.kind === "brick_hit" && e.brickKind === "gold"),
      ).toBe(true);
      expect(sim.getSnapshot().score).toBe(25);
      expect(sim.getSnapshot().combo).toBe(1);

      // Clear the final brick -> +10 + 40 clear bonus = +50
      sim.setBallForTest(150, 240, 0, -400);
      evs = sim.step(50);
      expect(
        evs.some((e) => e.kind === "wave_cleared" && e.bonus === 40),
      ).toBe(true);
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
    } finally {
      sim.destroy();
    }
  });

  it("enforces Matter.js wall/paddle/multi-hit brick collisions, speed clamp, and anti-stuck horizontal angle guard", () => {
    const sim = createBrickBreakerSimulation({
      durationSec: 30,
      brickPoints: 10,
      goldBrickPoints: 25,
      ballSpeed: 420,
    });
    try {
      sim.start();

      // 1. Right wall rebound via Matter.js static wall
      sim.setBricksForTest([
        { kind: "normal", x: 100, y: 180, width: 80, height: 40 },
      ]);
      sim.setBallForTest(705, 500, 420, -180);
      const wallEvs = sim.step(120);
      expect(wallEvs.some((e) => e.kind === "wall_bounce")).toBe(true);
      expect(sim.getSnapshot().ball.vx).toBeLessThan(0);

      // 2. Paddle bounce with offset steering redirects downward ball upward
      sim.setPaddleX(375);
      sim.setBallForTest(415, 815, 0, 420);
      const paddleEvs = sim.step(100);
      expect(paddleEvs.some((e) => e.kind === "paddle_bounce")).toBe(true);
      expect(sim.getSnapshot().ball.vy).toBeLessThan(0);
      expect(sim.getSnapshot().ball.vx).toBeGreaterThan(50);

      // 3. Anti-stuck horizontal angle guard & speed clamp
      sim.setBallForTest(375, 520, 9999, 0);
      sim.step(50);
      const guardedBall = sim.getSnapshot().ball;
      const guardedSpeed = Math.hypot(guardedBall.vx, guardedBall.vy);
      expect(guardedSpeed).toBeGreaterThanOrEqual(419);
      expect(guardedSpeed).toBeLessThanOrEqual(Math.round(420 * 1.38) + 2);
      expect(Math.abs(guardedBall.vy)).toBeGreaterThanOrEqual(guardedSpeed * 0.24);

      // 4. Multi-hit armored brick (hp: 2) cracks on 1st hit, shatters on 2nd hit, and awards combo bonus at combo >= 3
      sim.setBricksForTest([
        { kind: "gold", x: 300, y: 260, width: 150, height: 40, hp: 2 },
        { kind: "normal", x: 100, y: 180, width: 100, height: 40, hp: 1 },
      ]);
      sim.setBallForTest(375, 325, 0, -420);
      const hit1 = sim.step(60);
      const firstHitEv = hit1.find((e) => e.kind === "brick_hit");
      expect(firstHitEv).toBeDefined();
      expect(firstHitEv?.kind === "brick_hit" && firstHitEv.broken).toBe(false);
      expect(sim.getSnapshot().bricks[0]?.alive).toBe(true);
      expect(sim.getSnapshot().bricks[0]?.hp).toBe(1);
      expect(sim.getSnapshot().ball.vy).toBeGreaterThan(0); // bounced downward!

      // Second hit shatters armored brick
      sim.setBallForTest(375, 325, 0, -420);
      const hit2 = sim.step(60);
      const secondHitEv = hit2.find((e) => e.kind === "brick_hit");
      expect(secondHitEv?.kind === "brick_hit" && secondHitEv.broken).toBe(true);
      expect(sim.getSnapshot().combo).toBe(2);

      // Third consecutive hit gets combo streak bonus (+5)
      sim.setBallForTest(150, 240, 0, -420);
      const hit3 = sim.step(60);
      const thirdHitEv = hit3.find((e) => e.kind === "brick_hit");
      expect(thirdHitEv?.kind === "brick_hit" && thirdHitEv.points).toBe(15);
    } finally {
      sim.destroy();
    }
  });

  it("keeps deterministic trajectories across variable timestep partitions", () => {
    const finalXs: number[] = [];
    const finalYs: number[] = [];

    for (const stepMs of [2, 5, 16.6, 16.667, 50]) {
      const sim = createBrickBreakerSimulation({
        durationSec: 30,
        ballSpeed: 420,
      });
      sim.start();
      sim.setBricksForTest([
        { kind: "normal", x: 100, y: 180, width: 90, height: 40 },
      ]);
      sim.setBallForTest(375, 620, 260, -330);
      let elapsed = 0;
      while (elapsed < 700) {
        const dt = Math.min(stepMs, 700 - elapsed);
        sim.step(dt);
        elapsed += dt;
      }
      const snap = sim.getSnapshot();
      finalXs.push(snap.ball.x);
      finalYs.push(snap.ball.y);
      sim.destroy();
    }

    expect(Math.max(...finalXs) - Math.min(...finalXs)).toBeLessThan(1);
    expect(Math.max(...finalYs) - Math.min(...finalYs)).toBeLessThan(1);
  });

  it("ignores input/scoring while paused, guards reset after destroy, and hot-reloads skin via mount", async () => {
    const sim = createBrickBreakerSimulation({ durationSec: 30 });
    sim.start();
    sim.pause();
    const paddleBefore = sim.getSnapshot().paddleX;
    sim.setPaddleX(150);
    sim.movePaddleBy(50);
    expect(sim.getSnapshot().paddleX).toBe(paddleBefore);
    expect(sim.step(500)).toEqual([]);
    expect(sim.getSnapshot().elapsedSec).toBe(0);

    sim.resume();
    sim.setPaddleX(220);
    expect(sim.getSnapshot().paddleX).toBe(220);
    sim.step(100);
    expect(sim.getSnapshot().elapsedSec).toBeGreaterThan(0);

    // Destroy -> reset/start/step/setPaddleX become strict no-ops
    const elapsedBeforeDestroy = sim.getSnapshot().elapsedSec;
    sim.destroy();
    sim.reset();
    sim.start();
    sim.setPaddleX(500);
    expect(sim.step(200)).toEqual([]);
    expect(sim.getSnapshot().elapsedSec).toBe(elapsedBeforeDestroy);

    // Mount runtime: applySkin hot-reload + reset-after-destroy no-op
    const harness = createFakeMountHarness({ paddleColor: "#38BDF8" });
    const runtime = await brickBreakerModule.mount(harness.context);
    runtime.start();
    const beforeApply = harness.renderCount();
    runtime.applySkin({
      themePrimary: "#22D3EE",
      accentColor: "#F97316",
      themeBgTop: "#0F172A",
      themeBgBottom: "#020617",
      paddleColor: "#10B981",
      brickAccent: "#EC4899",
      bgImage: "",
      orbImage: "",
    });
    expect(harness.renderCount()).toBeGreaterThan(beforeApply);
    expect(harness.shadowColors).toContain("#10B981");

    runtime.pause();
    runtime.resume();
    runtime.destroy();
    const afterDestroyRenders = harness.renderCount();
    runtime.reset();
    runtime.applySkin({ paddleColor: "#111111" });
    runtime.start();
    expect(harness.renderCount()).toBe(afterDestroyRenders);
  });

  it("finishes cleanly at durationSec >= 1500ms and never calls ctx.roundRect", () => {
    const sim = createBrickBreakerSimulation({ durationSec: 30 });
    try {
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
    } finally {
      sim.destroy();
    }
  });
});
