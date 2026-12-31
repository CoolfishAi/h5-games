import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  CoinPusherSimulation,
  DEFAULT_COIN_PUSHER_SKIN,
  MAX_ACTIVE_COINS,
  MAX_TOTAL_BODIES,
  TRAY_WIN_Y,
  coinPusherManifest,
  coinPusherModule,
  engineParamsSchema,
  resolveCoinPusherSkin,
} from "../src/index.js";

function createMockCanvasRuntimeHost() {
  const strokeStyles: string[] = [];
  const fillStyles: string[] = [];
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    fill: vi.fn(() => {
      fillStyles.push(String(ctx.fillStyle));
    }),
    stroke: vi.fn(() => {
      strokeStyles.push(String(ctx.strokeStyle));
    }),
    translate: vi.fn(),
    rotate: vi.fn(),
    setTransform: vi.fn(),
    setLineDash: vi.fn(),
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

  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const canvas = {
    style: { cssText: "", cursor: "", width: "", height: "" },
    width: 750,
    height: 900,
    parentElement: null as unknown,
    setAttribute: vi.fn(),
    getContext: vi.fn(() => ctx),
    getBoundingClientRect: vi.fn(() => ({
      left: 0,
      top: 0,
      width: 375,
      height: 450,
    })),
    addEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (...args: unknown[]) => void) => {
      listeners.get(type)?.delete(fn);
    }),
  };

  const win = {
    devicePixelRatio: 1,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };

  const container = {
    style: { position: "relative" },
    clientWidth: 375,
    clientHeight: 450,
    textContent: "",
    ownerDocument: {
      defaultView: win,
      createElement: vi.fn(() => canvas),
    },
    getBoundingClientRect: vi.fn(() => ({
      left: 0,
      top: 0,
      width: 375,
      height: 450,
    })),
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
    activityId: "act-coin-pusher",
    engineId: "coin-pusher",
    title: "霓虹推币机",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_COIN_PUSHER_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: 35,
      rulesText: ["规则"],
    },
    share: {
      title: "霓虹推币机",
      description: "测试",
      imageUrl: "/assets/saas/cover-coin-pusher.jpg",
    },
    prizes: [
      {
        prizeId: "cp3-miss-1",
        kind: "none",
        name: "谢谢参与",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  });

  return { container, snapshot, strokeStyles, fillStyles };
}

describe("coin-pusher heavy physics engine", () => {
  it("declares heavy score manifest, strict params schema, and resolves canonical skin", () => {
    expect(coinPusherManifest.engineId).toBe("coin-pusher");
    expect(coinPusherManifest.mode).toBe("score");
    expect(coinPusherManifest.tier).toBe("heavy");
    expect(coinPusherManifest.logicalWidth).toBe(750);
    expect(coinPusherManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveCoinPusherSkin({ themePrimary: "#F59E0B" }).themePrimary).toBe(
      "#F59E0B",
    );
    expect(resolveCoinPusherSkin({ coinImage: "" }).coinImage).toBe("");
    expect(resolveCoinPusherSkin({}).coinImage).toBe(
      DEFAULT_COIN_PUSHER_SKIN.coinImage,
    );
  });

  it("oscillates Matter.js pusher bar, enforces cooldown & body cap <= 42, and scores pushed coins with combo", () => {
    const sim = new CoinPusherSimulation(35, () => 0.05);
    try {
      sim.start();
      const initialBodies = sim.getTotalBodyCount();
      expect(initialBodies).toBeLessThanOrEqual(MAX_TOTAL_BODIES);
      expect(sim.dropCoin(375, "star")).toBe(true);
      // Cooldown prevents immediate second drop
      expect(sim.dropCoin(375, "gold")).toBe(false);

      // Repeatedly drop coins and step physics so coins cascade over front edge
      let totalScored = 0;
      let hadCollision = false;
      for (let i = 0; i < 420; i += 1) {
        if (i % 18 === 0) {
          sim.dropCoin(220 + ((i * 37) % 310));
        }
        const res = sim.step(1 / 60);
        totalScored += res.scoredCoins;
        if (res.collided) hadCollision = true;
        expect(sim.coins.length).toBeLessThanOrEqual(MAX_ACTIVE_COINS);
        expect(sim.getTotalBodyCount()).toBeLessThanOrEqual(MAX_TOTAL_BODIES);
      }

      expect(hadCollision).toBe(true);
      expect(totalScored).toBeGreaterThanOrEqual(2);
      expect(sim.score).toBeGreaterThanOrEqual(20);
      expect(sim.coins.every((c) => c.y < TRAY_WIN_Y)).toBe(true);
    } finally {
      sim.destroy();
    }
  });

  it("excludes paused time cleanly and resets physics bodies without leaking", () => {
    const sim = new CoinPusherSimulation(10, () => 0.5);
    try {
      sim.start();
      sim.step(0.05);
      const beforePauseElapsed = sim.elapsedSec;
      const beforePausePusherY = sim.pusherFrontY;

      sim.pause();
      expect(sim.dropCoin(375)).toBe(false);
      for (let i = 0; i < 20; i += 1) {
        const res = sim.step(0.05);
        expect(res.scoreDelta).toBe(0);
        expect(res.ended).toBe(false);
      }
      expect(sim.elapsedSec).toBe(beforePauseElapsed);
      expect(sim.pusherFrontY).toBe(beforePausePusherY);

      sim.resume();
      sim.step(0.05);
      expect(sim.elapsedSec).toBeGreaterThan(beforePauseElapsed);

      const baseCount = sim.getTotalBodyCount();
      sim.reset();
      expect(sim.phase).toBe("idle");
      expect(sim.score).toBe(0);
      expect(sim.elapsedSec).toBe(0);
      expect(sim.getTotalBodyCount()).toBeLessThanOrEqual(baseCount);
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("updates canvas visuals on applySkin() and emits zero events after destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles } = createMockCanvasRuntimeHost();
      const events: GameEvent[] = [];
      const runtime = coinPusherModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as ReturnType<typeof coinPusherModule.mount> & {
        start(): void;
        pause(): void;
        resume(): void;
        reset(): void;
        applySkin(s: Readonly<Record<string, string>>): void;
        destroy(): void;
      };

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_COIN_PUSHER_SKIN,
        themePrimary: "#14B8A6",
        accentColor: "#F472B6",
      });
      expect(strokeStyles).toContain("#14B8A6");
      expect(strokeStyles).toContain("#F472B6");

      runtime.start();
      vi.advanceTimersByTime(150);
      runtime.pause();
      const eventsWhilePausedStart = events.length;
      vi.advanceTimersByTime(3000);
      expect(events.length).toBe(eventsWhilePausedStart);

      runtime.destroy();
      const eventsAfterDestroy = events.length;
      runtime.start();
      runtime.resume();
      runtime.applySkin({ themePrimary: "#000000" });
      vi.advanceTimersByTime(2000);
      expect(events.length).toBe(eventsAfterDestroy);
    } finally {
      vi.useRealTimers();
    }
  });
});
