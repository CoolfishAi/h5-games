import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_SNAKE_FEAST_SKIN,
  createSnakeFeastState,
  engineParamsSchema,
  resolveSnakeFeastBackdropMode,
  resolveSnakeFeastSkin,
  setSnakeDir,
  shouldAcceptSnakeFeastInput,
  shouldAssignSnakeFeastRelativePosition,
  snakeFeastManifest,
  snakeFeastModule,
  startSnakeFeast,
  steerSnakeToward,
  stepSnakeFeast,
} from "../src/index.js";
import { renderSnakeFeast } from "../src/renderer.js";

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
    clip: noop,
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
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, counts, colorStops };
}

describe("snake-feast score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(snakeFeastManifest.engineId).toBe("snake-feast");
    expect(snakeFeastManifest.mode).toBe("score");
    expect(snakeFeastManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(
      resolveSnakeFeastSkin({ themePrimary: "#112233" }).themePrimary,
    ).toBe("#112233");
    expect(
      resolveSnakeFeastBackdropMode(resolveSnakeFeastSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveSnakeFeastBackdropMode(
        resolveSnakeFeastSkin({ bgImage: "/assets/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignSnakeFeastRelativePosition("static")).toBe(true);
    expect(shouldAcceptSnakeFeastInput("playing", true)).toBe(false);
    expect(
      shouldAcceptSnakeFeastInput("playing", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptSnakeFeastInput("playing", false, { tagName: "CANVAS" }),
    ).toBe(true);
  });

  it("eats food with combo progression, prevents instant 180 reversal, and clamps score to [0, 2000]", () => {
    const s = createSnakeFeastState(10);
    startSnakeFeast(s);

    // Moving right: instant left reversal ignored, up turn accepted
    setSnakeDir(s, -1, 0);
    expect(s.nextDir).toEqual({ x: 1, y: 0 });
    setSnakeDir(s, 0, -1);
    expect(s.nextDir).toEqual({ x: 0, y: -1 });

    // Position food directly ahead of head and step
    s.food = { x: 6, y: 6 };
    const eatRes = stepSnakeFeast(s, 0.2);
    expect(eatRes.scoreDelta).toBe(15);
    expect(eatRes.ateAt).toEqual({ x: 6, y: 6 });
    expect(s.score).toBe(15);
    expect(s.combo).toBe(1);
    expect(s.body.length).toBe(4);

    // Steer toward right of head
    steerSnakeToward(s, 650, 100 + 6 * 50 + 25);
    expect(s.nextDir).toEqual({ x: 1, y: 0 });

    // Score ceiling <= 2000
    s.score = 1995;
    s.food = { x: 7, y: 6 };
    const capRes = stepSnakeFeast(s, 0.2);
    expect(capRes.scoreDelta).toBe(5);
    expect(s.score).toBe(2000);
  });

  it("runs cleanly until duration end with clamped score and avoids ctx.roundRect", () => {
    const s = createSnakeFeastState(2);
    startSnakeFeast(s);
    for (let i = 0; i < 40; i += 1) {
      stepSnakeFeast(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders rounded shapes via drawRoundedRectPath, integrates ParticleSystem bursts, and guards non-drawable images", () => {
    const s = createSnakeFeastState(35);
    startSnakeFeast(s);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 75 + s.food.x * 50 + 25,
      y: 100 + s.food.y * 50 + 25,
      count: 16,
      colors: ["#FACC15", "#10B981", "#FFFFFF"],
      shapes: ["star", "circle"],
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

    renderSnakeFeast(
      ctx,
      s,
      { ...DEFAULT_SNAKE_FEAST_SKIN, bgImage: "" },
      nonDrawable,
      particles,
    );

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
      activityId: "act-snake-test",
      title: "贪吃蛇测试",
      engineId: "snake-feast",
      status: "active",
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2028-12-31T23:59:59.000Z",
      skin: { bgImage: "" },
      rules: { maxPlaysPerDay: 3, gameDurationSec: 35, rulesText: [] },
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

    const runtime = snakeFeastModule.mount({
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
    expect(fakeCanvas.attrs.get("aria-label")).toBe(snakeFeastManifest.name);
    expect(counts.setTransform).toBeGreaterThan(0);

    runtime.applySkin({
      themeBgTop: "#114433",
      themeBgBottom: "#03110C",
      bgImage: "",
    });
    expect(colorStops.some((stop) => stop.color === "#114433")).toBe(true);
    expect(colorStops.some((stop) => stop.color === "#03110C")).toBe(true);

    runtime.start();
    runtime.pause();

    const blockedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "ArrowUp",
        target: { tagName: "DIV" },
        preventDefault: blockedPrevent,
      });
    }
    expect(blockedPrevent).not.toHaveBeenCalled();

    runtime.resume();
    const allowedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "ArrowDown",
        target: { tagName: "DIV" },
        preventDefault: allowedPrevent,
      });
    }
    expect(allowedPrevent).toHaveBeenCalledTimes(1);

    for (const fn of canvasListeners.get("pointerdown") ?? []) {
      fn({ clientX: 250, clientY: 200, pointerId: 1, target: { tagName: "CANVAS" } });
    }
    for (const fn of canvasListeners.get("pointermove") ?? []) {
      fn({ clientX: 250, clientY: 320, pointerId: 1 });
    }
    for (const fn of canvasListeners.get("pointerup") ?? []) {
      fn({ clientX: 250, clientY: 320, pointerId: 1 });
    }

    runtime.reset();
    runtime.destroy();

    expect(fakeCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointermove")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointerup")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointercancel")?.size ?? 0).toBe(0);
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
