import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  knifeHitEngineParamsSchema,
  knifeHitManifest,
  resolveKnifeHitSkin,
} from "../src/manifest.js";
import { renderKnifeHitCanvas } from "../src/renderer.js";
import {
  createKnifeHitSimulation,
  normalizeAngle,
  shortestAngleDiff,
} from "../src/simulation.js";
import {
  knifeHitModule,
  resolveKnifeBackdropMode,
  shouldAcceptKnifeInput,
  shouldAssignKnifeRelativePosition,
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
    arcTo: () => {
      counts.arcTo += 1;
    },
    arc: () => {
      counts.arc += 1;
    },
    ellipse: () => {},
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
    style: { cssText: "", width: "", height: "", position: "", inset: "" },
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

describe("@h5-games/game-knife-hit", () => {
  it("validates strict engine params, canonical skin slots, and transparent backdrop mode", () => {
    expect(knifeHitManifest.tier).not.toBe("heavy");
    expect(
      knifeHitEngineParamsSchema.safeParse({
        stickPoints: 15,
        applePoints: 30,
        clearBonus: 35,
        spinSpeed: 2.0,
      }).success,
    ).toBe(true);
    expect(
      knifeHitEngineParamsSchema.safeParse({ spinSpeed: 6 }).success,
    ).toBe(false);
    expect(
      knifeHitEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = knifeHitManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "knifeImage",
        "appleImage",
        "wheelAccent",
      ]),
    );
    expect(resolveKnifeBackdropMode(resolveKnifeHitSkin({ bgImage: "" }))).toBe(
      "gradient",
    );
    expect(
      resolveKnifeBackdropMode(
        resolveKnifeHitSkin({
          bgImage: "/assets/nano-banana/knife-hit-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignKnifeRelativePosition("static")).toBe(true);
    expect(shouldAcceptKnifeInput("running", true)).toBe(false);
    expect(
      shouldAcceptKnifeInput("running", false, { isContentEditable: true }),
    ).toBe(false);
    expect(
      shouldAcceptKnifeInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(shouldAcceptKnifeInput("running", false, { tagName: "A" })).toBe(
      false,
    );
    expect(
      shouldAcceptKnifeInput("running", false, {
        tagName: "SPAN",
        closest: (sel: string) => (sel.includes("button") ? {} : null),
      }),
    ).toBe(false);
  });

  it("sticks cleanly, slices apples, bounces with -10 penalty without early end, and clears stage after 6 knives", () => {
    expect(shortestAngleDiff(0.05, Math.PI * 2 - 0.05)).toBeCloseTo(0.1, 5);
    expect(normalizeAngle(-0.5)).toBeCloseTo(Math.PI * 2 - 0.5, 5);

    const sim = createKnifeHitSimulation({
      durationSec: 30,
      stickPoints: 15,
      applePoints: 30,
      clearBonus: 35,
      spinSpeed: 1.0,
      collisionPenalty: 10,
    });
    sim.start();

    sim.setWheelStateForTest({
      wheelAngle: 0,
      stuckAngles: [0],
      appleAngles: [Math.PI * 0.5],
      stuckInStage: 0,
    });
    expect(sim.throwKnife()).toBe(true);
    let evs = sim.step(150);
    expect(evs.some((e) => e.kind === "stick" && e.appleSliced)).toBe(true);
    expect(sim.getSnapshot().score).toBe(45);

    sim.setWheelStateForTest({
      wheelAngle: 0,
      stuckAngles: [Math.PI * 0.5],
    });
    sim.throwKnife();
    evs = sim.step(150);
    expect(evs.some((e) => e.kind === "bounce")).toBe(true);
    expect(sim.getSnapshot().score).toBe(35);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    sim.setWheelStateForTest({
      wheelAngle: 0,
      stuckAngles: [0],
      appleAngles: [],
      stuckInStage: 5,
    });
    sim.throwKnife();
    evs = sim.step(150);
    expect(evs.some((e) => e.kind === "stick" && e.stageCleared)).toBe(true);
    expect(sim.getSnapshot().score).toBe(85);
    expect(sim.getSnapshot().stage).toBe(2);
  });

  it("clamps score <= 2000, finishes cleanly at timer expiry, and avoids ctx.roundRect", () => {
    const sim = createKnifeHitSimulation({
      durationSec: 30,
      stickPoints: 30,
      clearBonus: 60,
    });
    sim.start();
    for (let i = 0; i < 60; i += 1) {
      sim.setWheelStateForTest({
        wheelAngle: 0,
        stuckAngles: [0],
        stuckInStage: 5,
      });
      sim.throwKnife();
      sim.step(160);
    }
    expect(sim.getSnapshot().score).toBe(2000);

    let finishEvent: { durationMs: number } | null = null;
    for (let i = 0; i < 250; i += 1) {
      for (const ev of sim.step(100)) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(29_900);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders ParticleSystem sparks and rounded paths without ctx.roundRect and guards non-drawable images", () => {
    const sim = createKnifeHitSimulation({ durationSec: 30 });
    sim.start();
    sim.setWheelStateForTest({
      wheelAngle: 0,
      stuckAngles: [0],
      appleAngles: [Math.PI * 0.5],
      stuckInStage: 0,
    });
    sim.throwKnife();
    sim.step(150);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 375,
      y: 472,
      count: 14,
      colors: ["#F43F5E", "#FACC15", "#FFFFFF"],
      shapes: ["star", "rect"],
    });
    particles.update(1 / 60);
    expect(particles.getActiveCount()).toBe(14);

    const { ctx, counts } = createRecordingCtx();
    expect("roundRect" in ctx).toBe(false);

    const nonDrawable: AssetImageLike = {
      src: "/fake.png",
      onload: null,
      onerror: null,
      naturalWidth: 64,
      naturalHeight: 128,
    };
    renderKnifeHitCanvas({
      ctx,
      snapshot: sim.getSnapshot(),
      skin: resolveKnifeHitSkin({ bgImage: "" }),
      images: new Map<string, AssetImageLike>([
        ["knifeImage", nonDrawable],
        ["appleImage", nonDrawable],
      ]),
      particles,
    });

    expect(counts.arcTo).toBeGreaterThanOrEqual(24);
    expect(counts.drawImage).toBe(0);
    expect(counts.fillText).toBeGreaterThanOrEqual(1);
    expect(counts.save).toBe(counts.restore);
  });

  it("mounts via createCanvasStage, hot-reloads skin, enforces pause/resume, makes reset after destroy a no-op, and cleans up", () => {
    vi.useFakeTimers();
    const { ctx, counts, colorStops } = createRecordingCtx();
    const { fakeContainer, fakeCanvas, canvasListeners, winListeners } =
      createFakeStageDom(ctx);
    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-knife-hit-test",
      engineId: "knife-hit",
      title: "见缝插针测试",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#F43F5E", bgImage: "" },
      rules: { maxPlaysPerDay: 5, gameDurationSec: 30, rulesText: ["规则"] },
      share: {
        title: "插针",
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
      engineParams: { stickPoints: 15, applePoints: 30 },
    });

    const runtime = knifeHitModule.mount({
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
      expect(fakeCanvas.attrs.get("aria-label")).toBe(knifeHitManifest.name);
      expect(counts.setTransform).toBeGreaterThan(0);

      runtime.applySkin({
        themeBgTop: "#111827",
        themeBgBottom: "#312E81",
        wheelAccent: "#38BDF8",
        bgImage: "",
      });
      expect(colorStops.some((s) => s.color === "#111827")).toBe(true);
      expect(colorStops.some((s) => s.color === "#312E81")).toBe(true);

      runtime.start();

      // Pause blocks keyboard throw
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

      // Resume allows throw and knife sticks after flight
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
      expect(emitted.some((e) => e.kind === "score")).toBe(true);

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
