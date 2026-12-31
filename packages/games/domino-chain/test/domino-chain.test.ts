import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent, type GameRuntime } from "@h5-games/contract";
import {
  DEFAULT_DOMINO_CHAIN_SKIN,
  DominoChainSimulation,
  MAX_TOTAL_BODIES,
  dominoChainManifest,
  dominoChainModule,
  engineParamsSchema,
  resolveDominoChainSkin,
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
    activityId: "act-domino-chain",
    engineId: "domino-chain",
    title: "多米诺推倒王",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_DOMINO_CHAIN_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: 35,
      rulesText: ["规则"],
    },
    share: {
      title: "多米诺推倒王",
      description: "测试",
      imageUrl: "/assets/saas/cover-domino-chain.jpg",
    },
    prizes: [
      {
        prizeId: "dc5-miss-1",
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

describe("domino-chain heavy Matter.js physics engine", () => {
  it("declares heavy score manifest, strict params schema, and canonical skin tokens", () => {
    expect(dominoChainManifest.engineId).toBe("domino-chain");
    expect(dominoChainManifest.mode).toBe("score");
    expect(dominoChainManifest.tier).toBe("heavy");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveDominoChainSkin({ themePrimary: "#F43F5E" }).themePrimary).toBe("#F43F5E");
    expect(resolveDominoChainSkin({ propImage: "" }).propImage).toBe("");
    expect(resolveDominoChainSkin({}).propImage).toBe(DEFAULT_DOMINO_CHAIN_SKIN.propImage);
  });

  it("triggers physical Matter.js domino cascade, knocks prize blocks, and auto-spawns next stage", () => {
    const sim = new DominoChainSimulation(35);
    try {
      sim.start();
      expect(sim.getTotalBodyCount()).toBeLessThanOrEqual(MAX_TOTAL_BODIES);
      expect(sim.autoStrike()).toBe(true);
      // Cooldown blocks immediate second strike
      expect(sim.autoStrike()).toBe(false);

      let totalToppled = 0;
      let totalPrizes = 0;
      let collided = false;
      for (let i = 0; i < 360; i += 1) {
        if (i > 0 && i % 70 === 0) {
          sim.autoStrike();
        }
        const res = sim.step(1 / 60);
        totalToppled += res.tilesToppled;
        totalPrizes += res.prizesKnocked;
        if (res.collided) collided = true;
        expect(sim.getTotalBodyCount()).toBeLessThanOrEqual(MAX_TOTAL_BODIES);
      }

      expect(collided).toBe(true);
      expect(totalToppled).toBeGreaterThanOrEqual(4);
      expect(totalPrizes).toBeGreaterThanOrEqual(1);
      expect(sim.score).toBeGreaterThanOrEqual(60);
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("clears all 3 Matter.js stages via autoStrike() and supports full-canvas manual drag aim", () => {
    const sim = new DominoChainSimulation(120);
    try {
      sim.start();

      // Verify manual drag aim works anywhere on the 750px canvas (e.g. right half x=520 -> x=420)
      sim.beginAim(520, 500);
      sim.updateAim(420, 560);
      expect(sim.aiming).toBe(true);
      expect(sim.aimVx).toBeGreaterThan(750);
      expect(sim.aimVy).toBeLessThan(-300);

      // Forward drag toward a target point also produces valid velocity
      sim.updateAim(560, 420);
      expect(sim.aimVx).toBeGreaterThanOrEqual(180);
      sim.cancelAim();

      // Prove EACH of Stage 1, Stage 2, and Stage 3 physically clears via autoStrike()!
      for (const stageNum of [1, 2, 3]) {
        sim.loadStage(stageNum);
        sim.strikeCooldown = 0;
        let cleared = false;
        for (let tick = 0; tick < 600; tick += 1) {
          if (sim.strikeCooldown <= 0 && sim.strikers.length < 2) {
            sim.autoStrike();
          }
          const res = sim.step(1 / 60);
          if (res.waveCleared) {
            cleared = true;
            break;
          }
        }
        expect(cleared, `Stage ${stageNum} cleared via Matter.js cascade & autoStrike`).toBe(true);
      }

      // Verify aiming clears when round expires
      const shortSim = new DominoChainSimulation(5);
      try {
        shortSim.start();
        shortSim.beginAim(500, 450);
        expect(shortSim.aiming).toBe(true);
        let ended = false;
        for (let i = 0; i < 150; i += 1) {
          const res = shortSim.step(0.05);
          if (res.ended) {
            ended = true;
            break;
          }
        }
        expect(ended).toBe(true);
        expect(shortSim.aiming).toBe(false);
      } finally {
        shortSim.destroy();
      }
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("handles pause/resume cleanly and destroys physics world bodies", () => {
    const sim = new DominoChainSimulation(10);
    try {
      sim.start();
      sim.step(0.05);
      const t0 = sim.elapsedSec;

      sim.pause();
      expect(sim.autoStrike()).toBe(false);
      for (let i = 0; i < 15; i += 1) sim.step(0.05);
      expect(sim.elapsedSec).toBe(t0);

      sim.resume();
      sim.step(0.05);
      expect(sim.elapsedSec).toBeGreaterThan(t0);
    } finally {
      sim.destroy();
      expect(sim.getTotalBodyCount()).toBe(0);
    }
  });

  it("updates canvas visuals on applySkin(), resets drag on pointercancel/blur, and cleans up on destroy()", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles, canvasListeners, winListeners } = createMockHost();
      const events: GameEvent[] = [];
      const runtime = dominoChainModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as GameRuntime;

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_DOMINO_CHAIN_SKIN,
        themePrimary: "#EC4899",
        accentColor: "#38BDF8",
      });
      expect(strokeStyles).toContain("#EC4899");
      expect(strokeStyles).toContain("#38BDF8");

      runtime.start();
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({ pointerId: 2, clientX: 60, clientY: 200 });
      }
      for (const fn of canvasListeners.get("pointercancel") ?? []) {
        fn({ pointerId: 2, clientX: 60, clientY: 200 });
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
