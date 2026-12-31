import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  goldMinerEngineParamsSchema,
  goldMinerManifest,
  resolveGoldMinerSkin,
} from "../src/manifest.js";
import { renderGoldMinerCanvas } from "../src/renderer.js";
import { createGoldMinerSimulation } from "../src/simulation.js";
import {
  goldMinerModule,
  resolveGoldMinerBackdropMode,
  shouldAcceptGoldMinerInput,
  shouldAssignGoldMinerRelativePosition,
} from "../src/index.js";

function createRecordingCtx() {
  const counts = {
    arcTo: 0,
    arc: 0,
    fillRect: 0,
    drawImage: 0,
    fillText: 0,
    save: 0,
    restore: 0,
    clearRect: 0,
    setTransform: 0,
    fill: 0,
  };
  const colorStops: Array<{ offset: number; color: string }> = [];
  const grad = {
    addColorStop: (offset: number, color: string) => {
      colorStops.push({ offset, color });
    },
  };
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    setTransform: () => {
      counts.setTransform += 1;
    },
    clearRect: () => {
      counts.clearRect += 1;
    },
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillRect: () => {
      counts.fillRect += 1;
    },
    save: () => {
      counts.save += 1;
    },
    restore: () => {
      counts.restore += 1;
    },
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    setLineDash: () => {},
    arcTo: () => {
      counts.arcTo += 1;
    },
    arc: () => {
      counts.arc += 1;
    },
    closePath: () => {},
    fill: () => {
      counts.fill += 1;
    },
    stroke: () => {},
    fillText: () => {
      counts.fillText += 1;
    },
    drawImage: () => {
      counts.drawImage += 1;
    },
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    counts,
    colorStops,
  };
}

function createFakeStageDom(ctx: CanvasRenderingContext2D) {
  const winListeners = new Map<string, Set<(e: unknown) => void>>();
  const canvasListeners = new Map<string, Set<(e: unknown) => void>>();
  const fakeCanvas = {
    width: 0,
    height: 0,
    style: {
      cssText: "",
      width: "",
      height: "",
      position: "",
      inset: "",
      cursor: "",
    },
    parentElement: null as unknown,
    attrs: new Map<string, string>(),
    setAttribute(k: string, v: string) {
      this.attrs.set(k, v);
    },
    getContext: () => ctx,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 500,
    }),
    addEventListener(type: string, fn: (e: unknown) => void) {
      const set = canvasListeners.get(type) ?? new Set();
      set.add(fn);
      canvasListeners.set(type, set);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      canvasListeners.get(type)?.delete(fn);
    },
  };
  const fakeWin = {
    devicePixelRatio: 2,
    getComputedStyle: () => ({ position: "static" }),
    addEventListener(type: string, fn: (e: unknown) => void) {
      const set = winListeners.get(type) ?? new Set();
      set.add(fn);
      winListeners.set(type, set);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      winListeners.get(type)?.delete(fn);
    },
  };
  const fakeContainer = {
    clientWidth: 375,
    clientHeight: 500,
    style: { position: "" },
    textContent: "old",
    ownerDocument: {
      defaultView: fakeWin,
      createElement: () => fakeCanvas,
    },
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 375,
      height: 500,
    }),
    appendChild(child: typeof fakeCanvas) {
      child.parentElement = this;
    },
    removeChild(child: typeof fakeCanvas) {
      child.parentElement = null;
    },
  };
  return { fakeContainer, fakeCanvas, canvasListeners, winListeners };
}

describe("@h5-games/game-gold-miner", () => {
  it("validates strict engine params, canonical skin slots, and backdrop mode", () => {
    expect(goldMinerManifest.tier).not.toBe("heavy");
    expect(
      goldMinerEngineParamsSchema.safeParse({
        goldPoints: 20,
        diamondPoints: 45,
        hazardPenalty: 15,
        swingSpeed: 1.8,
      }).success,
    ).toBe(true);
    expect(
      goldMinerEngineParamsSchema.safeParse({ goldPoints: 99 }).success,
    ).toBe(false);
    expect(
      goldMinerEngineParamsSchema.safeParse({ swingSpeed: 5 }).success,
    ).toBe(false);
    expect(
      goldMinerEngineParamsSchema.safeParse({ extra: true }).success,
    ).toBe(false);

    const keys = goldMinerManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "hookImage",
        "goldImage",
        "diamondImage",
        "hazardImage",
      ]),
    );
    expect(
      resolveGoldMinerBackdropMode(resolveGoldMinerSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveGoldMinerBackdropMode(
        resolveGoldMinerSkin({
          bgImage: "/assets/nano-banana/gold-miner-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignGoldMinerRelativePosition("static")).toBe(true);
    expect(shouldAcceptGoldMinerInput("running", true)).toBe(false);
    expect(
      shouldAcceptGoldMinerInput("running", false, { tagName: "SELECT" }),
    ).toBe(false);
    expect(
      shouldAcceptGoldMinerInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptGoldMinerInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptGoldMinerInput("running", false, {
        tagName: "SPAN",
        closest: (sel: string) => (sel.includes("button") ? {} : null),
      }),
    ).toBe(false);
  });

  it("collects gold and diamonds, penalizes TNT without early finish, and clamps score <= 2000", () => {
    const sim = createGoldMinerSimulation({
      durationSec: 30,
      goldPoints: 20,
      diamondPoints: 45,
      hazardPenalty: 15,
      swingSpeed: 1.8,
    });

    expect(sim.launchHook()).toEqual([]);
    sim.start();
    sim.clearItems();

    sim.spawnItem({ kind: "gold", x: 375, y: 420, radius: 36, weight: 1.2 });
    sim.setHookAngle(0);
    expect(sim.launchHook()).toHaveLength(1);
    for (let i = 0; i < 60; i += 1) sim.step(50);
    expect(sim.getSnapshot().score).toBe(20);
    expect(sim.getSnapshot().combo).toBe(1);

    sim.clearItems();
    sim.spawnItem({ kind: "hazard", x: 375, y: 420, radius: 32, weight: 1.0 });
    sim.setHookAngle(0);
    sim.launchHook();
    let hitHazard = false;
    for (let i = 0; i < 60; i += 1) {
      if (sim.step(50).some((e) => e.kind === "hazard_hit")) hitHazard = true;
    }
    expect(hitHazard).toBe(true);
    expect(sim.getSnapshot().score).toBe(5);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    sim.clearItems();
    sim.spawnItem({ kind: "hazard", x: 375, y: 400, radius: 32, weight: 1.0 });
    sim.setHookAngle(0);
    sim.launchHook();
    for (let i = 0; i < 60; i += 1) sim.step(50);
    expect(sim.getSnapshot().score).toBe(0);

    sim.pause();
    expect(sim.launchHook()).toEqual([]);
    sim.resume();

    for (let k = 0; k < 60; k += 1) {
      sim.clearItems();
      sim.spawnItem({
        kind: "diamond",
        x: 375,
        y: 320,
        radius: 30,
        weight: 0.5,
      });
      sim.setHookAngle(0);
      sim.launchHook();
      for (let i = 0; i < 40; i += 1) {
        if (sim.getSnapshot().hookState === "swinging") break;
        sim.step(20);
      }
    }
    expect(sim.getSnapshot().score).toBeLessThanOrEqual(2000);
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly at duration expiry with durationMs >= 1500 and avoids ctx.roundRect", () => {
    const sim = createGoldMinerSimulation({ durationSec: 30 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 310; i += 1) {
      const evs = sim.step(100);
      for (const ev of evs) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(29_900);
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders ParticleSystem sparks and rounded paths without ctx.roundRect and guards non-drawable images", () => {
    const sim = createGoldMinerSimulation({ durationSec: 30 });
    sim.start();
    sim.clearItems();
    sim.spawnItem({ kind: "gold", x: 375, y: 360, radius: 36, weight: 1.0 });
    sim.spawnItem({ kind: "hazard", x: 240, y: 460, radius: 30, weight: 1.0 });
    sim.setHookAngle(0);
    sim.launchHook();
    for (let i = 0; i < 30; i += 1) sim.step(50);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 375,
      y: 242,
      count: 16,
      colors: ["#FDE047", "#D97706", "#FFFFFF"],
      shapes: ["star", "circle"],
    });
    particles.update(1 / 60);
    expect(particles.getActiveCount()).toBe(16);

    const { ctx, counts } = createRecordingCtx();
    expect("roundRect" in ctx).toBe(false);

    const nonDrawable: AssetImageLike = {
      src: "/fake.png",
      onload: null,
      onerror: null,
      naturalWidth: 80,
      naturalHeight: 80,
    };
    renderGoldMinerCanvas({
      ctx,
      snapshot: sim.getSnapshot(),
      skin: resolveGoldMinerSkin({ bgImage: "" }),
      images: new Map<string, AssetImageLike>([
        ["hookImage", nonDrawable],
        ["goldImage", nonDrawable],
        ["hazardImage", nonDrawable],
      ]),
      particles,
    });

    expect(counts.arcTo).toBeGreaterThanOrEqual(8);
    expect(counts.drawImage).toBe(0);
    expect(counts.save).toBe(counts.restore);
  });

  it("mounts via createCanvasStage, hot-reloads skin, enforces pause/resume, makes reset after destroy a no-op, and cleans up", () => {
    vi.useFakeTimers();
    const { ctx, counts, colorStops } = createRecordingCtx();
    const { fakeContainer, fakeCanvas, canvasListeners, winListeners } =
      createFakeStageDom(ctx);
    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-gold-miner-test",
      engineId: "gold-miner",
      title: "黄金矿工测试",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#D97706", bgImage: "" },
      rules: { maxPlaysPerDay: 5, gameDurationSec: 30, rulesText: ["规则"] },
      share: {
        title: "矿工",
        description: "描述",
        imageUrl: "https://example.com/share.png",
      },
      prizes: [
        {
          prizeId: "p-1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "https://example.com/none.png",
          weight: 100,
        },
      ],
      engineParams: { goldPoints: 20, diamondPoints: 45 },
    });

    const runtime = goldMinerModule.mount({
      container: fakeContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "wechat",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });
    if (runtime instanceof Promise) {
      throw new Error("Expected synchronous GameRuntime");
    }

    try {
      expect(fakeContainer.style.position).toBe("relative");
      expect(fakeCanvas.parentElement).toBe(fakeContainer);
      expect(fakeCanvas.attrs.get("aria-label")).toBe(goldMinerManifest.name);
      expect(counts.setTransform).toBeGreaterThan(0);

      runtime.applySkin({
        themeBgTop: "#3B1704",
        themeBgBottom: "#11100F",
        accentColor: "#FACC15",
        bgImage: "",
      });
      expect(colorStops.some((s) => s.color === "#3B1704")).toBe(true);
      expect(colorStops.some((s) => s.color === "#11100F")).toBe(true);

      runtime.start();

      // Pause blocks Space launch
      runtime.pause();
      const pausedPrevent = vi.fn();
      for (const fn of winListeners.get("keydown") ?? []) {
        fn({
          code: "Space",
          target: { tagName: "DIV" },
          preventDefault: pausedPrevent,
        });
      }
      expect(pausedPrevent).not.toHaveBeenCalled();

      // Resume allows Space launch and renders winch spark particles
      runtime.resume();
      const activePrevent = vi.fn();
      for (const fn of winListeners.get("keydown") ?? []) {
        fn({
          code: "Space",
          target: { tagName: "DIV" },
          preventDefault: activePrevent,
        });
      }
      expect(activePrevent).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(220);
      expect(emitted.some((e) => e.kind === "progress")).toBe(true);

      const clearBeforeReset = counts.clearRect;
      runtime.reset();
      expect(counts.clearRect).toBeGreaterThan(clearBeforeReset);

      runtime.destroy();
      expect(fakeCanvas.parentElement).toBeNull();
      expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
      expect(winListeners.get("keydown")?.size ?? 0).toBe(0);

      const clearAfterDestroy = counts.clearRect;
      runtime.reset();
      runtime.applySkin({ themeBgTop: "#000000", bgImage: "" });
      runtime.resume();
      expect(counts.clearRect).toBe(clearAfterDestroy);
      expect(fakeCanvas.parentElement).toBeNull();
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }
  });
});
