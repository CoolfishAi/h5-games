import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  parseActivityId,
  parsePrizeId,
  type GameEvent,
  type GameRuntimeContext,
} from "@h5-games/contract";
import {
  COURSE_LEFT,
  COURSE_RIGHT,
  aimGolfPutt,
  createGolfPuttState,
  destroyGolfPutt,
  engineParamsSchema,
  golfPuttManifest,
  golfPuttModule,
  pauseGolfPutt,
  puttBall,
  resetGolfPutt,
  resolveGolfPuttBackdropMode,
  resolveGolfPuttSkin,
  resumeGolfPutt,
  startGolfPutt,
  stepGolfPutt,
} from "../src/index.js";

function createFakeMountHarness(
  skin: Record<string, string> = {},
): {
  readonly context: GameRuntimeContext;
  readonly events: GameEvent[];
  readonly strokeStyles: string[];
  readonly renderCount: () => number;
} {
  const events: GameEvent[] = [];
  const strokeStyles: string[] = [];
  let clearCount = 0;

  const fakeGrad = { addColorStop: (): void => {} };
  let currentStroke = "";
  let currentFill: unknown = "";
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
    clip: (): void => {},
    translate: (): void => {},
    rotate: (): void => {},
    beginPath: (): void => {},
    closePath: (): void => {},
    moveTo: (): void => {},
    lineTo: (): void => {},
    arc: (): void => {},
    arcTo: (): void => {},
    setLineDash: (): void => {},
    fill: (): void => {},
    stroke: (): void => {
      if (currentStroke) strokeStyles.push(currentStroke);
    },
    fillText: (): void => {},
    strokeText: (): void => {},
    drawImage: (): void => {},
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    get strokeStyle(): string {
      return currentStroke;
    },
    set strokeStyle(v: string) {
      currentStroke = v;
    },
    get fillStyle(): unknown {
      return currentFill;
    },
    set fillStyle(v: unknown) {
      currentFill = v;
    },
  };

  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const canvas: Record<string, unknown> = {
    width: 750,
    height: 900,
    style: { cssText: "", width: "", height: "", cursor: "" },
    parentElement: null,
    setAttribute: (): void => {},
    getContext: (kind: string) => (kind === "2d" ? ctx : null),
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 450,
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
    clientHeight: 450,
    textContent: "",
    style: { position: "relative" },
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 450,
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
      activityId: parseActivityId("act-golf-putt"),
      engineId: golfPuttManifest.engineId,
      title: golfPuttManifest.name,
      subtitle: "",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin,
      rules: {
        maxPlaysPerDay: 5,
        minScoreToDraw: 50,
        gameDurationSec: 30,
        rulesText: [],
      },
      share: { title: "", description: "", imageUrl: "" },
      prizes: [
        {
          prizeId: parsePrizeId("gp-test-none"),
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
    strokeStyles,
    renderCount: () => clearCount,
  };
}

describe("golf-putt L3a physics score engine", () => {
  it("declares heavy manifest, strict params schema, and resolves canonical skin & backdrop", () => {
    expect(golfPuttManifest.engineId).toBe("golf-putt");
    expect(golfPuttManifest.mode).toBe("score");
    expect(golfPuttManifest.tier).toBe("heavy");
    expect(golfPuttManifest.logicalWidth).toBe(750);
    expect(golfPuttManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(
      resolveGolfPuttSkin({ themePrimary: "#112233", accentColor: "#FF00AA" }),
    ).toMatchObject({
      themePrimary: "#112233",
      accentColor: "#FF00AA",
    });
    expect(resolveGolfPuttBackdropMode(resolveGolfPuttSkin({ bgImage: "" }))).toBe(
      "gradient",
    );
    expect(
      resolveGolfPuttBackdropMode(
        resolveGolfPuttSkin({ bgImage: "/assets/bg.jpg" }),
      ),
    ).toBe("transparent");
  });

  it("rebounds off Matter.js walls, angled deflectors, and circular bumpers with linear friction damping", () => {
    const s = createGolfPuttState(30);
    try {
      startGolfPutt(s);

      // 1. Direct collision with circular bumper triggers Matter.js rebound
      s.ballX = s.bumperX;
      s.ballY = s.bumperY + 95;
      expect(puttBall(s, s.bumperX, s.bumperY, 640)).toBe(true);
      let collidedBumper = false;
      let reversedY = false;
      for (let i = 0; i < 40; i += 1) {
        const res = stepGolfPutt(s, 1 / 60);
        if (res.collided) collidedBumper = true;
        if (collidedBumper && s.ballVy > 100) reversedY = true;
      }
      expect(collidedBumper).toBe(true);
      expect(reversedY).toBe(true);
      expect(s.bouncesThisShot).toBeGreaterThanOrEqual(1);

      // 2. Side wall rebound stays within course rails and damps speed over time
      s.ballX = COURSE_RIGHT - 70;
      s.ballY = 660;
      s.ballVx = 760;
      s.ballVy = 0;
      s.moving = true;
      let wallBounce = false;
      for (let i = 0; i < 50; i += 1) {
        const res = stepGolfPutt(s, 1 / 60);
        if (res.collided) wallBounce = true;
        expect(s.ballX).toBeGreaterThanOrEqual(COURSE_LEFT);
        expect(s.ballX).toBeLessThanOrEqual(COURSE_RIGHT);
      }
      expect(wallBounce).toBe(true);
      expect(s.ballVx).toBeLessThan(0);
      expect(Math.hypot(s.ballVx, s.ballVy)).toBeLessThan(760);

      // 3. Angled wall deflects vertical velocity into horizontal component
      s.ballX = s.angledWall.x;
      s.ballY = s.angledWall.y + 78;
      s.ballVx = 0;
      s.ballVy = -620;
      s.moving = true;
      let angledHit = false;
      for (let i = 0; i < 30; i += 1) {
        const res = stepGolfPutt(s, 1 / 60);
        if (res.collided) {
          angledHit = true;
          break;
        }
      }
      expect(angledHit).toBe(true);
      expect(Math.abs(s.ballVx)).toBeGreaterThan(120);
    } finally {
      destroyGolfPutt(s);
    }
  });

  it("applies stronger deceleration in the sand bunker hazard zone than on open green", () => {
    const greenState = createGolfPuttState(30);
    const sandState = createGolfPuttState(30);
    try {
      startGolfPutt(greenState);
      startGolfPutt(sandState);

      // Place sandState ball right inside sand bunker moving slowly horizontally
      sandState.ballX = sandState.sandZone.x - 18;
      sandState.ballY = sandState.sandZone.y;
      sandState.ballVx = 360;
      sandState.ballVy = 0;
      sandState.moving = true;

      // Place greenState ball in open turf away from sand/bumper/wall
      greenState.ballX = 375;
      greenState.ballY = 740;
      greenState.ballVx = 360;
      greenState.ballVy = 0;
      greenState.moving = true;

      let sandDetected = false;
      for (let i = 0; i < 12; i += 1) {
        const resSand = stepGolfPutt(sandState, 1 / 60);
        stepGolfPutt(greenState, 1 / 60);
        if (resSand.inSand) sandDetected = true;
      }

      const sandSpeed = Math.hypot(sandState.ballVx, sandState.ballVy);
      const greenSpeed = Math.hypot(greenState.ballVx, greenState.ballVy);
      expect(sandDetected).toBe(true);
      expect(sandSpeed).toBeLessThan(greenSpeed * 0.85);
    } finally {
      destroyGolfPutt(greenState);
      destroyGolfPutt(sandState);
    }
  });

  it("sinks hole, awards combo/bank bonuses, clamps score to [0, 2000], and ends at durationSec", () => {
    const s = createGolfPuttState(4);
    try {
      startGolfPutt(s);
      // Place ball directly below hole with clear path
      s.ballX = s.holeX;
      s.ballY = s.holeY + 95;
      expect(puttBall(s, s.holeX, s.holeY, 520)).toBe(true);

      let sunkCount = 0;
      for (let i = 0; i < 30; i += 1) {
        const res = stepGolfPutt(s, 1 / 60);
        if (res.sunk) sunkCount += 1;
      }
      expect(sunkCount).toBe(1);
      expect(s.holesSunk).toBe(1);
      expect(s.score).toBe(25);
      expect(s.combo).toBe(1);

      // Score clamping check near 2000
      s.score = 1990;
      s.ballX = s.holeX;
      s.ballY = s.holeY + 75;
      expect(puttBall(s, s.holeX, s.holeY, 500)).toBe(true);
      for (let i = 0; i < 30; i += 1) {
        stepGolfPutt(s, 1 / 60);
      }
      expect(s.score).toBe(2000);

      // Run until duration end
      for (let i = 0; i < 120; i += 1) {
        stepGolfPutt(s, 0.05);
        if (s.phase === "ended") break;
      }
      expect(s.phase).toBe("ended");
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(2000);
    } finally {
      destroyGolfPutt(s);
    }
  });

  it("maintains true px/s velocity and timestep-invariant trajectories across variable dt partitions", () => {
    const finalXs: number[] = [];
    const finalYs: number[] = [];

    for (const stepSec of [0.002, 0.005, 0.0166, 1 / 60, 0.05]) {
      const s = createGolfPuttState(30);
      startGolfPutt(s);
      s.ballX = 375;
      s.ballY = 720;
      expect(puttBall(s, 520, 420, 620)).toBe(true);

      let elapsed = 0;
      while (elapsed < 0.6) {
        const dt = Math.min(stepSec, 0.6 - elapsed);
        stepGolfPutt(s, dt);
        elapsed += dt;
      }
      finalXs.push(s.ballX);
      finalYs.push(s.ballY);
      destroyGolfPutt(s);
    }

    expect(Math.max(...finalXs) - Math.min(...finalXs)).toBeLessThan(1);
    expect(Math.max(...finalYs) - Math.min(...finalYs)).toBeLessThan(1);
  });

  it("ignores input/scoring while paused, guards reset after destroy, and hot-reloads skin via mount", async () => {
    const s = createGolfPuttState(10);
    startGolfPutt(s);
    pauseGolfPutt(s);
    expect(aimGolfPutt(s, 375, 200)).toBe(false);
    expect(puttBall(s, 375, 200)).toBe(false);
    const pausedRes = stepGolfPutt(s, 0.5);
    expect(pausedRes.scoreDelta).toBe(0);
    expect(s.elapsedSec).toBe(0);

    resumeGolfPutt(s);
    expect(puttBall(s, s.holeX, s.holeY, 500)).toBe(true);
    stepGolfPutt(s, 0.1);
    expect(s.elapsedSec).toBeGreaterThan(0);

    // Destroy then attempt reset/start/putt/step -> strict no-ops
    const snapBeforeDestroy = {
      elapsedSec: s.elapsedSec,
      score: s.score,
      phase: s.phase,
    };
    destroyGolfPutt(s);
    resetGolfPutt(s);
    startGolfPutt(s);
    expect(puttBall(s, 375, 200)).toBe(false);
    expect(stepGolfPutt(s, 0.2).scoreDelta).toBe(0);
    expect(s.destroyed).toBe(true);
    expect(s.elapsedSec).toBe(snapBeforeDestroy.elapsedSec);

    // Runtime mount: applySkin live hot-reload + reset-after-destroy no-op
    const harness = createFakeMountHarness({ accentColor: "#FACC15" });
    const runtime = await golfPuttModule.mount(harness.context);
    runtime.start();
    const beforeApply = harness.renderCount();
    runtime.applySkin({
      themePrimary: "#0EA5E9",
      accentColor: "#EC4899",
      themeBgTop: "#0C4A6E",
      themeBgBottom: "#082F49",
      bgImage: "",
    });
    expect(harness.renderCount()).toBeGreaterThan(beforeApply);
    expect(harness.strokeStyles).toContain("#EC4899");

    runtime.pause();
    runtime.resume();
    runtime.destroy();
    const afterDestroyRenders = harness.renderCount();
    runtime.reset();
    runtime.applySkin({ accentColor: "#123456" });
    runtime.start();
    expect(harness.renderCount()).toBe(afterDestroyRenders);

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
