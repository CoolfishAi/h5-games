import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_BASEBALL_HOMERUN_SKIN,
  STRIKE_ZONE_Y,
  baseballHomerunManifest,
  baseballHomerunModule,
  createBaseballHomerunState,
  engineParamsSchema,
  resolveBaseballHomerunBackdropMode,
  resolveBaseballHomerunSkin,
  shouldAcceptBaseballHomerunInput,
  shouldAssignBaseballHomerunRelativePosition,
  startBaseballHomerun,
  stepBaseballHomerun,
  swingBaseballBat,
} from "../src/index.js";
import { renderBaseballHomerun } from "../src/renderer.js";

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
    createRadialGradient: () => grad,
    fillRect: () => {
      counts.fillRect += 1;
    },
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arcTo: () => {
      counts.arcTo += 1;
    },
    closePath: noop,
    arc: () => {
      counts.arc += 1;
    },
    ellipse: noop,
    fill: () => {
      counts.fill += 1;
    },
    stroke: noop,
    translate: noop,
    rotate: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: () => {
      counts.drawImage += 1;
    },
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, counts, colorStops };
}

describe("baseball-homerun score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(baseballHomerunManifest.engineId).toBe("baseball-homerun");
    expect(baseballHomerunManifest.mode).toBe("score");
    expect(baseballHomerunManifest.tier).toBeUndefined();
    expect(baseballHomerunManifest.logicalWidth).toBe(750);
    expect(baseballHomerunManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(
      resolveBaseballHomerunSkin({ themePrimary: "#EA580C" }).themePrimary,
    ).toBe("#EA580C");
    expect(
      resolveBaseballHomerunBackdropMode(
        resolveBaseballHomerunSkin({ bgImage: "" }),
      ),
    ).toBe("gradient");
    expect(
      resolveBaseballHomerunBackdropMode(
        resolveBaseballHomerunSkin({ bgImage: "/assets/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignBaseballHomerunRelativePosition("static")).toBe(true);
    expect(shouldAcceptBaseballHomerunInput("playing", true)).toBe(false);
    expect(
      shouldAcceptBaseballHomerunInput("playing", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptBaseballHomerunInput("playing", false, { tagName: "CANVAS" }),
    ).toBe(true);
  });

  it("awards HOME RUN on perfect timing, BASE HIT on good timing, and STRIKE on early/late swing", () => {
    const state = createBaseballHomerunState(30);
    startBaseballHomerun(state);

    // Perfect timing inside strike zone (<42px)
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y - 12;
    state.swingJudged = false;
    state.swingCooldown = 0;
    const hr = swingBaseballBat(state);
    expect(hr.outcome).toBe("homerun");
    expect(hr.scoreDelta).toBeGreaterThanOrEqual(40);
    expect(state.combo).toBe(1);

    // Good timing (<95px)
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y - 68;
    state.swingJudged = false;
    state.swingCooldown = 0;
    const hit = swingBaseballBat(state);
    expect(hit.outcome).toBe("hit");
    expect(hit.scoreDelta).toBeGreaterThanOrEqual(18);
    expect(state.combo).toBe(2);

    // Early strike (>95px) resets combo
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y - 180;
    state.swingJudged = false;
    state.swingCooldown = 0;
    const strike = swingBaseballBat(state);
    expect(strike.outcome).toBe("strike");
    expect(strike.scoreDelta).toBe(0);
    expect(state.combo).toBe(0);
  });

  it("completes at durationSec, clamps score within [0, 2000], and avoids ctx.roundRect", () => {
    const state = createBaseballHomerunState(2);
    startBaseballHomerun(state);
    state.score = 1990;
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y;
    swingBaseballBat(state);

    for (let i = 0; i < 60; i += 1) {
      stepBaseballHomerun(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders rounded shapes via drawRoundedRectPath, integrates ParticleSystem bursts, and guards non-drawable images", () => {
    const state = createBaseballHomerunState(30);
    startBaseballHomerun(state);
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y;
    swingBaseballBat(state);

    const particles = new ParticleSystem({ maxParticles: 96 });
    particles.burst({
      x: 375,
      y: STRIKE_ZONE_Y,
      count: 20,
      colors: ["#FDE047", "#D97706", "#FFFFFF"],
      shapes: ["star", "circle", "rect"],
    });
    particles.update(0.05);
    expect(particles.getActiveCount()).toBe(20);

    const { ctx, counts } = createLegacyCanvasContextMock();
    expect("roundRect" in ctx).toBe(false);
    const nonDrawable: AssetImageLike = {
      src: "/fake.png",
      onload: null,
      onerror: null,
      naturalWidth: 100,
      naturalHeight: 100,
    };

    renderBaseballHomerun(
      ctx,
      state,
      { ...DEFAULT_BASEBALL_HOMERUN_SKIN, bgImage: "" },
      nonDrawable,
      particles,
    );

    const { ctx: transparentCtx, counts: tCounts, colorStops: tStops } =
      createLegacyCanvasContextMock();
    renderBaseballHomerun(
      transparentCtx,
      state,
      {
        ...DEFAULT_BASEBALL_HOMERUN_SKIN,
        themeBgTop: "#123456",
        themeBgBottom: "#654321",
        bgImage: "/assets/nano-banana/baseball-homerun-stage-bg.jpg",
      },
      nonDrawable,
      particles,
    );
    expect(tStops.some((stop) => stop.color === "#123456")).toBe(false);
    expect(tStops.some((stop) => stop.color === "#654321")).toBe(false);
    expect(tCounts.save).toBe(tCounts.restore);

    expect(counts.arcTo).toBeGreaterThan(0);
    expect(counts.drawImage).toBe(0);
    expect(counts.save).toBe(counts.restore);
  });

  it("mounts via createCanvasStage, hot-reloads skin, enforces pause/resume guards, makes reset() no-op after destroy(), and cleans up", () => {
    const winListeners = new Map<string, Set<(e: unknown) => void>>();
    const canvasListeners = new Map<string, Set<(e: unknown) => void>>();
    const { ctx, counts, colorStops } = createLegacyCanvasContextMock();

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
        height: 450,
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
      clientHeight: 450,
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
        height: 450,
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
      activityId: "act-baseball-test",
      title: "棒球全垒打测试",
      engineId: "baseball-homerun",
      status: "active",
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2028-12-31T23:59:59.000Z",
      skin: { bgImage: "" },
      rules: { maxPlaysPerDay: 3, gameDurationSec: 30, rulesText: [] },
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

    const runtime = baseballHomerunModule.mount({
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
    expect(fakeCanvas.attrs.get("aria-label")).toBe(
      baseballHomerunManifest.name,
    );
    expect(counts.setTransform).toBeGreaterThan(0);

    runtime.applySkin({
      themeBgTop: "#124422",
      themeBgBottom: "#081224",
      bgImage: "",
      batImage: "",
    });
    expect(colorStops.some((stop) => stop.color === "#124422")).toBe(true);
    expect(colorStops.some((stop) => stop.color === "#081224")).toBe(true);

    runtime.start();
    runtime.pause();

    const blockedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "Space",
        target: { tagName: "DIV" },
        preventDefault: blockedPrevent,
      });
    }
    expect(blockedPrevent).not.toHaveBeenCalled();

    runtime.resume();
    const allowedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "Space",
        target: { tagName: "DIV" },
        preventDefault: allowedPrevent,
      });
    }
    expect(allowedPrevent).toHaveBeenCalledTimes(1);

    for (const fn of canvasListeners.get("pointerdown") ?? []) {
      fn({ clientX: 180, clientY: 320, pointerId: 1, target: { tagName: "CANVAS" } });
    }

    runtime.reset();
    runtime.destroy();

    expect(fakeCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);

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
