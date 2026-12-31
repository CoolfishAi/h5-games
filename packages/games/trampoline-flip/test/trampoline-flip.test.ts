import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent, type GameRuntime } from "@h5-games/contract";
import {
  BASE_BOUNCE_SPEED,
  DEFAULT_TRAMPOLINE_FLIP_SKIN,
  TrampolineFlipSimulation,
  engineParamsSchema,
  normalizeAngleRad,
  resolveTrampolineFlipSkin,
  trampolineFlipManifest,
  trampolineFlipModule,
} from "../src/index.js";

function createMockHost() {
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
    ellipse: vi.fn(),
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
    activityId: "act-trampoline-flip",
    engineId: "trampoline-flip",
    title: "蹦床空翻王",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_TRAMPOLINE_FLIP_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 55,
      gameDurationSec: 30,
      rulesText: ["规则"],
    },
    share: {
      title: "蹦床空翻王",
      description: "测试",
      imageUrl: "/assets/saas/cover-trampoline-flip.jpg",
    },
    prizes: [
      {
        prizeId: "tf5-miss-1",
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

describe("trampoline-flip L2 Canvas 2D engine", () => {
  it("declares standard score manifest, strict params schema, and canonical skin tokens", () => {
    expect(trampolineFlipManifest.engineId).toBe("trampoline-flip");
    expect(trampolineFlipManifest.mode).toBe("score");
    expect(trampolineFlipManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveTrampolineFlipSkin({ themePrimary: "#A855F7" }).themePrimary).toBe("#A855F7");
    expect(resolveTrampolineFlipSkin({ propImage: "" }).propImage).toBe("");
    expect(resolveTrampolineFlipSkin({}).propImage).toBe(DEFAULT_TRAMPOLINE_FLIP_SKIN.propImage);
  });

  it("completes aerial somersaults, boosts bounce on perfect upright landing, collects stars, and resets combo on bad angle", () => {
    const sim = new TrampolineFlipSimulation(30, () => 0.5);
    try {
      sim.start();
      // Hold spin until 1 full flip (~0.67s), then release to land upright
      sim.setHoldingSpin(true);
      let sawFlip = false;
      let sawPerfect = false;
      let stars = 0;

      for (let i = 0; i < 120; i += 1) {
        if (sim.airSpinAccum >= Math.PI * 2 - 0.15) {
          sim.setHoldingSpin(false);
        }
        const res = sim.step(1 / 60);
        if (res.flipMilestone >= 1) sawFlip = true;
        stars += res.starsCollected;
        if (res.landing === "perfect") {
          sawPerfect = true;
          break;
        }
      }

      expect(sawFlip).toBe(true);
      expect(sawPerfect).toBe(true);
      expect(stars).toBeGreaterThanOrEqual(1);
      expect(sim.combo).toBe(1);
      expect(sim.bouncePower).toBeGreaterThan(BASE_BOUNCE_SPEED);
      expect(sim.score).toBeGreaterThanOrEqual(35);

      // Force a bad-angle wipeout landing (head-down Math.PI) -> combo resets cleanly
      sim.acrobatAngle = Math.PI;
      sim.acrobatY = 710;
      sim.acrobatVy = 400;
      sim.setHoldingSpin(false);
      let wiped = false;
      for (let i = 0; i < 12; i += 1) {
        const res = sim.step(1 / 60);
        if (res.landing === "wipeout") {
          wiped = true;
          break;
        }
      }
      expect(wiped).toBe(true);
      expect(sim.combo).toBe(0);
      expect(sim.bouncePower).toBe(BASE_BOUNCE_SPEED);
      expect(Math.abs(normalizeAngleRad(sim.acrobatAngle))).toBe(0);
      // Verify releasing ~25 degrees shy of full 360° gets upright-assist spin credit -> perfect flip!
      sim.start();
      sim.setHoldingSpin(true);
      let assistedPerfect = false;
      for (let i = 0; i < 120; i += 1) {
        // Release ~25° (0.44 rad) before full 2π
        if (sim.airSpinAccum >= Math.PI * 2 - 0.44) {
          sim.setHoldingSpin(false);
        }
        const res = sim.step(1 / 60);
        if (res.landing === "perfect") {
          assistedPerfect = true;
          break;
        }
      }
      expect(assistedPerfect).toBe(true);
      expect(sim.combo).toBe(1);
    } finally {
      sim.destroy();
    }
  });

  it("updates canvas visuals on applySkin(), resets hold state on blur/pointercancel, and cleans up on destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles, canvasListeners, winListeners } = createMockHost();
      const events: GameEvent[] = [];
      const runtime = trampolineFlipModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as GameRuntime;

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_TRAMPOLINE_FLIP_SKIN,
        themePrimary: "#D946EF",
        accentColor: "#38BDF8",
      });
      expect(strokeStyles).toContain("#D946EF");
      expect(strokeStyles).toContain("#38BDF8");

      runtime.start();
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({ pointerId: 5, clientX: 190, clientY: 200 });
      }
      for (const fn of canvasListeners.get("pointercancel") ?? []) {
        fn({ pointerId: 5, clientX: 190, clientY: 200 });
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
