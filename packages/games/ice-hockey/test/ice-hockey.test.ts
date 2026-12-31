import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  parseActivityId,
  parsePrizeId,
  type GameEvent,
  type GameRuntimeContext,
} from "@h5-games/contract";
import {
  RINK_BOTTOM,
  RINK_LEFT,
  RINK_RIGHT,
  RINK_TOP,
  createIceHockeyState,
  destroyIceHockey,
  engineParamsSchema,
  iceHockeyManifest,
  iceHockeyModule,
  moveIcePaddle,
  pauseIceHockey,
  resetIceHockey,
  resolveIceHockeyBackdropMode,
  resolveIceHockeySkin,
  resumeIceHockey,
  startIceHockey,
  stepIceHockey,
} from "../src/index.js";

function createFakeMountHarness(
  skin: Record<string, string> = {},
): {
  readonly context: GameRuntimeContext;
  readonly events: GameEvent[];
  readonly fillStyles: unknown[];
  readonly renderCount: () => number;
} {
  const events: GameEvent[] = [];
  const fillStyles: unknown[] = [];
  let clearCount = 0;

  const fakeGrad = { addColorStop: (): void => {} };
  let currentFill: unknown = "";
  let currentStroke = "";
  const ctx = {
    clearRect: (): void => {
      clearCount += 1;
    },
    fillRect: (): void => {
      fillStyles.push(currentFill);
    },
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
    fill: (): void => {
      fillStyles.push(currentFill);
    },
    stroke: (): void => {},
    fillText: (): void => {},
    strokeText: (): void => {},
    drawImage: (): void => {},
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    get fillStyle(): unknown {
      return currentFill;
    },
    set fillStyle(v: unknown) {
      currentFill = v;
    },
    get strokeStyle(): string {
      return currentStroke;
    },
    set strokeStyle(v: string) {
      currentStroke = v;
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
      activityId: parseActivityId("act-ice-hockey"),
      engineId: iceHockeyManifest.engineId,
      title: iceHockeyManifest.name,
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
          prizeId: parsePrizeId("ih-test-none"),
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
    fillStyles,
    renderCount: () => clearCount,
  };
}

describe("ice-hockey L3a physics score engine", () => {
  it("declares heavy manifest, strict params schema, and resolves canonical skin & backdrop", () => {
    expect(iceHockeyManifest.engineId).toBe("ice-hockey");
    expect(iceHockeyManifest.mode).toBe("score");
    expect(iceHockeyManifest.tier).toBe("heavy");
    expect(iceHockeyManifest.logicalWidth).toBe(750);
    expect(iceHockeyManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(
      resolveIceHockeySkin({ themePrimary: "#112233", accentColor: "#FFCC00" }),
    ).toMatchObject({
      themePrimary: "#112233",
      accentColor: "#FFCC00",
    });
    expect(
      resolveIceHockeyBackdropMode(resolveIceHockeySkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveIceHockeyBackdropMode(
        resolveIceHockeySkin({ bgImage: "/assets/bg.jpg" }),
      ),
    ).toBe("transparent");
  });

  it("performs elastic Matter.js collisions against rink walls, player mallet, and AI mallet", () => {
    const s = createIceHockeyState(30);
    try {
      startIceHockey(s);

      // 1. Rink right-wall elastic rebound
      s.puckX = RINK_RIGHT - 55;
      s.puckY = 450;
      s.puckVx = 580;
      s.puckVy = 120;
      let hitWall = false;
      for (let i = 0; i < 25; i += 1) {
        const res = stepIceHockey(s, 1 / 60);
        if (res.wallHit) hitWall = true;
        expect(s.puckX).toBeGreaterThanOrEqual(RINK_LEFT);
        expect(s.puckX).toBeLessThanOrEqual(RINK_RIGHT);
      }
      expect(hitWall).toBe(true);
      expect(s.puckVx).toBeLessThan(0);

      // 2. Player mallet elastic collision rebounds downward puck upward and awards +5
      s.playerX = 375;
      s.playerY = 760;
      s.targetPlayerX = 375;
      s.targetPlayerY = 760;
      s.puckX = 375;
      s.puckY = 665;
      s.puckVx = 40;
      s.puckVy = 520;
      const scoreBeforeHit = s.score;
      let hitPlayer = false;
      for (let i = 0; i < 25; i += 1) {
        const res = stepIceHockey(s, 1 / 60);
        if (res.playerHit) {
          hitPlayer = true;
          break;
        }
      }
      expect(hitPlayer).toBe(true);
      expect(s.puckVy).toBeLessThan(0);
      expect(s.score).toBeGreaterThanOrEqual(scoreBeforeHit + 5);

      // 3. AI mallet elastic block rebounds upward puck downward
      s.aiX = 375;
      s.aiY = 126;
      s.puckX = 375;
      s.puckY = 215;
      s.puckVx = 0;
      s.puckVy = -520;
      let hitAi = false;
      for (let i = 0; i < 25; i += 1) {
        const res = stepIceHockey(s, 1 / 60);
        if (res.aiHit) {
          hitAi = true;
          break;
        }
      }
      expect(hitAi).toBe(true);
      expect(s.puckVy).toBeGreaterThan(0);
    } finally {
      destroyIceHockey(s);
    }
  });

  it("detects top/bottom goals, updates combo, clamps score to [0, 2000], and finishes cleanly", () => {
    const s = createIceHockeyState(4);
    try {
      startIceHockey(s);

      // Place AI off to the side and shoot puck cleanly through top goal mouth
      s.aiX = 600;
      s.aiY = 126;
      s.puckX = 375;
      s.puckY = RINK_TOP + 36;
      s.puckVx = 0;
      s.puckVy = -620;
      let scored = false;
      for (let i = 0; i < 20; i += 1) {
        const res = stepIceHockey(s, 1 / 60);
        if (res.scoredGoal) {
          scored = true;
          break;
        }
      }
      expect(scored).toBe(true);
      expect(s.goalsScored).toBe(1);
      expect(s.combo).toBe(1);
      expect(s.score).toBe(25);
      expect(Math.abs(s.puckY - 450)).toBeLessThan(10);
      expect(s.puckVy).toBeGreaterThan(0);

      // Concede bottom goal -> resets combo to 0
      s.playerX = 160;
      s.targetPlayerX = 160;
      s.puckX = 375;
      s.puckY = RINK_BOTTOM - 32;
      s.puckVx = 0;
      s.puckVy = 620;
      let conceded = false;
      for (let i = 0; i < 20; i += 1) {
        const res = stepIceHockey(s, 1 / 60);
        if (res.concededGoal) {
          conceded = true;
          break;
        }
      }
      expect(conceded).toBe(true);
      expect(s.goalsConceded).toBe(1);
      expect(s.combo).toBe(0);

      // Clamp score ceiling at 2000
      s.score = 1992;
      s.aiX = 600;
      s.puckX = 375;
      s.puckY = RINK_TOP + 30;
      s.puckVx = 0;
      s.puckVy = -620;
      for (let i = 0; i < 20; i += 1) {
        const res = stepIceHockey(s, 1 / 60);
        if (res.scoredGoal) break;
      }
      expect(s.score).toBe(2000);

      // Advance until duration end
      for (let i = 0; i < 120; i += 1) {
        stepIceHockey(s, 0.05);
        if (s.phase === "ended") break;
      }
      expect(s.phase).toBe("ended");
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(2000);
    } finally {
      destroyIceHockey(s);
    }
  });

  it("preserves deterministic px/s puck physics across variable timestep partitioning", () => {
    const finalXs: number[] = [];
    const finalYs: number[] = [];

    for (const stepSec of [0.002, 0.005, 0.0166, 1 / 60, 0.05]) {
      const s = createIceHockeyState(30);
      startIceHockey(s);
      s.puckX = 300;
      s.puckY = 520;
      s.puckVx = 420;
      s.puckVy = -340;
      let elapsed = 0;
      while (elapsed < 0.7) {
        const dt = Math.min(stepSec, 0.7 - elapsed);
        stepIceHockey(s, dt);
        elapsed += dt;
      }
      finalXs.push(s.puckX);
      finalYs.push(s.puckY);
      destroyIceHockey(s);
    }

    expect(Math.max(...finalXs) - Math.min(...finalXs)).toBeLessThan(1);
    expect(Math.max(...finalYs) - Math.min(...finalYs)).toBeLessThan(1);
  });

  it("ignores input/scoring while paused, guards reset after destroy, and hot-reloads skin via mount", async () => {
    const s = createIceHockeyState(10);
    startIceHockey(s);
    pauseIceHockey(s);
    expect(moveIcePaddle(s, 200, 620)).toBe(false);
    const pausedRes = stepIceHockey(s, 0.5);
    expect(pausedRes.scoreDelta).toBe(0);
    expect(s.elapsedSec).toBe(0);

    resumeIceHockey(s);
    expect(moveIcePaddle(s, 240, 660)).toBe(true);
    stepIceHockey(s, 0.1);
    expect(s.elapsedSec).toBeGreaterThan(0);

    // Destroy -> reset/start/move/step become strict no-ops
    const elapsedBeforeDestroy = s.elapsedSec;
    destroyIceHockey(s);
    resetIceHockey(s);
    startIceHockey(s);
    expect(moveIcePaddle(s, 500, 600)).toBe(false);
    expect(stepIceHockey(s, 0.2).scoreDelta).toBe(0);
    expect(s.destroyed).toBe(true);
    expect(s.elapsedSec).toBe(elapsedBeforeDestroy);

    // Mount runtime: applySkin hot-reload + reset-after-destroy no-op
    const harness = createFakeMountHarness({ accentColor: "#FDE047" });
    const runtime = await iceHockeyModule.mount(harness.context);
    runtime.start();
    const beforeApply = harness.renderCount();
    runtime.applySkin({
      themePrimary: "#22C55E",
      accentColor: "#F97316",
      themeBgTop: "#14532D",
      themeBgBottom: "#052E16",
      bgImage: "",
    });
    expect(harness.renderCount()).toBeGreaterThan(beforeApply);
    expect(harness.fillStyles).toContain("#F97316");

    runtime.pause();
    runtime.resume();
    runtime.destroy();
    const afterDestroyRenders = harness.renderCount();
    runtime.reset();
    runtime.applySkin({ accentColor: "#998877" });
    runtime.start();
    expect(harness.renderCount()).toBe(afterDestroyRenders);

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
