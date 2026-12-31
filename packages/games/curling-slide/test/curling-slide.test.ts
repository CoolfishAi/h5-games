import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  CurlingSlideSimulation,
  DEFAULT_CURLING_SLIDE_SKIN,
  MAX_RESTING_STONES,
  curlingSlideManifest,
  curlingSlideModule,
  engineParamsSchema,
  resolveCurlingSlideSkin,
} from "../src/index.js";

function createMockCanvasRuntimeHost() {
  const strokeStyles: string[] = [];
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
    fill: vi.fn(),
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
    lineCap: "butt",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
  };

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
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };

  const container = {
    style: { position: "relative" },
    clientWidth: 375,
    clientHeight: 450,
    textContent: "",
    ownerDocument: {
      defaultView: {
        devicePixelRatio: 1,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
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
    activityId: "act-curling-slide",
    engineId: "curling-slide",
    title: "冰壶精准推",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_CURLING_SLIDE_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: 35,
      rulesText: ["规则"],
    },
    share: {
      title: "冰壶精准推",
      description: "测试",
      imageUrl: "/assets/saas/cover-curling-slide.jpg",
    },
    prizes: [
      {
        prizeId: "cs2-miss-1",
        kind: "none",
        name: "谢谢参与",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  });

  return { container, snapshot, strokeStyles };
}

describe("curling-slide canvas score engine", () => {
  it("declares standard score manifest, strict params schema, and canonical skin", () => {
    expect(curlingSlideManifest.engineId).toBe("curling-slide");
    expect(curlingSlideManifest.mode).toBe("score");
    expect(curlingSlideManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);
    expect(resolveCurlingSlideSkin({ themePrimary: "#0369A1" }).themePrimary).toBe(
      "#0369A1",
    );
    expect(resolveCurlingSlideSkin({ stoneImage: "" }).stoneImage).toBe("");
    expect(resolveCurlingSlideSkin({}).stoneImage).toBe(
      DEFAULT_CURLING_SLIDE_SKIN.stoneImage,
    );
  });

  it("scores bullseye (+40), reduces friction while sweeping, and builds streak multiplier", () => {
    // Compare unswept short throw vs swept short throw
    const simNoSweep = new CurlingSlideSimulation(35);
    simNoSweep.start();
    simNoSweep.releaseLaunch(0.22, 0);
    for (let i = 0; i < 160; i += 1) {
      simNoSweep.step(1 / 60);
      if (simNoSweep.turnState !== "sliding") break;
    }
    const unsweptY = simNoSweep.restingStones[0]!.y;

    const simSwept = new CurlingSlideSimulation(35);
    simSwept.start();
    simSwept.releaseLaunch(0.22, 0);
    for (let i = 0; i < 220; i += 1) {
      if (i < 75 && i % 6 === 0) simSwept.sweepIce();
      simSwept.step(1 / 60);
      if (simSwept.turnState !== "sliding") break;
    }
    const sweptY = simSwept.restingStones[0]!.y;
    // Sweeping glides noticeably farther up the ice (smaller y) into the target house
    expect(sweptY).toBeLessThan(unsweptY - 120);

    // Bullseye precision throw (+40) followed by streak throw (+40/+25/+12 + 5 combo bonus)
    const sim = new CurlingSlideSimulation(35);
    sim.start();
    expect(sim.releaseLaunch(0.54, 0)).toBe(true);
    let scoredRing: string | null = null;
    for (let i = 0; i < 160; i += 1) {
      const res = sim.step(1 / 60);
      if (res.ringResult) {
        scoredRing = res.ringResult;
        break;
      }
    }
    expect(scoredRing).toBe("bullseye");
    expect(sim.score).toBe(40);
    expect(sim.combo).toBe(1);

    // Wait for next stone ready, then throw slightly angled into inner ring to test streak bonus
    for (let w = 0; w < 20 && sim.turnState !== "ready"; w += 1) {
      sim.step(0.05);
    }
    expect(sim.releaseLaunch(0.54, 65)).toBe(true);
    let secondRing: string | null = null;
    for (let i = 0; i < 160; i += 1) {
      const res = sim.step(1 / 60);
      if (res.ringResult) {
        secondRing = res.ringResult;
        break;
      }
    }
    expect(secondRing).not.toBe("miss");
    expect(sim.combo).toBe(2);
    expect(sim.score).toBeGreaterThanOrEqual(57);
  });

  it("excludes paused wall time, caps resting stones per end, and resets cleanly", () => {
    const sim = new CurlingSlideSimulation(35);
    sim.start();
    sim.beginCharge();
    sim.step(0.05);
    const pausedAt = sim.elapsedSec;
    sim.pause();
    expect(sim.releaseLaunch()).toBe(false);
    for (let i = 0; i < 20; i += 1) {
      sim.step(0.05);
    }
    expect(sim.elapsedSec).toBe(pausedAt);
    sim.resume();

    // Throw 5 consecutive stones to trigger end clear cap
    for (let throwIdx = 0; throwIdx < MAX_RESTING_STONES + 1; throwIdx += 1) {
      for (let wait = 0; wait < 20 && sim.turnState !== "ready"; wait += 1) {
        sim.step(0.05);
      }
      expect(sim.turnState).toBe("ready");
      expect(sim.releaseLaunch(0.5, (throwIdx - 2) * 35)).toBe(true);
      for (let i = 0; i < 160; i += 1) {
        const res = sim.step(1 / 60);
        if (res.ringResult !== null) break;
      }
      expect(sim.restingStones.length).toBeLessThanOrEqual(MAX_RESTING_STONES);
    }

    sim.reset();
    expect(sim.phase).toBe("idle");
    expect(sim.score).toBe(0);
    expect(sim.restingStones.length).toBe(0);
  });

  it("updates canvas visuals on applySkin() and emits nothing after destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles } = createMockCanvasRuntimeHost();
      const events: GameEvent[] = [];
      const runtime = curlingSlideModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as ReturnType<typeof curlingSlideModule.mount> & {
        start(): void;
        pause(): void;
        resume(): void;
        applySkin(s: Readonly<Record<string, string>>): void;
        destroy(): void;
      };

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_CURLING_SLIDE_SKIN,
        themePrimary: "#06B6D4",
        accentColor: "#FB7185",
      });
      expect(strokeStyles).toContain("#06B6D4");
      expect(strokeStyles).toContain("#FB7185");

      runtime.start();
      vi.advanceTimersByTime(150);
      runtime.pause();
      const pausedLen = events.length;
      vi.advanceTimersByTime(2500);
      expect(events.length).toBe(pausedLen);

      runtime.destroy();
      const destroyedLen = events.length;
      runtime.start();
      runtime.resume();
      runtime.applySkin({ themePrimary: "#000000" });
      vi.advanceTimersByTime(2000);
      expect(events.length).toBe(destroyedLen);
    } finally {
      vi.useRealTimers();
    }
  });
});
