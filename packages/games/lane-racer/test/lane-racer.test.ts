import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_LANE_RACER_SKIN,
  laneRacerEngineParamsSchema,
  laneRacerManifest,
  resolveLaneRacerSkin,
} from "../src/manifest.js";
import { renderLaneRacerCanvas } from "../src/renderer.js";
import { createLaneRacerSimulation } from "../src/simulation.js";
import {
  laneRacerModule,
  resolveLaneRacerBackdropMode,
  shouldAcceptLaneRacerInput,
  shouldAssignLaneRacerRelativePosition,
} from "../src/index.js";

function createLegacyCanvasContextMock() {
  const colorStops: Array<{ offset: number; color: string }> = [];
  const counts = {
    arcTo: 0,
    arc: 0,
    fill: 0,
    fillRect: 0,
    drawImage: 0,
    clearRect: 0,
    setTransform: 0,
    save: 0,
    restore: 0,
  };
  const noop = () => {};
  const grad = {
    addColorStop: (offset: number, color: string) => {
      colorStops.push({ offset, color });
    },
  };
  const ctx = {
    save: () => {
      counts.save += 1;
    },
    restore: () => {
      counts.restore += 1;
    },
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
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arcTo: () => {
      counts.arcTo += 1;
    },
    closePath: noop,
    arc: () => {
      counts.arc += 1;
    },
    fill: () => {
      counts.fill += 1;
    },
    stroke: noop,
    translate: noop,
    rotate: noop,
    fillText: noop,
    drawImage: () => {
      counts.drawImage += 1;
    },
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    shadowColor: "",
    shadowBlur: 0,
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, counts, colorStops };
}

describe("@h5-games/game-lane-racer", () => {
  it("validates strict engineParams, canonical skin slots, and backdrop mode", () => {
    expect(laneRacerManifest.tier).toBeUndefined();
    expect(
      laneRacerEngineParamsSchema.safeParse({
        coinPoints: 15,
        nitroPoints: 30,
        crashPenalty: 15,
        roadSpeed: 420,
      }).success,
    ).toBe(true);
    expect(
      laneRacerEngineParamsSchema.safeParse({ roadSpeed: 999 }).success,
    ).toBe(false);
    expect(
      laneRacerEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = laneRacerManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "carImage",
        "coinImage",
        "coneImage",
      ]),
    );
    expect(
      resolveLaneRacerBackdropMode(resolveLaneRacerSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveLaneRacerBackdropMode(
        resolveLaneRacerSkin({ bgImage: "https://example.com/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignLaneRacerRelativePosition("static")).toBe(true);
    expect(shouldAssignLaneRacerRelativePosition("absolute")).toBe(false);
    expect(shouldAcceptLaneRacerInput("running", true)).toBe(false);
    expect(
      shouldAcceptLaneRacerInput("running", false, { tagName: "SELECT" }),
    ).toBe(false);
    expect(
      shouldAcceptLaneRacerInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptLaneRacerInput("running", false, {
        tagName: "SPAN",
        closest: () => ({ tagName: "BUTTON" }),
      }),
    ).toBe(false);
    expect(
      shouldAcceptLaneRacerInput("running", false, { tagName: "CANVAS" }),
    ).toBe(true);
  });

  it("collects coins/nitro, handles cone crash with 800ms invincibility, and clamps score <= 2000", () => {
    const sim = createLaneRacerSimulation({
      durationSec: 25,
      coinPoints: 15,
      nitroPoints: 30,
      crashPenalty: 15,
      roadSpeed: 420,
    });
    sim.start();

    sim.spawnEntityForTest("coin", 1, 795);
    let evs = sim.step(40);
    expect(evs.some((e) => e.kind === "collected" && e.item === "coin")).toBe(
      true,
    );
    expect(sim.getSnapshot().score).toBe(15);

    sim.spawnEntityForTest("nitro", 1, 795);
    evs = sim.step(40);
    expect(evs.some((e) => e.kind === "collected" && e.item === "nitro")).toBe(
      true,
    );
    expect(sim.getSnapshot().score).toBe(45);
    expect(sim.getSnapshot().combo).toBe(2);

    // Crash cone -> -15, combo reset, 800ms invincibility
    sim.spawnEntityForTest("cone", 1, 795);
    evs = sim.step(40);
    expect(evs.some((e) => e.kind === "crashed")).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().invincibleSec).toBeGreaterThan(0.7);

    // Second cone during invincibility does NOT deduct again
    sim.spawnEntityForTest("cone", 1, 795);
    evs = sim.step(40);
    expect(evs.some((e) => e.kind === "crashed")).toBe(false);
    expect(sim.getSnapshot().score).toBe(30);

    // Lane switching bounds
    sim.shiftLane(-1);
    sim.shiftLane(-1);
    expect(sim.getSnapshot().lane).toBe(0);
    sim.shiftLane(1);
    sim.shiftLane(1);
    sim.shiftLane(1);
    expect(sim.getSnapshot().lane).toBe(2);

    // Clamp at 2000
    sim.setLane(1);
    for (let i = 0; i < 80; i += 1) {
      sim.spawnEntityForTest("nitro", 1, 795);
      sim.step(30);
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes at durationSec >= 1500ms and avoids ctx.roundRect", () => {
    const sim = createLaneRacerSimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 600; i += 1) {
      const evs = sim.step(50);
      for (const ev of evs) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(24_900);
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders rounded shapes via drawRoundedRectPath, integrates ParticleSystem bursts, and guards non-drawable images", () => {
    const sim = createLaneRacerSimulation({ durationSec: 25 });
    sim.start();
    sim.spawnEntityForTest("coin", 0, 420);
    sim.spawnEntityForTest("nitro", 2, 360);
    sim.spawnEntityForTest("cone", 1, 500);
    sim.spawnEntityForTest("coin", 1, 795);
    sim.step(40);

    const particles = new ParticleSystem({ maxParticles: 96 });
    particles.burst({
      x: 375,
      y: 810,
      count: 16,
      colors: ["#06B6D4", "#FACC15", "#FFFFFF"],
      shapes: ["star", "circle", "rect"],
    });
    particles.update(0.05);
    expect(particles.getActiveCount()).toBe(16);

    const { ctx, counts } = createLegacyCanvasContextMock();
    expect("roundRect" in ctx).toBe(false);
    const nonDrawable: AssetImageLike = {
      src: "/fake.png",
      onload: null,
      onerror: null,
      naturalWidth: 100,
      naturalHeight: 100,
    };
    const images = new Map<string, AssetImageLike>([
      ["carImage", nonDrawable],
      ["coinImage", nonDrawable],
      ["coneImage", nonDrawable],
    ]);

    renderLaneRacerCanvas({
      ctx,
      snapshot: sim.getSnapshot(),
      skin: { ...DEFAULT_LANE_RACER_SKIN, bgImage: "" },
      images,
      particles,
    });

    expect(counts.arcTo).toBeGreaterThan(0);
    expect(counts.drawImage).toBe(0);
    expect(counts.save).toBe(counts.restore);
  });

  it("mounts via createCanvasStage, hot-reloads skin, enforces pause/resume guards, makes reset() no-op after destroy(), and cleans up listeners", () => {
    const winListeners = new Map<string, Set<(e: unknown) => void>>();
    const canvasListeners = new Map<string, Set<(e: unknown) => void>>();
    const { ctx, counts, colorStops } = createLegacyCanvasContextMock();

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

    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-lane-test",
      title: "极速飙车测试",
      engineId: "lane-racer",
      status: "active",
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2028-12-31T23:59:59.000Z",
      skin: {},
      rules: { maxPlaysPerDay: 3, gameDurationSec: 25, rulesText: [] },
      share: {
        title: "share",
        description: "desc",
        imageUrl: "https://example.com/share.png",
      },
      prizes: [
        {
          kind: "none",
          prizeId: "prize-none",
          name: "谢谢参与",
          imageUrl: "https://example.com/none.png",
          weight: 100,
        },
      ],
      engineParams: {},
    });

    const runtime = laneRacerModule.mount({
      container: fakeContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "wechat",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });
    if (runtime instanceof Promise) {
      throw new Error("Expected synchronous GameRuntime");
    }

    expect(fakeContainer.style.position).toBe("relative");
    expect(fakeCanvas.attrs.get("aria-label")).toBe(laneRacerManifest.name);
    expect(counts.setTransform).toBeGreaterThan(0);

    runtime.applySkin({
      themeBgTop: "#123456",
      themeBgBottom: "#654321",
      bgImage: "",
    });
    expect(colorStops.some((stop) => stop.color === "#123456")).toBe(true);
    expect(colorStops.some((stop) => stop.color === "#654321")).toBe(true);

    runtime.start();
    runtime.pause();

    const blockedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "ArrowLeft",
        target: { tagName: "DIV" },
        preventDefault: blockedPrevent,
      });
    }
    expect(blockedPrevent).not.toHaveBeenCalled();

    runtime.resume();
    const allowedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "ArrowRight",
        target: { tagName: "DIV" },
        preventDefault: allowedPrevent,
      });
    }
    expect(allowedPrevent).toHaveBeenCalledTimes(1);

    for (const fn of canvasListeners.get("pointerdown") ?? []) {
      fn({ clientX: 80, clientY: 300, pointerId: 1, target: { tagName: "CANVAS" } });
    }
    for (const fn of canvasListeners.get("pointermove") ?? []) {
      fn({ clientX: 200, clientY: 300, pointerId: 1 });
    }
    for (const fn of canvasListeners.get("pointerup") ?? []) {
      fn({ clientX: 200, clientY: 300, pointerId: 1 });
    }

    runtime.reset();
    runtime.destroy();

    expect(fakeCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointermove")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointerup")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointercancel")?.size ?? 0).toBe(0);
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);

    // reset(), applySkin(), start(), pause(), resume() after destroy() must be no-ops
    const clearCountAfterDestroy = counts.clearRect;
    const emittedAfterDestroy = emitted.length;
    runtime.reset();
    runtime.applySkin({ themeBgTop: "#999999", bgImage: "" });
    runtime.start();
    runtime.pause();
    runtime.resume();
    expect(counts.clearRect).toBe(clearCountAfterDestroy);
    expect(emitted.length).toBe(emittedAfterDestroy);
  });
});
