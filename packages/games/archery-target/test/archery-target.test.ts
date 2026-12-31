import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  archeryTargetEngineParamsSchema,
  archeryTargetManifest,
  resolveArcheryTargetSkin,
} from "../src/manifest.js";
import { renderArcheryTargetCanvas } from "../src/renderer.js";
import { createArcheryTargetSimulation } from "../src/simulation.js";
import {
  archeryTargetModule,
  resolveArcheryBackdropMode,
  shouldAcceptArcheryInput,
  shouldAssignArcheryRelativePosition,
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
  return { fakeContainer, fakeCanvas, fakeWin, canvasListeners, winListeners };
}

describe("@h5-games/game-archery-target", () => {
  it("validates strict params, canonical skin slots, and backdrop transparency", () => {
    expect(archeryTargetManifest.tier).not.toBe("heavy");
    expect(
      archeryTargetEngineParamsSchema.safeParse({
        bullseyePoints: 30,
        innerPoints: 20,
        outerPoints: 10,
        targetSpeed: 180,
      }).success,
    ).toBe(true);
    expect(
      archeryTargetEngineParamsSchema.safeParse({ targetSpeed: 999 }).success,
    ).toBe(false);
    expect(
      archeryTargetEngineParamsSchema.safeParse({ extra: true }).success,
    ).toBe(false);

    const keys = archeryTargetManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "arrowImage",
        "targetRingColor",
      ]),
    );
    expect(
      resolveArcheryBackdropMode(resolveArcheryTargetSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveArcheryBackdropMode(
        resolveArcheryTargetSkin({
          bgImage: "/assets/nano-banana/archery-target-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignArcheryRelativePosition("static")).toBe(true);
    expect(shouldAssignArcheryRelativePosition("absolute")).toBe(false);
  });

  it("scores bullseye, inner, outer, streak bonus, handles misses safely, and guards pause/editable", () => {
    const sim = createArcheryTargetSimulation({
      durationSec: 25,
      bullseyePoints: 30,
      innerPoints: 20,
      outerPoints: 10,
      targetSpeed: 180,
    });
    expect(sim.fireArrow()).toBe(false);
    sim.start();

    // Bullseye (+30)
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    expect(sim.fireArrow()).toBe(true);
    expect(sim.fireArrow()).toBe(false);
    const ev1 = sim.step(200);
    expect(ev1.some((e) => e.kind === "hit" && e.ring === "bullseye")).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(1);

    // Consecutive bullseye (+30 + 5 streak = +35 -> 65)
    sim.step(300);
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    expect(sim.fireArrow()).toBe(true);
    const ev2 = sim.step(200);
    expect(ev2.some((e) => e.kind === "hit" && e.ring === "bullseye")).toBe(true);
    expect(sim.getSnapshot().score).toBe(65);
    expect(sim.getSnapshot().combo).toBe(2);

    // Miss resets combo without ending game
    sim.step(300);
    sim.setTargetPositionForTest(160);
    expect(sim.fireArrow()).toBe(true);
    const missEvs = sim.step(200);
    expect(missEvs.some((e) => e.kind === "miss")).toBe(true);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Pause & editable guards
    sim.pause();
    expect(shouldAcceptArcheryInput("running", true)).toBe(false);
    expect(
      shouldAcceptArcheryInput("running", false, { isContentEditable: true }),
    ).toBe(false);
    expect(
      shouldAcceptArcheryInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptArcheryInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptArcheryInput("running", false, {
        tagName: "SPAN",
        closest: (sel: string) => (sel.includes("button") ? {} : null),
      }),
    ).toBe(false);
    expect(sim.fireArrow()).toBe(false);
  });

  it("clamps score <= 2000, finishes cleanly at countdown end, and avoids ctx.roundRect", () => {
    const sim = createArcheryTargetSimulation({
      durationSec: 25,
      bullseyePoints: 50,
      targetSpeed: 100,
    });
    sim.start();
    for (let i = 0; i < 60; i += 1) {
      if (sim.getSnapshot().status === "finished") break;
      sim.setTargetPositionForTest(375 - 100 * 0.16);
      sim.fireArrow();
      sim.step(200);
      sim.step(260);
    }
    expect(sim.getSnapshot().score).toBeLessThanOrEqual(2000);

    let finishEv: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 300; i += 1) {
      if (sim.getSnapshot().status === "finished") {
        break;
      }
      const evs = sim.step(100);
      for (const ev of evs) {
        if (ev.kind === "finish") finishEv = ev;
      }
    }
    if (finishEv) {
      expect(finishEv.score).toBeLessThanOrEqual(2000);
      expect(finishEv.durationMs).toBeGreaterThanOrEqual(24_900);
    }
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders ParticleSystem hit bursts and rounded paths without ctx.roundRect and guards non-drawable images", () => {
    const sim = createArcheryTargetSimulation({ durationSec: 25, targetSpeed: 180 });
    sim.start();
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    sim.fireArrow();
    sim.step(200);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 375,
      y: 330,
      count: 16,
      colors: ["#FACC15", "#DC2626", "#FFFFFF"],
      shapes: ["star", "circle"],
    });
    particles.update(1 / 60);
    expect(particles.getActiveCount()).toBe(16);

    const { ctx, counts } = createRecordingCtx();
    expect("roundRect" in ctx).toBe(false);

    const nonDrawable: AssetImageLike = {
      src: "/fake-arrow.png",
      onload: null,
      onerror: null,
      naturalWidth: 59,
      naturalHeight: 256,
    };
    renderArcheryTargetCanvas({
      ctx,
      snapshot: sim.getSnapshot(),
      skin: resolveArcheryTargetSkin({ bgImage: "" }),
      images: new Map<string, AssetImageLike>([["arrowImage", nonDrawable]]),
      particles,
    });

    expect(counts.arcTo).toBeGreaterThanOrEqual(8);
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
      activityId: "act-archery-test",
      engineId: "archery-target",
      title: "神箭手射靶测试",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#15803D", bgImage: "" },
      rules: { maxPlaysPerDay: 5, gameDurationSec: 25, rulesText: ["规则"] },
      share: {
        title: "射靶",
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
      engineParams: { bullseyePoints: 30, targetSpeed: 180 },
    });

    const runtime = archeryTargetModule.mount({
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
      expect(fakeCanvas.attrs.get("aria-label")).toBe(archeryTargetManifest.name);
      expect(counts.setTransform).toBeGreaterThan(0);

      // Skin hot-reload paints new gradient tokens immediately
      runtime.applySkin({
        themeBgTop: "#123456",
        themeBgBottom: "#654321",
        accentColor: "#F59E0B",
        bgImage: "",
      });
      expect(colorStops.some((s) => s.color === "#123456")).toBe(true);
      expect(colorStops.some((s) => s.color === "#654321")).toBe(true);

      runtime.start();
      expect(emitted.some((e) => e.kind === "progress")).toBe(true);

      // Pause blocks keyboard firing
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

      // Resume re-enables keyboard firing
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

      // Advance time so arrow lands and progress ticks
      vi.advanceTimersByTime(300);
      expect(emitted.some((e) => e.kind === "score")).toBe(true);

      // Reset works cleanly while mounted
      const clearBeforeReset = counts.clearRect;
      runtime.reset();
      expect(counts.clearRect).toBeGreaterThan(clearBeforeReset);

      // Destroy unbinds listeners and detaches canvas
      runtime.destroy();
      expect(fakeCanvas.parentElement).toBeNull();
      expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
      expect(winListeners.get("keydown")?.size ?? 0).toBe(0);

      // Reset / applySkin / resume after destroy must be strict no-ops
      const clearAfterDestroy = counts.clearRect;
      runtime.reset();
      runtime.applySkin({ themeBgTop: "#999999", bgImage: "" });
      runtime.resume();
      expect(counts.clearRect).toBe(clearAfterDestroy);
      expect(fakeCanvas.parentElement).toBeNull();
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }
  });
});
