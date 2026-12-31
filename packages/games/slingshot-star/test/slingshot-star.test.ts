import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_SLINGSHOT_STAR_SKIN,
  MAX_ACTIVE_ORBS,
  SLING_ANCHOR_X,
  SLING_ANCHOR_Y,
  SlingshotStarSimulation,
  engineParamsSchema,
  resolveSlingshotStarSkin,
  slingshotStarManifest,
  slingshotStarModule,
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
    lineJoin: "miter",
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
    activityId: "act-slingshot-star",
    engineId: "slingshot-star",
    title: "星际弹弓炮",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_SLINGSHOT_STAR_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: 35,
      rulesText: ["规则"],
    },
    share: {
      title: "星际弹弓炮",
      description: "测试",
      imageUrl: "/assets/saas/cover-slingshot-star.jpg",
    },
    prizes: [
      {
        prizeId: "ss3-miss-1",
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

describe("slingshot-star heavy physics engine", () => {
  it("declares heavy score manifest, strict params schema, and resolves canonical skin", () => {
    expect(slingshotStarManifest.engineId).toBe("slingshot-star");
    expect(slingshotStarManifest.mode).toBe("score");
    expect(slingshotStarManifest.tier).toBe("heavy");
    expect(slingshotStarManifest.logicalWidth).toBe(750);
    expect(slingshotStarManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveSlingshotStarSkin({ themePrimary: "#8B5CF6" }).themePrimary).toBe(
      "#8B5CF6",
    );
    expect(resolveSlingshotStarSkin({ propImage: "" }).propImage).toBe("");
    expect(resolveSlingshotStarSkin({}).propImage).toBe(
      DEFAULT_SLINGSHOT_STAR_SKIN.propImage,
    );
  });

  it("launches Matter.js plasma orbs, shatters crystal towers, collects star cores, and clears waves", () => {
    const sim = new SlingshotStarSimulation(35);
    try {
      sim.start();
      // Drag-and-release slingshot launch
      sim.beginAim(SLING_ANCHOR_X - 85, SLING_ANCHOR_Y + 55);
      expect(sim.releaseLaunch()).toBe(true);
      expect(sim.orbs.length).toBe(1);

      let totalCores = 0;
      let totalBlocks = 0;
      let clearedWave = false;
      for (let i = 0; i < 420; i += 1) {
        if (sim.reloadCooldown === 0) {
          sim.autoAimFire();
        }
        const res = sim.step(1 / 60);
        totalCores += res.coresCollected;
        totalBlocks += res.blocksBroken;
        if (res.waveCleared) clearedWave = true;
        expect(sim.orbs.length).toBeLessThanOrEqual(MAX_ACTIVE_ORBS);
      }

      expect(totalCores).toBeGreaterThanOrEqual(2);
      expect(totalBlocks).toBeGreaterThanOrEqual(1);
      expect(sim.score).toBeGreaterThanOrEqual(60);
      expect(clearedWave || sim.wave >= 2 || totalCores >= 3).toBe(true);
    } finally {
      sim.destroy();
    }
  });

  it("excludes paused time, caps active orbs, and cleans physics bodies on reset & destroy", () => {
    const sim = new SlingshotStarSimulation(12);
    try {
      sim.start();
      sim.step(0.04);
      const elapsedBeforePause = sim.elapsedSec;
      sim.pause();
      expect(sim.autoAimFire()).toBe(false);
      for (let i = 0; i < 20; i += 1) {
        sim.step(0.05);
      }
      expect(sim.elapsedSec).toBe(elapsedBeforePause);

      sim.resume();
      for (let shot = 0; shot < 6; shot += 1) {
        sim.reloadCooldown = 0;
        sim.autoAimFire();
        expect(sim.orbs.length).toBeLessThanOrEqual(MAX_ACTIVE_ORBS);
      }

      sim.reset();
      expect(sim.phase).toBe("idle");
      expect(sim.orbs.length).toBe(0);
      expect(sim.score).toBe(0);
      expect(sim.wave).toBe(1);
      expect(sim.getTotalBodyCount()).toBeLessThanOrEqual(20);
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("updates visuals on applySkin() and guarantees zero post-destroy events", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles } = createMockCanvasRuntimeHost();
      const events: GameEvent[] = [];
      const runtime = slingshotStarModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as ReturnType<typeof slingshotStarModule.mount> & {
        start(): void;
        pause(): void;
        resume(): void;
        applySkin(s: Readonly<Record<string, string>>): void;
        destroy(): void;
      };

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_SLINGSHOT_STAR_SKIN,
        themePrimary: "#A855F7",
        accentColor: "#34D399",
      });
      expect(strokeStyles).toContain("#34D399");

      runtime.start();
      vi.advanceTimersByTime(150);
      runtime.pause();
      const pausedCount = events.length;
      vi.advanceTimersByTime(2500);
      expect(events.length).toBe(pausedCount);

      runtime.destroy();
      const postDestroyCount = events.length;
      runtime.start();
      runtime.resume();
      runtime.applySkin({ accentColor: "#000000" });
      vi.advanceTimersByTime(2000);
      expect(events.length).toBe(postDestroyCount);
    } finally {
      vi.useRealTimers();
    }
  });
});
