import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  BoxingPunchSimulation,
  DEFAULT_BOXING_PUNCH_SKIN,
  MAX_ACTIVE_CUES,
  SWEET_SPOT_PROGRESS,
  boxingPunchManifest,
  boxingPunchModule,
  engineParamsSchema,
  resolveBoxingPunchSkin,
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
    scale: vi.fn(),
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
    activityId: "act-boxing-punch",
    engineId: "boxing-punch",
    title: "热血拳击沙袋",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_BOXING_PUNCH_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: 30,
      rulesText: ["规则"],
    },
    share: {
      title: "热血拳击沙袋",
      description: "测试",
      imageUrl: "/assets/saas/cover-boxing-punch.jpg",
    },
    prizes: [
      {
        prizeId: "bp2-miss-1",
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

describe("boxing-punch canvas timing engine", () => {
  it("declares standard score manifest, strict params schema, and canonical skin", () => {
    expect(boxingPunchManifest.engineId).toBe("boxing-punch");
    expect(boxingPunchManifest.mode).toBe("score");
    expect(boxingPunchManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveBoxingPunchSkin({ themePrimary: "#EF4444" }).themePrimary).toBe(
      "#EF4444",
    );
    expect(resolveBoxingPunchSkin({ gloveImage: "" }).gloveImage).toBe("");
    expect(resolveBoxingPunchSkin({}).gloveImage).toBe(
      DEFAULT_BOXING_PUNCH_SKIN.gloveImage,
    );
  });

  it("awards Perfect (+20) / Good (+10), triggers bag recoil, and activates 1.5x combo fever", () => {
    const sim = new BoxingPunchSimulation(30, () => 0.1);
    sim.start();
    expect(sim.cues.length).toBe(1);
    const firstCue = sim.cues[0]!;
    // Advance cue right into Perfect sweet spot
    firstCue.elapsed = firstCue.durationSec * SWEET_SPOT_PROGRESS;
    const hit1 = sim.punch("left");
    expect(hit1.grade).toBe("perfect");
    expect(hit1.scoreDelta).toBe(20);
    expect(sim.combo).toBe(1);
    expect(Math.abs(sim.bagAngularVel)).toBeGreaterThan(1);

    // Hit 4 more cues to trigger 5-combo 1.5x fever multiplier
    for (let i = 0; i < 4; i += 1) {
      sim.cues = [
        {
          id: 100 + i,
          side: "right",
          offsetX: 68,
          offsetY: 0,
          durationSec: 1,
          elapsed: SWEET_SPOT_PROGRESS,
          resolved: false,
        },
      ];
      const hit = sim.punch("right");
      expect(hit.grade).toBe("perfect");
    }
    expect(sim.combo).toBe(5);
    expect(sim.getFeverMultiplier()).toBe(1.5);

    // Good hit during fever -> 10 * 1.5 = 15
    sim.cues = [
      {
        id: 200,
        side: "left",
        offsetX: -68,
        offsetY: 0,
        durationSec: 1,
        elapsed: SWEET_SPOT_PROGRESS - 0.18,
        resolved: false,
      },
    ];
    const goodHit = sim.punch("left");
    expect(goodHit.grade).toBe("good");
    expect(goodHit.scoreDelta).toBe(15);

    // Miss resets combo cleanly
    const missHit = sim.punch("right");
    expect(missHit.grade).toBe("miss");
    expect(sim.combo).toBe(0);
  });

  it("excludes paused wall time, bounds cue count, and resets cleanly", () => {
    const sim = new BoxingPunchSimulation(30, () => 0.5);
    sim.start();
    for (let i = 0; i < 80; i += 1) {
      sim.step(0.05);
      expect(sim.cues.length).toBeLessThanOrEqual(MAX_ACTIVE_CUES);
    }
    const pausedElapsed = sim.elapsedSec;
    sim.pause();
    expect(sim.punch("center").scoreDelta).toBe(0);
    for (let i = 0; i < 20; i += 1) {
      sim.step(0.05);
    }
    expect(sim.elapsedSec).toBe(pausedElapsed);

    sim.resume();
    sim.step(0.05);
    expect(sim.elapsedSec).toBeGreaterThan(pausedElapsed);

    sim.reset();
    expect(sim.phase).toBe("idle");
    expect(sim.score).toBe(0);
    expect(sim.cues.length).toBe(0);
  });

  it("updates visuals on applySkin() and guarantees zero post-destroy events", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles } = createMockCanvasRuntimeHost();
      const events: GameEvent[] = [];
      const runtime = boxingPunchModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as ReturnType<typeof boxingPunchModule.mount> & {
        start(): void;
        pause(): void;
        resume(): void;
        applySkin(s: Readonly<Record<string, string>>): void;
        destroy(): void;
      };

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_BOXING_PUNCH_SKIN,
        themePrimary: "#E11D48",
        accentColor: "#34D399",
      });
      expect(strokeStyles).toContain("#34D399");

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
      runtime.applySkin({ accentColor: "#000000" });
      vi.advanceTimersByTime(2000);
      expect(events.length).toBe(destroyedLen);
    } finally {
      vi.useRealTimers();
    }
  });
});
