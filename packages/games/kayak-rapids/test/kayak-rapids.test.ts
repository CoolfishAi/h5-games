import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent, type GameRuntime } from "@h5-games/contract";
import {
  DEFAULT_KAYAK_RAPIDS_SKIN,
  KayakRapidsSimulation,
  engineParamsSchema,
  kayakRapidsManifest,
  kayakRapidsModule,
  resolveKayakRapidsSkin,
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
    activityId: "act-kayak-rapids",
    engineId: "kayak-rapids",
    title: "激流皮划艇",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_KAYAK_RAPIDS_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 55,
      gameDurationSec: 30,
      rulesText: ["规则"],
    },
    share: {
      title: "激流皮划艇",
      description: "测试",
      imageUrl: "/assets/saas/cover-kayak-rapids.jpg",
    },
    prizes: [
      {
        prizeId: "kr5-miss-1",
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

describe("kayak-rapids L2 Canvas 2D engine", () => {
  it("declares standard score manifest, strict params schema, and canonical skin tokens", () => {
    expect(kayakRapidsManifest.engineId).toBe("kayak-rapids");
    expect(kayakRapidsManifest.mode).toBe("score");
    expect(kayakRapidsManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveKayakRapidsSkin({ themePrimary: "#0EA5E9" }).themePrimary).toBe("#0EA5E9");
    expect(resolveKayakRapidsSkin({ propImage: "" }).propImage).toBe("");
    expect(resolveKayakRapidsSkin({}).propImage).toBe(DEFAULT_KAYAK_RAPIDS_SKIN.propImage);
  });

  it("clamps lane shifts, scores gates/buoys with combo, and resets combo cleanly on rock/whirlpool impact", () => {
    // Deterministic rng returning 0.45 -> rewardLane = 1, rewardKind = "gate", hazard in lane 0
    const sim = new KayakRapidsSimulation(30, () => 0.45);
    try {
      sim.start();
      sim.shiftLane(-1);
      sim.shiftLane(-1);
      expect(sim.targetLane).toBe(0);
      sim.shiftLane(1);
      sim.shiftLane(1);
      sim.shiftLane(1);
      expect(sim.targetLane).toBe(2);
      sim.setLane(1);

      let gates = 0;
      for (let i = 0; i < 140; i += 1) {
        const res = sim.step(1 / 60);
        gates += res.gatesPassed;
      }
      expect(gates).toBeGreaterThanOrEqual(2);
      expect(sim.score).toBeGreaterThanOrEqual(36);
      expect(sim.combo).toBeGreaterThanOrEqual(2);

      // Steer into hazard lane 0 to verify combo reset without negative score
      sim.setLane(0);
      let hitHazard = false;
      for (let i = 0; i < 120; i += 1) {
        const res = sim.step(1 / 60);
        if (res.hazardHit) {
          hitHazard = true;
          break;
        }
      }
      expect(hitHazard).toBe(true);
      expect(sim.combo).toBe(0);
      expect(sim.score).toBeGreaterThan(0);
    } finally {
      sim.destroy();
    }
  });

  it("updates canvas visuals on applySkin(), resets swipe on blur/pointercancel, and cleans up on destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles, canvasListeners, winListeners } = createMockHost();
      const events: GameEvent[] = [];
      const runtime = kayakRapidsModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as GameRuntime;

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_KAYAK_RAPIDS_SKIN,
        themePrimary: "#14B8A6",
        accentColor: "#F97316",
      });
      expect(strokeStyles).toContain("#14B8A6");

      runtime.start();
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({ pointerId: 4, clientX: 80, clientY: 320 });
      }
      for (const fn of canvasListeners.get("pointercancel") ?? []) {
        fn({ pointerId: 4, clientX: 80, clientY: 320 });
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
