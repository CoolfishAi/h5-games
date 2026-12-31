import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_GOLF_PUTT_SKIN,
  GREEN_LEFT,
  GREEN_RIGHT,
  TEE_X,
  TEE_Y,
  cancelGolfAimDrag,
  createGolfPuttState,
  destroyGolfPuttState,
  engineParamsSchema,
  golfPuttManifest,
  golfPuttModule,
  puttBall,
  releaseGolfAimDrag,
  resolveGolfPuttSkin,
  setGolfAimDrag,
  startGolfPutt,
  stepGolfPutt,
} from "../src/index.js";

function createMockCanvasHost() {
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
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    ellipse: vi.fn(),
    clip: vi.fn(),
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
    setPointerCapture: vi.fn(),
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
    activityId: "act-golf-putt",
    engineId: "golf-putt",
    title: "迷你高尔夫",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_GOLF_PUTT_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: 30,
      rulesText: ["规则"],
    },
    share: {
      title: "迷你高尔夫",
      description: "测试",
      imageUrl: "/assets/saas/cover-golf-putt.jpg",
    },
    prizes: [
      {
        prizeId: "gp2-miss-1",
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

describe("golf-putt L3a Matter.js score engine", () => {
  it("declares heavy score manifest, strict params schema, and resolves canonical skin", () => {
    expect(golfPuttManifest.engineId).toBe("golf-putt");
    expect(golfPuttManifest.mode).toBe("score");
    expect(golfPuttManifest.tier).toBe("heavy");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    expect(resolveGolfPuttSkin({ themePrimary: "#112233" }).themePrimary).toBe(
      "#112233",
    );
    expect(resolveGolfPuttSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveGolfPuttSkin(undefined).accentColor).toBe(
      DEFAULT_GOLF_PUTT_SKIN.accentColor,
    );
  });

  it("simulates Matter.js rigid-body wall and bumper bounce with collision events", () => {
    const s = createGolfPuttState(30);
    try {
      startGolfPutt(s);
      expect(s.bumpers.length).toBeGreaterThanOrEqual(2);

      // 1. Shoot directly into the right cushioned rail wall and verify bounce + wallHit event
      expect(puttBall(s, GREEN_RIGHT + 200, TEE_Y - 120)).toBe(true);
      let wallHitCount = 0;
      let reversedVx = false;
      for (let i = 0; i < 120; i += 1) {
        const res = stepGolfPutt(s, 1 / 60);
        for (const ev of res.events) {
          if (ev.kind === "wallHit") wallHitCount += 1;
        }
        if (wallHitCount > 0 && s.ballVx < -50) {
          reversedVx = true;
          break;
        }
      }
      expect(wallHitCount).toBeGreaterThanOrEqual(1);
      expect(reversedVx).toBe(true);
      expect(s.ballX).toBeGreaterThanOrEqual(GREEN_LEFT);
      expect(s.ballX).toBeLessThanOrEqual(GREEN_RIGHT);

      // Wait until ball stops and resets cleanly to tee
      for (let i = 0; i < 240 && s.moving; i += 1) {
        stepGolfPutt(s, 1 / 60);
      }
      expect(s.moving).toBe(false);
      expect(s.ballX).toBe(TEE_X);
      expect(s.ballY).toBe(TEE_Y);

      // 2. Shoot directly at the first cylindrical bumper and verify bumperHit + glow flash
      const targetBumper = s.bumpers[0]!;
      expect(puttBall(s, targetBumper.x, targetBumper.y)).toBe(true);
      let bumperHitCount = 0;
      let sawFlash = false;
      for (let i = 0; i < 120; i += 1) {
        const res = stepGolfPutt(s, 1 / 60);
        for (const ev of res.events) {
          if (ev.kind === "bumperHit") bumperHitCount += 1;
        }
        if (targetBumper.hitFlashSec > 0) sawFlash = true;
        if (bumperHitCount > 0 && sawFlash) break;
      }
      expect(bumperHitCount).toBeGreaterThanOrEqual(1);
      expect(sawFlash).toBe(true);
    } finally {
      destroyGolfPuttState(s);
    }
  });

  it("captures ball in cup, increments combo & score, and supports slingshot drag putting", () => {
    const s = createGolfPuttState(30);
    try {
      startGolfPutt(s);

      // Clear obstructions if needed by checking direct aim toward cup
      // First shot via direct puttBall
      expect(puttBall(s, s.holeX, s.holeY)).toBe(true);
      let sank1 = false;
      for (let i = 0; i < 180; i += 1) {
        const res = stepGolfPutt(s, 1 / 60);
        if (res.events.some((e) => e.kind === "holeIn")) {
          sank1 = true;
          break;
        }
      }
      expect(sank1).toBe(true);
      expect(s.combo).toBe(1);
      expect(s.score).toBeGreaterThanOrEqual(25);
      expect(s.holesSunk).toBe(1);
      expect(s.moving).toBe(false);

      // Second shot via slingshot drag aiming directly at the new cup
      const dx = s.holeX - s.ballX;
      const dy = s.holeY - s.ballY;
      const dist = Math.hypot(dx, dy);
      const pullLen = 120;
      const startX = 375;
      const startY = 700;
      const curX = startX - (dx / dist) * pullLen;
      const curY = startY - (dy / dist) * pullLen;
      expect(setGolfAimDrag(s, startX, startY, curX, curY)).toBe(true);
      expect(s.aim).not.toBeNull();
      expect(s.aim!.power).toBeGreaterThan(0.3);
      expect(releaseGolfAimDrag(s)).toBe(true);
      expect(s.aim).toBeNull();
      expect(s.moving).toBe(true);
      stepGolfPutt(s, 0.05);
      expect(s.ballY).toBeLessThan(TEE_Y);

      // Cancel drag helper clears aim cleanly
      cancelGolfAimDrag(s);
      expect(s.aim).toBeNull();

      // Reaching combo >= 2 spawns an angled bank deflector wedge and clamps score <= 2000
      const s2 = createGolfPuttState(30);
      try {
        startGolfPutt(s2);
        s2.combo = 1;
        s2.score = 1990;
        expect(puttBall(s2, s2.holeX, s2.holeY)).toBe(true);
        let sankHighCombo = false;
        for (let i = 0; i < 180; i += 1) {
          const res = stepGolfPutt(s2, 1 / 60);
          if (res.events.some((e) => e.kind === "holeIn")) {
            sankHighCombo = true;
            break;
          }
        }
        expect(sankHighCombo).toBe(true);
        expect(s2.combo).toBe(2);
        expect(s2.score).toBe(2000);
        expect(s2.deflectors.length).toBeGreaterThanOrEqual(1);
      } finally {
        destroyGolfPuttState(s2);
      }
    } finally {
      destroyGolfPuttState(s);
    }
  });

  it("runs cleanly until duration end with clamped score <= 2000 and idempotent destroyGolfPuttState", () => {
    const s = createGolfPuttState(2);
    startGolfPutt(s);
    for (let i = 0; i < 40; i += 1) {
      stepGolfPutt(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);

    // destroyGolfPuttState is idempotent and prevents further mutations
    destroyGolfPuttState(s);
    destroyGolfPuttState(s);
    expect(puttBall(s, 375, 200)).toBe(false);
    expect(stepGolfPutt(s, 0.05)).toEqual({
      scoreDelta: 0,
      ended: false,
      events: [],
    });
  });

  it("updates canvas visuals on applySkin() and cleans up on destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles } = createMockCanvasHost();
      const events: GameEvent[] = [];
      const runtime = golfPuttModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as ReturnType<typeof golfPuttModule.mount> & {
        start(): void;
        pause(): void;
        resume(): void;
        applySkin(next: Readonly<Record<string, string>>): void;
        destroy(): void;
      };

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_GOLF_PUTT_SKIN,
        themePrimary: "#0EA5E9",
        accentColor: "#F472B6",
      });
      expect(strokeStyles).toContain("#F472B6");

      runtime.start();
      vi.advanceTimersByTime(200);
      runtime.destroy();

      const afterDestroyLen = events.length;
      runtime.start();
      runtime.applySkin({ themePrimary: "#000000" });
      vi.advanceTimersByTime(2000);
      expect(events.length).toBe(afterDestroyLen);
    } finally {
      vi.useRealTimers();
    }
  });
});
