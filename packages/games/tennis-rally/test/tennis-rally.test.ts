import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent, type GameRuntime } from "@h5-games/contract";
import {
  COURT_LEFT,
  COURT_RIGHT,
  DEFAULT_TENNIS_RALLY_SKIN,
  PLAYER_HALF_W,
  TennisRallySimulation,
  engineParamsSchema,
  resolveTennisRallySkin,
  tennisRallyManifest,
  tennisRallyModule,
} from "../src/index.js";

function createMockHost() {
  const strokeStyles: string[] = [];
  const fillStyles: string[] = [];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    fill: vi.fn(() => fillStyles.push(String(ctx.fillStyle))),
    stroke: vi.fn(() => strokeStyles.push(String(ctx.strokeStyle))),
    translate: vi.fn(),
    rotate: vi.fn(),
    setTransform: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
  };

  const canvasListeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const winListeners = new Map<string, Set<(...args: unknown[]) => void>>();

  const canvas = {
    style: { cssText: "", cursor: "", width: "", height: "" },
    width: 750,
    height: 900,
    parentElement: null as unknown,
    setAttribute: vi.fn(),
    getContext: vi.fn(() => ctx),
    getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 375, height: 450 })),
    addEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      canvasListeners.get(type)?.delete(fn);
    }),
  };

  const win = {
    devicePixelRatio: 1,
    addEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      winListeners.get(type)?.delete(fn);
    }),
  };

  const container = {
    style: { position: "relative" },
    clientWidth: 375,
    clientHeight: 450,
    textContent: "",
    ownerDocument: { defaultView: win, createElement: vi.fn(() => canvas) },
    getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 375, height: 450 })),
    appendChild: vi.fn((child: typeof canvas) => {
      child.parentElement = container;
      return child;
    }),
    removeChild: vi.fn((child: typeof canvas) => {
      child.parentElement = null;
      return child;
    }),
  };

  const snapshot = ActivitySnapshotSchema.parse({
    activityId: "act-tennis-rally",
    engineId: "tennis-rally",
    title: "霓虹网球",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_TENNIS_RALLY_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 55,
      gameDurationSec: 30,
      rulesText: ["规则"],
    },
    share: {
      title: "霓虹网球",
      description: "测试",
      imageUrl: "/assets/saas/cover-tennis-rally.jpg",
    },
    prizes: [
      {
        prizeId: "tr5-miss-1",
        kind: "none",
        name: "谢谢参与",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  });

  return { container, snapshot, strokeStyles, canvasListeners, winListeners };
}

describe("tennis-rally L2 Canvas 2D engine", () => {
  it("declares standard score manifest, strict params schema, and canonical skin tokens", () => {
    expect(tennisRallyManifest.engineId).toBe("tennis-rally");
    expect(tennisRallyManifest.mode).toBe("score");
    expect(tennisRallyManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);
    expect(resolveTennisRallySkin({ themePrimary: "#22C55E" }).themePrimary).toBe("#22C55E");
    expect(resolveTennisRallySkin({ propImage: "" }).propImage).toBe("");
    expect(resolveTennisRallySkin({}).propImage).toBe(DEFAULT_TENNIS_RALLY_SKIN.propImage);
  });

  it("clamps racket X, scores sweet-spot smash returns and rallies, and resets combo on miss", () => {
    const sim = new TennisRallySimulation(30, () => 0.5);
    try {
      sim.start();
      sim.setPlayerX(-999);
      expect(sim.playerX).toBeGreaterThanOrEqual(COURT_LEFT + PLAYER_HALF_W);
      sim.setPlayerX(9999);
      expect(sim.playerX).toBeLessThanOrEqual(COURT_RIGHT - PLAYER_HALF_W);

      let smashes = 0;
      for (let i = 0; i < 240; i += 1) {
        // Align racket slightly offset to angle ball toward corners and swing on approach
        sim.setPlayerX(sim.ballX + 18);
        if (sim.ballVy > 0 && sim.ballY > 680) {
          sim.triggerSwing();
        }
        const res = sim.step(1 / 60);
        if (res.hitKind === "smash") smashes += 1;
      }

      expect(smashes).toBeGreaterThanOrEqual(1);
      expect(sim.score).toBeGreaterThanOrEqual(20);
      expect(sim.combo).toBeGreaterThanOrEqual(1);

      // Force miss to verify combo reset
      sim.setPlayerX(COURT_LEFT + PLAYER_HALF_W + 4);
      sim.ballInPlay = true;
      sim.ballX = COURT_RIGHT - 40;
      sim.ballY = 785;
      sim.ballVx = 0;
      sim.ballVy = 600;
      let missed = false;
      for (let i = 0; i < 15; i += 1) {
        const res = sim.step(1 / 60);
        if (res.missed) missed = true;
      }
      expect(missed).toBe(true);
      expect(sim.combo).toBe(0);
    } finally {
      sim.destroy();
    }
  });

  it("updates canvas visuals on applySkin(), resets drag/keys on blur/pointercancel, and cleans up on destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles, canvasListeners, winListeners } = createMockHost();
      const events: GameEvent[] = [];
      const runtime = tennisRallyModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as GameRuntime;

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_TENNIS_RALLY_SKIN,
        themePrimary: "#06B6D4",
        accentColor: "#FDE047",
      });
      expect(strokeStyles).toContain("#06B6D4");
      expect(strokeStyles).toContain("#FDE047");

      runtime.start();
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({ pointerId: 3, clientX: 200, clientY: 360 });
      }
      for (const fn of canvasListeners.get("pointercancel") ?? []) {
        fn({ pointerId: 3, clientX: 200, clientY: 360 });
      }
      for (const fn of winListeners.get("blur") ?? []) {
        fn();
      }

      vi.advanceTimersByTime(150);
      runtime.destroy();
      expect(winListeners.get("blur")?.size ?? 0).toBe(0);
      const countAfterDestroy = events.length;
      runtime.start();
      runtime.applySkin({ themePrimary: "#000000" });
      vi.advanceTimersByTime(2000);
      expect(events.length).toBe(countAfterDestroy);
    } finally {
      vi.useRealTimers();
    }
  });
});
