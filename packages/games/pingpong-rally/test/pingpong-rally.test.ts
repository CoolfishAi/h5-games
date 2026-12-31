import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseActivityId,
  parsePrizeId,
  type GameRuntimeContext,
} from "@h5-games/contract";
import {
  AI_Y,
  COURT_LEFT,
  COURT_RIGHT,
  COURT_TOP,
  DEFAULT_PINGPONG_RALLY_SKIN,
  PLAYER_Y,
  createPingpongRallyState,
  destroyPingpongRally,
  engineParamsSchema,
  isPingpongRallyDestroyed,
  movePlayerPaddle,
  pausePingpongRally,
  pingpongRallyManifest,
  pingpongRallyModule,
  renderPingpongRally,
  resetPingpongRally,
  resolvePingpongRallySkin,
  resumePingpongRally,
  startPingpongRally,
  stepPingpongRally,
} from "../src/index.js";

function createFakePingpongRuntimeContext(
  initialSkin: Readonly<Record<string, string>> = {},
): {
  readonly context: GameRuntimeContext;
  readonly fillStyles: string[];
  readonly strokeStyles: string[];
  readonly children: unknown[];
} {
  const fillStyles: string[] = [];
  const strokeStyles: string[] = [];
  const children: unknown[] = [];
  const noop = (): void => {};
  const grad = { addColorStop: noop };
  let currentFill = "";
  let currentStroke = "";

  const ctx = {
    save: noop,
    restore: noop,
    clearRect: noop,
    setTransform: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillRect: () => {
      fillStyles.push(currentFill);
    },
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arcTo: noop,
    closePath: noop,
    arc: noop,
    fill: () => {
      fillStyles.push(currentFill);
    },
    stroke: () => {
      strokeStyles.push(currentStroke);
    },
    setLineDash: noop,
    translate: noop,
    rotate: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: noop,
    get fillStyle() {
      return currentFill;
    },
    set fillStyle(val: string) {
      currentFill = String(val);
    },
    get strokeStyle() {
      return currentStroke;
    },
    set strokeStyle(val: string) {
      currentStroke = String(val);
    },
    lineWidth: 1,
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    globalAlpha: 1,
  };

  const fakeCanvas = {
    style: { cssText: "", cursor: "" },
    width: 750,
    height: 900,
    parentElement: null as unknown,
    setAttribute: noop,
    getContext: () => ctx,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 450,
      right: 375,
      bottom: 450,
    }),
    addEventListener: noop,
    removeEventListener: noop,
  };

  const fakeContainer = {
    style: { position: "static" },
    clientWidth: 375,
    clientHeight: 450,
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
      height: 450,
      right: 375,
      bottom: 450,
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
      activityId: parseActivityId("act-pingpong-rally"),
      engineId: pingpongRallyManifest.engineId,
      title: "Pingpong Rally Test",
      subtitle: "",
      status: "active",
      startsAt: "2026-01-01T00:00:00Z",
      endsAt: "2028-01-01T00:00:00Z",
      skin: initialSkin,
      rules: {
        maxPlaysPerDay: 5,
        minScoreToDraw: 60,
        gameDurationSec: 30,
        rulesText: [],
      },
      share: { title: "", description: "", imageUrl: "" },
      prizes: [
        {
          prizeId: parsePrizeId("pp-miss"),
          kind: "none",
          name: "Try Again",
          imageUrl: "",
          weight: 100,
        },
      ],
      engineParams: {},
    },
    hostEnv: "browser",
    muted: true,
    emit: noop,
  };

  return { context, fillStyles, strokeStyles, children };
}

describe("@h5-games/game-pingpong-rally", () => {
  it("declares heavy score manifest, strict params schema, and resolves canonical skin", () => {
    expect(pingpongRallyManifest.engineId).toBe("pingpong-rally");
    expect(pingpongRallyManifest.mode).toBe("score");
    expect(pingpongRallyManifest.tier).toBe("heavy");
    expect(pingpongRallyManifest.logicalWidth).toBe(750);
    expect(pingpongRallyManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: "x" }).success).toBe(false);
    expect(
      resolvePingpongRallySkin({ themePrimary: "#FF2233" }).themePrimary,
    ).toBe("#FF2233");
    expect(resolvePingpongRallySkin({ paddleImage: "" }).paddleImage).toBe("");
    expect(resolvePingpongRallySkin({}).paddleImage).toBe(
      DEFAULT_PINGPONG_RALLY_SKIN.paddleImage,
    );

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("triggers golden smash on sweet-spot return via Matter.js paddle collision and awards bonus when beating AI", () => {
    const state = createPingpongRallyState(30);
    try {
      startPingpongRally(state);
      state.serveTimer = 0;
      movePlayerPaddle(state, 375);

      // Ball heading straight to sweet spot center of player paddle
      state.ballX = 375;
      state.ballY = PLAYER_Y - 22;
      state.ballVx = 0;
      state.ballVy = 550;

      const hit = stepPingpongRally(state, 0.03);
      expect(hit.playerReturned).toBe(true);
      expect(hit.smashTriggered).toBe(true);
      expect(state.smashActive).toBe(true);
      expect(hit.scoreDelta).toBeGreaterThanOrEqual(25);
      expect(state.ballVy).toBeLessThan(0);

      // Now test ball beating AI past top baseline
      state.aiX = 200;
      state.ballX = 560;
      state.ballY = COURT_TOP - 5;
      state.ballVx = 0;
      state.ballVy = -600;
      const winRes = stepPingpongRally(state, 0.04);
      expect(winRes.aiBeaten).toBe(true);
      expect(winRes.scoreDelta).toBe(35);
    } finally {
      destroyPingpongRally(state);
    }
  });

  it("rebounds off Matter.js side walls, handles AI rigid-body paddle return, and imparts off-center paddle spin", () => {
    const state = createPingpongRallyState(30);
    try {
      startPingpongRally(state);
      state.serveTimer = 0;

      // 1. Left side-wall rebound via Matter.js
      state.ballX = COURT_LEFT + 32;
      state.ballY = 480;
      state.ballVx = -460;
      state.ballVy = 260;
      state.ballSpeed = Math.hypot(state.ballVx, state.ballVy);

      let bounced = false;
      for (let i = 0; i < 20; i += 1) {
        const res = stepPingpongRally(state, 1 / 60);
        if (res.wallBounced) {
          bounced = true;
          break;
        }
      }
      expect(bounced).toBe(true);
      expect(state.ballVx).toBeGreaterThan(0);
      expect(state.ballX).toBeGreaterThanOrEqual(COURT_LEFT);
      expect(state.ballX).toBeLessThanOrEqual(COURT_RIGHT);

      // 2. Off-center player paddle hit imparts positive spin & rightward deflection
      movePlayerPaddle(state, 375);
      state.ballX = 430; // +55px right of paddle center -> outside sweet spot
      state.ballY = PLAYER_Y - 26;
      state.ballVx = 0;
      state.ballVy = 540;
      state.ballSpeed = 540;

      let returned = false;
      for (let i = 0; i < 10; i += 1) {
        const res = stepPingpongRally(state, 1 / 60);
        if (res.playerReturned) {
          returned = true;
          break;
        }
      }
      expect(returned).toBe(true);
      expect(state.smashActive).toBe(false);
      expect(state.ballVx).toBeGreaterThan(150);
      expect(state.ballVy).toBeLessThan(0);
      expect(state.ballSpin).toBeGreaterThan(2);

      // 3. AI opponent rigid-body paddle intercepts upward ball and returns downward
      state.aiX = 375;
      state.ballX = 375;
      state.ballY = AI_Y + 34;
      state.ballVx = 0;
      state.ballVy = -580;
      state.ballSpeed = 580;
      state.ballSpin = 0;

      let aiHit = false;
      for (let i = 0; i < 12; i += 1) {
        const res = stepPingpongRally(state, 1 / 60);
        if (res.aiReturned) {
          aiHit = true;
          break;
        }
      }
      expect(aiHit).toBe(true);
      expect(state.ballVy).toBeGreaterThan(0);
    } finally {
      destroyPingpongRally(state);
    }
  });

  it("ignores input and scoring while paused, finishes at durationSec, and clamps score within [0, 2000]", () => {
    const state = createPingpongRallyState(2);
    try {
      startPingpongRally(state);
      pausePingpongRally(state);
      expect(state.phase).toBe("paused");
      movePlayerPaddle(state, 200);
      expect(state.playerX).toBe(375);
      const pausedStep = stepPingpongRally(state, 0.5);
      expect(pausedStep.scoreDelta).toBe(0);
      expect(state.elapsedSec).toBe(0);

      resumePingpongRally(state);
      expect(state.phase).toBe("playing");

      state.score = 1990;
      state.serveTimer = 0;
      state.aiX = 200;
      state.ballX = 560;
      state.ballY = COURT_TOP - 6;
      state.ballVx = 0;
      state.ballVy = -500;

      for (let i = 0; i < 60; i += 1) {
        stepPingpongRally(state, 0.05);
        if (state.phase === "ended") break;
      }
      expect(state.phase).toBe("ended");
      expect(state.score).toBe(2000);
    } finally {
      destroyPingpongRally(state);
    }
  });

  it("guards reset after destroy and hot-reloads skin via mounted module runtime", async () => {
    const state = createPingpongRallyState(30);
    startPingpongRally(state);
    state.score = 77;
    destroyPingpongRally(state);
    destroyPingpongRally(state);
    expect(isPingpongRallyDestroyed(state)).toBe(true);
    resetPingpongRally(state);
    expect(state.score).toBe(77);
    expect(stepPingpongRally(state, 0.1).scoreDelta).toBe(0);

    // Mounted module runtime hot-reload & destroy guard
    const { context, fillStyles, children } = createFakePingpongRuntimeContext({
      themePrimary: "#EF4444",
      accentColor: "#FDE047",
      bgImage: "",
      paddleImage: "",
    });
    const runtime = await pingpongRallyModule.mount(context);
    expect(children.length).toBe(1);

    runtime.applySkin({
      themePrimary: "#10B981",
      accentColor: "#38BDF8",
      bgImage: "",
      paddleImage: "",
    });
    expect(fillStyles).toContain("#38BDF8");

    runtime.start();
    runtime.pause();
    runtime.resume();
    runtime.destroy();
    expect(children.length).toBe(0);

    const fillsAfterDestroy = fillStyles.length;
    expect(() => runtime.reset()).not.toThrow();
    expect(() => runtime.start()).not.toThrow();
    expect(() =>
      runtime.applySkin({ accentColor: "#FF00FF", bgImage: "", paddleImage: "" }),
    ).not.toThrow();
    expect(fillStyles.length).toBe(fillsAfterDestroy);

    // Direct renderer call without ctx.roundRect
    const renderState = createPingpongRallyState(30);
    const noop = (): void => {};
    const grad = { addColorStop: noop };
    const minimalCtx = {
      save: noop,
      restore: noop,
      clearRect: noop,
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      fillRect: noop,
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      arcTo: noop,
      closePath: noop,
      arc: noop,
      fill: noop,
      stroke: noop,
      setLineDash: noop,
      translate: noop,
      rotate: noop,
      fillText: noop,
      strokeText: noop,
      drawImage: noop,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      font: "",
      textAlign: "center",
      textBaseline: "middle",
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;
    expect(() =>
      renderPingpongRally(minimalCtx, renderState, DEFAULT_PINGPONG_RALLY_SKIN),
    ).not.toThrow();
    destroyPingpongRally(renderState);
  });

  it("reports true px/s Matter.js velocity and keeps trajectories consistent across variable timesteps", () => {
    const finalPositions: Array<{ x: number; y: number; vx: number; vy: number }> =
      [];

    for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.05]) {
      const state = createPingpongRallyState(30);
      startPingpongRally(state);
      state.serveTimer = 0;
      state.ballX = 375;
      state.ballY = 360;
      state.ballVx = -420;
      state.ballVy = 310;
      state.ballSpeed = Math.hypot(state.ballVx, state.ballVy);
      state.ballSpin = 0;

      let elapsed = 0;
      const targetTime = 0.5;
      while (elapsed < targetTime - 1e-6) {
        const stepDt = Math.min(dt, targetTime - elapsed);
        stepPingpongRally(state, stepDt);
        elapsed += stepDt;
      }

      expect(Math.hypot(state.ballVx, state.ballVy)).toBeCloseTo(
        state.ballSpeed,
        0,
      );
      finalPositions.push({
        x: state.ballX,
        y: state.ballY,
        vx: state.ballVx,
        vy: state.ballVy,
      });
      destroyPingpongRally(state);
    }

    const xs = finalPositions.map((p) => p.x);
    const ys = finalPositions.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1.5);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1.5);
  });
});
