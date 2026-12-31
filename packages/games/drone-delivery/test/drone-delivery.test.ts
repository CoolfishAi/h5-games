import { describe, expect, it, vi } from "vitest";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_DRONE_DELIVERY_SKIN,
  DroneDeliverySimulation,
  MAX_ACTIVE_PARCELS,
  droneDeliveryManifest,
  droneDeliveryModule,
  engineParamsSchema,
  resolveDroneDeliverySkin,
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
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(() => {
      strokeStyles.push(String(ctx.strokeStyle));
    }),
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
    activityId: "act-drone-delivery",
    engineId: "drone-delivery",
    title: "无人机空投",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_DRONE_DELIVERY_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: 30,
      rulesText: ["规则"],
    },
    share: {
      title: "无人机空投",
      description: "测试",
      imageUrl: "/assets/saas/cover-drone-delivery.jpg",
    },
    prizes: [
      {
        prizeId: "dd3-miss-1",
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

describe("drone-delivery canvas arcade engine", () => {
  it("declares standard score manifest, strict params schema, and canonical skin", () => {
    expect(droneDeliveryManifest.engineId).toBe("drone-delivery");
    expect(droneDeliveryManifest.mode).toBe("score");
    expect(droneDeliveryManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveDroneDeliverySkin({ themePrimary: "#22D3EE" }).themePrimary).toBe(
      "#22D3EE",
    );
    expect(resolveDroneDeliverySkin({ droneImage: "" }).droneImage).toBe("");
    expect(resolveDroneDeliverySkin({}).droneImage).toBe(
      DEFAULT_DRONE_DELIVERY_SKIN.droneImage,
    );
  });

  it("applies crosswind drift, scores bullseye (+30) & combo streak, and caps active parcels", () => {
    const sim = new DroneDeliverySimulation(30, () => 0.5);
    sim.start();
    sim.setWindForTest(0);
    // Pin standard beacon stationary right beneath drone for deterministic bullseye test
    sim.beacons[0]!.x = 375;
    sim.beacons[0]!.vx = 0;
    sim.beacons[1]!.x = 580;
    sim.beacons[1]!.vx = 0;
    sim.droneX = 375;

    expect(sim.dropParcel()).toBe(true);
    // Cooldown prevents instant double drop
    expect(sim.dropParcel()).toBe(false);

    let scored = 0;
    for (let i = 0; i < 120; i += 1) {
      const res = sim.step(1 / 60);
      scored += res.scoreDelta;
      if (res.deliveries > 0) break;
    }
    expect(scored).toBe(30);
    expect(sim.score).toBe(30);
    expect(sim.combo).toBe(1);

    // Verify crosswind visibly deflects a falling parcel horizontally
    sim.setWindForTest(120);
    sim.dropCooldown = 0;
    sim.droneX = 300;
    expect(sim.dropParcel()).toBe(true);
    for (let i = 0; i < 30; i += 1) {
      sim.step(1 / 60);
    }
    expect(sim.parcels[0]!.x).toBeGreaterThan(310);

    // Verify parcel cap
    for (let k = 0; k < 10; k += 1) {
      sim.dropCooldown = 0;
      sim.dropParcel();
    }
    expect(sim.parcels.length).toBeLessThanOrEqual(MAX_ACTIVE_PARCELS);
  });

  it("excludes paused wall time and resets cleanly", () => {
    const sim = new DroneDeliverySimulation(15, () => 0.5);
    sim.start();
    sim.step(0.05);
    const pausedElapsed = sim.elapsedSec;
    sim.pause();
    expect(sim.dropParcel()).toBe(false);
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
    expect(sim.parcels.length).toBe(0);
  });

  it("updates visuals on applySkin() and guarantees zero post-destroy events", () => {
    vi.useFakeTimers();
    try {
      const { container, snapshot, strokeStyles } = createMockCanvasRuntimeHost();
      const events: GameEvent[] = [];
      const runtime = droneDeliveryModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => events.push(ev),
      }) as ReturnType<typeof droneDeliveryModule.mount> & {
        start(): void;
        pause(): void;
        resume(): void;
        applySkin(s: Readonly<Record<string, string>>): void;
        destroy(): void;
      };

      strokeStyles.length = 0;
      runtime.applySkin({
        ...DEFAULT_DRONE_DELIVERY_SKIN,
        themePrimary: "#38BDF8",
        accentColor: "#F472B6",
      });
      expect(strokeStyles).toContain("#38BDF8");
      expect(strokeStyles).toContain("#F472B6");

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
