import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseActivityId,
  parsePrizeId,
  type GameRuntimeContext,
} from "@h5-games/contract";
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
  penaltyKickModule,
  resolvePenaltyBackdropMode,
  shouldAcceptPenaltyInput,
  shouldAssignPenaltyRelativePosition,
} from "../src/index.js";

function createFakePenaltyRuntimeContext(
  initialSkin: Readonly<Record<string, string>> = {},
): {
  readonly context: GameRuntimeContext;
  readonly strokeStyles: string[];
  readonly children: unknown[];
} {
  const strokeStyles: string[] = [];
  const children: unknown[] = [];
  const noop = (): void => {};
  const grad = { addColorStop: noop };
  let currentStroke = "";

  const ctx = {
    save: noop,
    restore: noop,
    clearRect: noop,
    setTransform: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arcTo: noop,
    closePath: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: () => {
      strokeStyles.push(currentStroke);
    },
    translate: noop,
    scale: noop,
    rotate: noop,
    fillText: noop,
    drawImage: noop,
    fillStyle: "",
    get strokeStyle() {
      return currentStroke;
    },
    set strokeStyle(val: string) {
      currentStroke = String(val);
    },
    lineWidth: 1,
    lineJoin: "round",
    lineCap: "round",
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    globalAlpha: 1,
  };

  const fakeCanvas = {
    style: { cssText: "", cursor: "" },
    width: 750,
    height: 1000,
    parentElement: null as unknown,
    setAttribute: noop,
    getContext: () => ctx,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 500,
      right: 375,
      bottom: 500,
    }),
    addEventListener: noop,
    removeEventListener: noop,
  };

  const fakeContainer = {
    style: { position: "static" },
    clientWidth: 375,
    clientHeight: 500,
    textContent: "",
    ownerDocument: {
      defaultView: {
        devicePixelRatio: 1,
        getComputedStyle: () => ({ position: "static" }),
        addEventListener: noop,
        removeEventListener: noop,
      },
      createElement: () => fakeCanvas,
    },
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 500,
      right: 375,
      bottom: 500,
    }),
    appendChild: (node: typeof fakeCanvas) => {
      node.parentElement = fakeContainer;
      children.push(node);
      return node;
    },
    removeChild: (node: typeof fakeCanvas) => {
      const idx = children.indexOf(node);
      if (idx >= 0) children.splice(idx, 1);
      node.parentElement = null;
      return node;
    },
  };

  const context: GameRuntimeContext = {
    container: fakeContainer as unknown as HTMLElement,
    snapshot: {
      activityId: parseActivityId("act-penalty-kick"),
      engineId: penaltyKickManifest.engineId,
      title: "Penalty Kick Test",
      subtitle: "",
      status: "active",
      startsAt: "2026-01-01T00:00:00Z",
      endsAt: "2028-01-01T00:00:00Z",
      skin: initialSkin,
      rules: {
        maxPlaysPerDay: 5,
        minScoreToDraw: 50,
        gameDurationSec: 25,
        rulesText: [],
      },
      share: { title: "", description: "", imageUrl: "" },
      prizes: [
        {
          prizeId: parsePrizeId("pk-miss"),
          kind: "none",
          name: "Try Again",
          imageUrl: "",
          weight: 100,
        },
      ],
      engineParams: { cornerPoints: 30, goalPoints: 20, keeperSpeed: 160 },
    },
    hostEnv: "browser",
    muted: true,
    emit: noop,
  };

  return { context, strokeStyles, children };
}

describe("@h5-games/game-penalty-kick", () => {
  it("validates heavy tier, strict engine params, canonical skin slots, and transparent backdrop mode", () => {
    expect(penaltyKickManifest.tier).toBe("heavy");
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
    expect(
      resolvePenaltyBackdropMode(resolvePenaltyKickSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolvePenaltyBackdropMode(
        resolvePenaltyKickSkin({
          bgImage: "/assets/nano-banana/penalty-kick-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignPenaltyRelativePosition("static")).toBe(true);
    expect(shouldAcceptPenaltyInput("running", true)).toBe(false);
    expect(
      shouldAcceptPenaltyInput("running", false, { tagName: "INPUT" }),
    ).toBe(false);
    expect(
      shouldAcceptPenaltyInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
  });

  it("scores corner/center goals, awards hat-trick streak bonus, handles keeper saves and 280ms reload", () => {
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
    try {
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
      expect(events.some((e) => e.kind === "goal" && e.hatTrickBonus)).toBe(
        true,
      );
      expect(sim.getSnapshot().score).toBe(85);
      sim.step(290);

      // Keeper save resets combo without premature end and produces real Matter.js deflection
      sim.setKeeperPositionForTest(375, 1);
      expect(sim.shootLane("center")).toBe(true);
      let savedSeen = false;
      let bouncedBackDown = false;
      let keeperHits = 0;
      for (let i = 0; i < 21; i += 1) {
        const stepEvents = sim.step(15);
        if (stepEvents.some((e) => e.kind === "saved")) {
          savedSeen = true;
        }
        const snap = sim.getSnapshot();
        keeperHits = Math.max(keeperHits, snap.keeperHitCount);
        if (snap.keeperHitCount > 0 && snap.ballVy > 100) {
          bouncedBackDown = true;
        }
      }
      expect(savedSeen).toBe(true);
      expect(keeperHits).toBeGreaterThanOrEqual(1);
      expect(bouncedBackDown).toBe(true);
      expect(sim.getSnapshot().combo).toBe(0);
      expect(sim.getSnapshot().status).toBe("running");
    } finally {
      sim.destroy();
    }
  });

  it("simulates Matter.js crossbar & goalpost rigid-body rebounds and curved spin trajectories", () => {
    const sim = createPenaltyKickSimulation({
      durationSec: 25,
      cornerPoints: 30,
      goalPoints: 20,
      keeperSpeed: 80,
      reloadMs: 120,
      flightMs: 300,
    });
    try {
      sim.start();

      // 1. Direct crossbar strike: Matter.js reverses ballVy > 0 and emits post miss
      sim.setKeeperPositionForTest(540, -1);
      expect(sim.shoot(375, DEFAULT_GOAL_BOUNDS.top, { spin: 0 })).toBe(true);
      let crossbarMiss = false;
      let crossbarDeflectedDown = false;
      for (let i = 0; i < 40; i += 1) {
        const evs = sim.step(15);
        if (evs.some((e) => e.kind === "post" && e.part === "crossbar")) {
          crossbarMiss = true;
        }
        const snap = sim.getSnapshot();
        if (snap.postHitCount > 0 && snap.ballVy > 150) {
          crossbarDeflectedDown = true;
        }
      }
      expect(crossbarMiss).toBe(true);
      expect(crossbarDeflectedDown).toBe(true);
      expect(sim.getSnapshot().postHitCount).toBeGreaterThanOrEqual(1);
      expect(sim.getSnapshot().score).toBe(0);

      // Finish reload
      sim.step(200);
      expect(sim.getSnapshot().ballPhase).toBe("ready");

      // 2. Left goalpost glancing strike: Matter.js physically reverses ballVx > 0 with spin
      sim.setKeeperPositionForTest(540, -1);
      expect(sim.shoot(DEFAULT_GOAL_BOUNDS.left, 335, { spin: 0 })).toBe(true);
      let deflectedRight = false;
      let hitPostCount = sim.getSnapshot().postHitCount;
      for (let i = 0; i < 35; i += 1) {
        sim.step(15);
        const snap = sim.getSnapshot();
        if (snap.postHitCount > hitPostCount && snap.ballVx > 100) {
          deflectedRight = true;
        }
      }
      expect(sim.getSnapshot().postHitCount).toBeGreaterThan(hitPostCount);
      expect(deflectedRight).toBe(true);

      // 3. Curved banana shot with positive spin bends laterally mid-flight then arrives on target
      sim.step(250);
      sim.setKeeperPositionForTest(540, -1);
      expect(sim.shoot(220, 310, { power: 1.15, spin: 0.9 })).toBe(true);
      sim.step(130); // ~mid-flight
      const midSnap = sim.getSnapshot();
      // Midpoint of straight line from 375 to 220 is 297.5; positive spin curves right (+x) before curling back
      expect(midSnap.ballX).toBeGreaterThan(330);
      expect(midSnap.shotPower).toBeCloseTo(1.15, 2);
      const finishEvs = sim.step(220);
      expect(finishEvs.some((e) => e.kind === "goal")).toBe(true);
    } finally {
      sim.destroy();
    }
  });

  it("finishes cleanly at timer expiration, clamps score <= 2000, and avoids ctx.roundRect", () => {
    const sim = createPenaltyKickSimulation({
      durationSec: 25,
      cornerPoints: 45,
      reloadMs: 100,
      flightMs: 100,
    });
    try {
      sim.start();
      for (let i = 0; i < 80; i += 1) {
        sim.setKeeperPositionForTest(540, -1);
        sim.shootLane("left");
        sim.step(120);
        sim.step(120);
      }
      expect(sim.getSnapshot().score).toBeLessThanOrEqual(2000);
      expect(sim.getSnapshot().score).toBe(2000);
      let finished: { durationMs: number; score: number } | null = null;
      for (let i = 0; i < 100; i += 1) {
        for (const ev of sim.step(100)) {
          if (ev.kind === "finish") finished = ev;
        }
      }
      expect(finished).not.toBeNull();
      expect(finished!.score).toBe(2000);
      expect(finished!.durationMs).toBeGreaterThanOrEqual(24_900);
    } finally {
      sim.destroy();
    }

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("guards pause/resume, reset-after-destroy, and hot-reloads skin via mounted runtime", async () => {
    const sim = createPenaltyKickSimulation({ durationSec: 25 });
    sim.start();
    sim.pause();
    expect(sim.shootLane("left")).toBe(false);
    expect(sim.step(500)).toEqual([]);
    expect(sim.getSnapshot().elapsedSec).toBe(0);
    sim.resume();
    expect(sim.shootLane("left")).toBe(true);

    sim.destroy();
    sim.destroy();
    const scoreBeforeReset = sim.getSnapshot().score;
    sim.reset();
    expect(sim.getSnapshot().score).toBe(scoreBeforeReset);
    expect(sim.shootLane("center")).toBe(false);
    expect(sim.step(100)).toEqual([]);

    // Mounted module runtime hot-reload & destroy guard
    const { context, strokeStyles, children } = createFakePenaltyRuntimeContext(
      {
        goalAccent: "#22C55E",
        accentColor: "#FACC15",
        bgImage: "",
      },
    );
    const runtime = await penaltyKickModule.mount(context);
    expect(children.length).toBe(1);

    runtime.applySkin({
      goalAccent: "#EC4899",
      accentColor: "#38BDF8",
      bgImage: "",
    });
    expect(strokeStyles).toContain("#EC4899");

    runtime.start();
    runtime.pause();
    runtime.resume();
    runtime.destroy();
    expect(children.length).toBe(0);

    const strokesAfterDestroy = strokeStyles.length;
    expect(() => runtime.reset()).not.toThrow();
    expect(() => runtime.start()).not.toThrow();
    expect(() =>
      runtime.applySkin({ goalAccent: "#00FF00", bgImage: "" }),
    ).not.toThrow();
    expect(strokeStyles.length).toBe(strokesAfterDestroy);
  });

  it("reports true px/s Matter.js velocity and keeps trajectories deterministic across variable timesteps", () => {
    const expectedVy = (326 - 820) / 0.3;
    const finalXs: number[] = [];
    const finalYs: number[] = [];

    for (const stepMs of [5, 16.6, 16.667, 50]) {
      const sim = createPenaltyKickSimulation({
        durationSec: 25,
        flightMs: 300,
        reloadMs: 280,
      });
      sim.start();
      sim.setKeeperPositionForTest(540, -1);
      expect(sim.shoot(220, 326, { power: 1, spin: 0.5 })).toBe(true);

      let elapsed = 0;
      const targetMs = 200;
      while (elapsed < targetMs - 1e-6) {
        const dt = Math.min(stepMs, targetMs - elapsed);
        sim.step(dt);
        elapsed += dt;
      }

      const snap = sim.getSnapshot();
      expect(snap.ballVy).toBeCloseTo(expectedVy, 0);
      finalXs.push(snap.ballX);
      finalYs.push(snap.ballY);
      sim.destroy();
    }

    expect(Math.max(...finalXs) - Math.min(...finalXs)).toBeLessThan(1);
    expect(Math.max(...finalYs) - Math.min(...finalYs)).toBeLessThan(1);
  });

  it("rejects non-finite targets and prevents wide shots outside the goalposts from banking into goals", () => {
    const sim = createPenaltyKickSimulation({
      durationSec: 25,
      cornerPoints: 30,
      goalPoints: 20,
      keeperSpeed: 80,
      reloadMs: 100,
      flightMs: 280,
    });
    try {
      sim.start();
      expect(sim.shoot(Number.NaN, 310)).toBe(false);
      expect(sim.shoot(375, Number.POSITIVE_INFINITY)).toBe(false);

      const wideTargets = [0, 40, 86, 110, 119, 631, 640, 664, 710, 750];
      for (const rawX of wideTargets) {
        sim.setKeeperPositionForTest(375, 1);
        expect(sim.shoot(rawX, 310, { power: 1, spin: 0 })).toBe(true);
        const evs = [...sim.step(300), ...sim.step(200)];
        expect(evs.some((e) => e.kind === "goal")).toBe(false);
        expect(evs.some((e) => e.kind === "post")).toBe(true);
        sim.step(150);
      }
      expect(sim.getSnapshot().score).toBe(0);
    } finally {
      sim.destroy();
    }
  });
});
