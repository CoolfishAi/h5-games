import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseActivityId,
  parsePrizeId,
  type GameRuntimeContext,
} from "@h5-games/contract";
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  DEFAULT_BUBBLE_SHOOTER_SKIN,
  FLOOR_Y,
  LAUNCHER_X,
  SHOT_SPEED,
  aimBubbleAt,
  bubbleShooterManifest,
  bubbleShooterModule,
  cellPos,
  createBubbleShooterState,
  destroyBubbleShooter,
  engineParamsSchema,
  fireBubble,
  isBubbleShooterDestroyed,
  pauseBubbleShooter,
  renderBubbleShooter,
  resetBubbleShooter,
  resolveBubbleShooterSkin,
  resumeBubbleShooter,
  startBubbleShooter,
  stepBubbleShooter,
} from "../src/index.js";

function createMockCanvas2D(): {
  readonly ctx: CanvasRenderingContext2D;
  readonly fillStyles: string[];
  readonly strokeStyles: string[];
} {
  const fillStyles: string[] = [];
  const strokeStyles: string[] = [];
  const noop = (): void => {};
  const grad = { addColorStop: noop };
  let currentFill = "";
  let currentStroke = "";

  const mock = {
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
    arcTo: noop,
    closePath: noop,
    arc: noop,
    fill: () => {
      fillStyles.push(currentFill);
    },
    stroke: () => {
      strokeStyles.push(currentStroke);
    },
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

  return {
    ctx: mock as unknown as CanvasRenderingContext2D,
    fillStyles,
    strokeStyles,
  };
}

function createFakeRuntimeContext(
  initialSkin: Readonly<Record<string, string>> = {},
): {
  readonly context: GameRuntimeContext;
  readonly strokeStyles: string[];
  readonly children: unknown[];
} {
  const { ctx, strokeStyles } = createMockCanvas2D();
  const children: unknown[] = [];

  const fakeCanvas = {
    style: { cssText: "", cursor: "" },
    width: 750,
    height: 900,
    parentElement: null as unknown,
    setAttribute: () => {},
    getContext: () => ctx,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 450,
      right: 375,
      bottom: 450,
    }),
    addEventListener: () => {},
    removeEventListener: () => {},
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
        addEventListener: () => {},
        removeEventListener: () => {},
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
      activityId: parseActivityId("act-bubble-shooter"),
      engineId: bubbleShooterManifest.engineId,
      title: "Bubble Shooter Test",
      subtitle: "",
      status: "active",
      startsAt: "2026-01-01T00:00:00Z",
      endsAt: "2028-01-01T00:00:00Z",
      skin: initialSkin,
      rules: {
        maxPlaysPerDay: 5,
        minScoreToDraw: 60,
        gameDurationSec: 35,
        rulesText: [],
      },
      share: { title: "", description: "", imageUrl: "" },
      prizes: [
        {
          prizeId: parsePrizeId("p-miss"),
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
    emit: () => {},
  };

  return { context, strokeStyles, children };
}

describe("@h5-games/game-bubble-shooter", () => {
  it("declares heavy score manifest, strict params schema, and resolves canonical skin", () => {
    expect(bubbleShooterManifest.engineId).toBe("bubble-shooter");
    expect(bubbleShooterManifest.mode).toBe("score");
    expect(bubbleShooterManifest.tier).toBe("heavy");
    expect(bubbleShooterManifest.logicalWidth).toBe(750);
    expect(bubbleShooterManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(
      resolveBubbleShooterSkin({ themePrimary: "#112233" }).themePrimary,
    ).toBe("#112233");
    expect(resolveBubbleShooterSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveBubbleShooterSkin({}).bgImage).toBe(
      DEFAULT_BUBBLE_SHOOTER_SKIN.bgImage,
    );

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("rebounds bank shots off Matter.js side walls, preserves speed, and snaps on grid impact", () => {
    const state = createBubbleShooterState(35);
    try {
      startBubbleShooter(state);
      // Place two bubbles at top row far to the right so bank shot bounces off left wall first
      state.cells = [
        { col: 5, row: 0, colorIdx: 0 },
        { col: 6, row: 0, colorIdx: 0 },
      ];
      state.currentColor = 0;

      // Aim strongly toward the left wall
      expect(fireBubble(state, ARENA_LEFT - 120, 620)).toBe(true);
      expect(state.shot).not.toBeNull();
      expect(state.shot!.vx).toBeLessThan(0);

      let bounced = false;
      for (let i = 0; i < 60; i += 1) {
        const res = stepBubbleShooter(state, 1 / 60);
        if (res.wallBounced) {
          bounced = true;
          break;
        }
      }
      expect(bounced).toBe(true);
      expect(state.shot).not.toBeNull();
      expect(state.shot!.vx).toBeGreaterThan(0);
      expect(state.shot!.wallBounces).toBeGreaterThanOrEqual(1);
      expect(state.shot!.x).toBeGreaterThanOrEqual(ARENA_LEFT);
      expect(state.shot!.x).toBeLessThanOrEqual(ARENA_RIGHT);
      expect(Math.hypot(state.shot!.vx, state.shot!.vy)).toBeCloseTo(
        SHOT_SPEED,
        -1,
      );
    } finally {
      destroyBubbleShooter(state);
    }
  });

  it("pops 3+ matched clusters via Matter.js grid collision and drops detached clusters under gravity", () => {
    const state = createBubbleShooterState(35);
    try {
      startBubbleShooter(state);
      // Anchor unrelated bubbles on cols 0..1 (far left) so board won't auto-refill,
      // leave col 2 row 0 empty so (2,1) & (2,2) are supported ONLY by the red bridge (3,0)-(4,0).
      state.cells = [
        { col: 0, row: 0, colorIdx: 2 },
        { col: 1, row: 0, colorIdx: 3 },
        { col: 0, row: 1, colorIdx: 2 },
        { col: 0, row: 2, colorIdx: 4 },
        { col: 6, row: 0, colorIdx: 3 },
        { col: 7, row: 0, colorIdx: 4 },
        // Red bridge holding detached blue cluster below
        { col: 3, row: 0, colorIdx: 0 },
        { col: 4, row: 0, colorIdx: 0 },
        { col: 2, row: 1, colorIdx: 1 },
        { col: 2, row: 2, colorIdx: 1 },
      ];
      state.currentColor = 0;

      // Aim directly at (4, 0) with an unobstructed line of sight from the launcher
      const target = cellPos(4, 0);
      expect(fireBubble(state, target.x, target.y)).toBe(true);

      let poppedTotal = 0;
      let droppedTotal = 0;
      let scoreGain = 0;
      for (let i = 0; i < 80; i += 1) {
        const res = stepBubbleShooter(state, 1 / 60);
        poppedTotal += res.poppedCount;
        droppedTotal += res.droppedCount;
        scoreGain += res.scoreDelta;
        if (res.snapped) break;
      }

      expect(poppedTotal).toBe(3);
      expect(droppedTotal).toBe(2);
      expect(scoreGain).toBe(3 * 10 + 2 * 15);
      expect(state.falling.length).toBe(2);

      // Step gravity physics and verify detached bubbles fall downward and burst at floor
      const initialYs = state.falling.map((f) => f.y);
      let floorBursts = 0;
      for (let i = 0; i < 20; i += 1) {
        stepBubbleShooter(state, 1 / 60);
      }
      expect(state.falling.length).toBeGreaterThan(0);
      expect(state.falling[0]!.y).toBeGreaterThan(initialYs[0]! + 15);

      for (let i = 0; i < 120; i += 1) {
        const res = stepBubbleShooter(state, 1 / 60);
        for (const pt of res.burstPoints) {
          if (pt.y >= FLOOR_Y - 40) floorBursts += 1;
        }
        if (state.falling.length === 0) break;
      }
      expect(state.falling.length).toBe(0);
      expect(floorBursts).toBeGreaterThanOrEqual(2);
    } finally {
      destroyBubbleShooter(state);
    }
  });

  it("ignores input and scoring while paused, resumes cleanly, and clamps score <= 2000", () => {
    const state = createBubbleShooterState(2);
    try {
      startBubbleShooter(state);
      pauseBubbleShooter(state);
      expect(state.phase).toBe("paused");
      expect(fireBubble(state, LAUNCHER_X, 200)).toBe(false);
      const pausedStep = stepBubbleShooter(state, 0.5);
      expect(pausedStep.scoreDelta).toBe(0);
      expect(state.elapsedSec).toBe(0);

      resumeBubbleShooter(state);
      expect(state.phase).toBe("playing");
      state.score = 1995;
      state.cells = [
        { col: 3, row: 0, colorIdx: 0 },
        { col: 4, row: 0, colorIdx: 0 },
      ];
      state.currentColor = 0;
      expect(fireBubble(state, cellPos(3, 0).x, cellPos(3, 0).y)).toBe(true);

      for (let i = 0; i < 160; i += 1) {
        stepBubbleShooter(state, 1 / 40);
        if (state.phase === "ended") break;
      }
      expect(state.phase).toBe("ended");
      expect(state.score).toBe(2000);
    } finally {
      destroyBubbleShooter(state);
    }
  });

  it("guards reset after destroy and hot-reloads skin via mounted module runtime", async () => {
    const state = createBubbleShooterState(35);
    startBubbleShooter(state);
    destroyBubbleShooter(state);
    destroyBubbleShooter(state);
    expect(isBubbleShooterDestroyed(state)).toBe(true);
    state.score = 42;
    resetBubbleShooter(state);
    expect(state.score).toBe(42);
    expect(fireBubble(state, 375, 200)).toBe(false);
    expect(stepBubbleShooter(state, 0.1).scoreDelta).toBe(0);

    // Mounted module runtime lifecycle & applySkin hot-reload
    const { context, strokeStyles, children } = createFakeRuntimeContext({
      themePrimary: "#0EA5E9",
      accentColor: "#FDE047",
      bgImage: "",
    });
    const runtime = await bubbleShooterModule.mount(context);
    expect(children.length).toBe(1);

    runtime.applySkin({
      themePrimary: "#EC4899",
      accentColor: "#22D3EE",
      bgImage: "",
    });
    expect(strokeStyles).toContain("#EC4899");
    expect(strokeStyles).toContain("#22D3EE");

    runtime.start();
    runtime.pause();
    runtime.resume();
    runtime.destroy();
    expect(children.length).toBe(0);

    // Reset/start/applySkin after destroy must be strict no-ops
    const strokeCountAfterDestroy = strokeStyles.length;
    expect(() => runtime.reset()).not.toThrow();
    expect(() => runtime.start()).not.toThrow();
    expect(() =>
      runtime.applySkin({ themePrimary: "#00FF00", bgImage: "" }),
    ).not.toThrow();
    expect(strokeStyles.length).toBe(strokeCountAfterDestroy);
    expect(children.length).toBe(0);

    // Direct renderer call works without ctx.roundRect
    const renderState = createBubbleShooterState(35);
    const { ctx } = createMockCanvas2D();
    expect(() =>
      renderBubbleShooter(ctx, renderState, DEFAULT_BUBBLE_SHOOTER_SKIN),
    ).not.toThrow();
    destroyBubbleShooter(renderState);
  });

  it("maintains identical px/s velocity and bank-shot trajectory across variable timesteps", () => {
    const finalPositions: Array<{ x: number; y: number; vx: number; vy: number }> =
      [];

    for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.05]) {
      const state = createBubbleShooterState(35);
      startBubbleShooter(state);
      // Keep board empty so we compare pure bank-shot flight over 0.4s
      state.cells = [{ col: 7, row: 0, colorIdx: 4 }];
      aimBubbleAt(state, ARENA_LEFT - 140, 600);
      expect(fireBubble(state)).toBe(true);

      let elapsed = 0;
      const targetTime = 0.4;
      while (elapsed < targetTime - 1e-6) {
        const stepDt = Math.min(dt, targetTime - elapsed);
        stepBubbleShooter(state, stepDt);
        elapsed += stepDt;
      }

      expect(state.shot).not.toBeNull();
      expect(Math.hypot(state.shot!.vx, state.shot!.vy)).toBeCloseTo(
        SHOT_SPEED,
        0,
      );
      finalPositions.push({
        x: state.shot!.x,
        y: state.shot!.y,
        vx: state.shot!.vx,
        vy: state.shot!.vy,
      });
      destroyBubbleShooter(state);
    }

    const xs = finalPositions.map((p) => p.x);
    const ys = finalPositions.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1.5);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1.5);
  });
});
