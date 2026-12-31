import { describe, expect, it, vi } from "vitest";
import {
  ParticleSystem,
  SkinSpriteBank,
  circleIntersects,
  circleRectCollision,
  clamp,
  createCanvasStage,
  distanceSq,
  drawBackdrop,
  drawImageContain,
  drawImageCover,
  drawRoundedRectPath,
  easeInOutCubic,
  easeOutBack,
  easeOutBounce,
  easeOutCubic,
  lerp,
  reflectVelocity,
  segmentCircleIntersects,
  segmentIntersects,
  type AssetImageLike,
  type DrawableImageLike,
} from "../src/index.js";

describe("SkinSpriteBank", () => {
  it("drops stale out-of-order skin loads using monotonic sequence numbers", async () => {
    const pending: Array<{ readonly img: AssetImageLike; readonly url: string }> = [];
    const bank = new SkinSpriteBank({
      createImage: () => {
        const img: AssetImageLike = {
          src: "",
          onload: null,
          onerror: null,
        };
        return new Proxy(img, {
          set(target, prop, value) {
            if (prop === "src" && typeof value === "string") {
              target.src = value;
              pending.push({ img: target, url: value });
              return true;
            }
            return Reflect.set(target, prop, value);
          },
        });
      },
    });

    const updates: string[] = [];
    const bankWithCb = new SkinSpriteBank({
      createImage: () => {
        const img: AssetImageLike = {
          src: "",
          onload: null,
          onerror: null,
        };
        return new Proxy(img, {
          set(target, prop, value) {
            if (prop === "src" && typeof value === "string") {
              target.src = value;
              pending.push({ img: target, url: value });
              return true;
            }
            return Reflect.set(target, prop, value);
          },
        });
      },
      onUpdate: (images) => {
        updates.push(images.get("prop")?.src ?? "");
      },
    });
    bank.dispose();

    const firstPromise = bankWithCb.sync({ prop: "/assets/skin-a.png" });
    const secondPromise = bankWithCb.sync({ prop: "/assets/skin-b.png" });

    expect(pending.length).toBe(2);
    pending[1]!.img.onload?.({} as Event);
    expect(await secondPromise).toBe(true);
    expect(bankWithCb.get("prop")?.src).toBe("/assets/skin-b.png");

    pending[0]!.img.onload?.({} as Event);
    expect(await firstPromise).toBe(false);
    expect(bankWithCb.get("prop")?.src).toBe("/assets/skin-b.png");
    expect(updates).toEqual(["/assets/skin-b.png"]);
  });

  it("clears active images when synced with empty URLs", async () => {
    const bank = new SkinSpriteBank({
      createImage: () => {
        const img: AssetImageLike = { src: "", onload: null, onerror: null };
        return new Proxy(img, {
          set(target, prop, value) {
            const ok = Reflect.set(target, prop, value);
            if (prop === "src") {
              queueMicrotask(() => target.onload?.({} as Event));
            }
            return ok;
          },
        });
      },
    });

    await bank.sync({ bg: "/assets/bg.jpg" });
    expect(bank.get("bg")?.src).toBe("/assets/bg.jpg");

    const cleared = await bank.sync({ bg: "   " });
    expect(cleared).toBe(true);
    expect(bank.get("bg")).toBeUndefined();
  });
});

describe("ParticleSystem", () => {
  it("spawns capped particles, advances physics, renders, and recycles expired ones", () => {
    let seed = 0.25;
    const rng = (): number => {
      seed = (seed + 0.31) % 1;
      return seed;
    };
    const ps = new ParticleSystem({ maxParticles: 10, rng });
    const spawned = ps.burst({
      x: 100,
      y: 200,
      count: 20,
      colors: ["#FF0000", "#00FF00"],
      lifeMin: 0.2,
      lifeMax: 0.2,
      shapes: ["circle", "rect", "star"],
    });
    expect(spawned).toBe(10);
    expect(ps.getActiveCount()).toBe(10);

    const calls: string[] = [];
    const mockCtx = {
      save: () => calls.push("save"),
      restore: () => calls.push("restore"),
      translate: () => calls.push("translate"),
      rotate: () => calls.push("rotate"),
      beginPath: () => calls.push("beginPath"),
      arc: () => calls.push("arc"),
      moveTo: () => calls.push("moveTo"),
      lineTo: () => calls.push("lineTo"),
      closePath: () => calls.push("closePath"),
      fill: () => calls.push("fill"),
      fillRect: () => calls.push("fillRect"),
      fillStyle: "",
      globalAlpha: 1,
    };

    ps.update(0.1);
    expect(ps.getActiveCount()).toBe(10);
    ps.render(mockCtx);
    expect(calls.length).toBeGreaterThan(20);

    ps.update(0.2);
    expect(ps.getActiveCount()).toBe(0);

    expect(
      ps.burst({ x: 0, y: 0, count: 4, colors: ["#FFFFFF"] }),
    ).toBe(4);
    ps.clear();
    expect(ps.getActiveCount()).toBe(0);
  });
});

describe("draw helpers", () => {
  it("draws clamped rounded rect path without relying on ctx.roundRect", () => {
    const arcRadii: number[] = [];
    const ctx = {
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      arcTo: vi.fn((_x1: number, _y1: number, _x2: number, _y2: number, r: number) => {
        arcRadii.push(r);
      }),
      closePath: vi.fn(),
    };
    drawRoundedRectPath(ctx, 10, 20, 40, 20, 99);
    expect(ctx.beginPath).toHaveBeenCalledTimes(1);
    expect(ctx.closePath).toHaveBeenCalledTimes(1);
    expect(arcRadii).toEqual([10, 10, 10, 10]);
  });

  it("preserves aspect ratio in drawImageContain and covers rect in drawImageCover", () => {
    const drawImage = vi.fn();
    const img = { naturalWidth: 200, naturalHeight: 100 } as unknown as DrawableImageLike;

    expect(
      drawImageContain({ drawImage }, img, { x: 0, y: 0, width: 100, height: 100 }),
    ).toBe(true);
    expect(drawImage).toHaveBeenLastCalledWith(img, 0, 25, 100, 50);

    expect(
      drawImageCover({ drawImage }, img, { x: 0, y: 0, width: 100, height: 100 }),
    ).toBe(true);
    expect(drawImage).toHaveBeenLastCalledWith(img, 50, 0, 100, 100, 0, 0, 100, 100);
  });

  it("clears canvas when transparentWhenBgImage is enabled and falls back to gradient otherwise", () => {
    const addColorStop = vi.fn();
    const ctx = {
      clearRect: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop }) as unknown as CanvasGradient),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillStyle: "" as string | CanvasGradient,
    };
    const img = { naturalWidth: 100, naturalHeight: 100 } as unknown as DrawableImageLike;

    drawBackdrop(ctx, {
      width: 390,
      height: 600,
      topColor: "#111111",
      bottomColor: "#222222",
      bgImage: img,
      transparentWhenBgImage: true,
    });
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 390, 600);
    expect(ctx.createLinearGradient).not.toHaveBeenCalled();

    drawBackdrop(ctx, {
      width: 390,
      height: 600,
      topColor: "#111111",
      bottomColor: "#222222",
      bgImage: null,
    });
    expect(ctx.createLinearGradient).toHaveBeenCalledWith(0, 0, 0, 600);
    expect(addColorStop).toHaveBeenCalledWith(0, "#111111");
    expect(addColorStop).toHaveBeenCalledWith(1, "#222222");
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 390, 600);
  });
});

describe("physics-lite", () => {
  it("detects circle-circle, circle-rect, segment-segment, and segment-circle collisions", () => {
    expect(
      circleIntersects({ x: 0, y: 0, radius: 10 }, { x: 15, y: 0, radius: 10 }),
    ).toBe(true);
    expect(
      circleIntersects({ x: 0, y: 0, radius: 10 }, { x: 25, y: 0, radius: 10 }),
    ).toBe(false);

    const hit = circleRectCollision(
      { x: 50, y: 95, radius: 10 },
      { x: 20, y: 100, width: 60, height: 20 },
    );
    expect(hit.hit).toBe(true);
    expect(hit.normalX).toBeCloseTo(0);
    expect(hit.normalY).toBeCloseTo(-1);
    expect(hit.penetration).toBeCloseTo(5);

    const reflected = reflectVelocity(100, 200, hit.normalX, hit.normalY, 0.8);
    expect(reflected.x).toBeCloseTo(80);
    expect(reflected.y).toBeCloseTo(-160);

    expect(
      segmentIntersects(
        { x1: 0, y1: 0, x2: 10, y2: 10 },
        { x1: 0, y1: 10, x2: 10, y2: 0 },
      ),
    ).toBe(true);
    expect(
      segmentIntersects(
        { x1: 0, y1: 0, x2: 5, y2: 0 },
        { x1: 0, y1: 5, x2: 5, y2: 5 },
      ),
    ).toBe(false);

    expect(
      segmentCircleIntersects(
        { x1: 0, y1: 0, x2: 100, y2: 0 },
        { x: 50, y: 8, radius: 10 },
      ),
    ).toBe(true);
    expect(
      segmentCircleIntersects(
        { x1: 0, y1: 0, x2: 100, y2: 0 },
        { x: 50, y: 20, radius: 10 },
      ),
    ).toBe(false);
  });

  it("evaluates clamp, lerp, distanceSq, and easing curves at endpoints", () => {
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(distanceSq(0, 0, 3, 4)).toBe(25);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeOutBack(1)).toBeCloseTo(1);
    expect(easeOutBack(0.6)).toBeGreaterThan(0.9);
    expect(easeOutBounce(0)).toBe(0);
    expect(easeOutBounce(1)).toBeCloseTo(1);
  });
});

describe("createCanvasStage", () => {
  it("mounts canvas, maps pointer coordinates, ignores editable key targets, and cleans up", () => {
    const winListeners = new Map<string, Set<(e: unknown) => void>>();
    const canvasListeners = new Map<string, Set<(e: unknown) => void>>();
    const fakeCtx = { setTransform: vi.fn() };
    const fakeCanvas = {
      width: 0,
      height: 0,
      style: { cssText: "", width: "", height: "" },
      parentElement: null as unknown,
      attrs: new Map<string, string>(),
      setAttribute(k: string, v: string) {
        this.attrs.set(k, v);
      },
      getContext: () => fakeCtx,
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 375, height: 667 }),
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
      clientHeight: 667,
      textContent: "old",
      ownerDocument: {
        defaultView: fakeWin,
        createElement: () => fakeCanvas,
      },
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 375, height: 667 }),
      appendChild(child: typeof fakeCanvas) {
        child.parentElement = this;
      },
      removeChild(child: typeof fakeCanvas) {
        child.parentElement = null;
      },
    };

    const downPoints: Array<{ x: number; y: number }> = [];
    const upPoints: Array<{ x: number; y: number }> = [];
    const cancelPoints: Array<{ x: number; y: number }> = [];
    const keys: string[] = [];
    let resizeCalls = 0;
    const stage = createCanvasStage({
      container: fakeContainer as unknown as HTMLElement,
      logicalWidth: 750,
      logicalHeight: 1334,
      ariaLabel: "测试画布",
      onResize: () => {
        resizeCalls += 1;
        stage.applyTransform();
      },
      onPointerDown: (pt) => downPoints.push(pt),
      onPointerUp: (pt) => upPoints.push(pt),
      onPointerCancel: (pt) => cancelPoints.push(pt),
      onKeyDown: (ev) => keys.push(ev.key),
    });

    expect(resizeCalls).toBe(0);
    stage.syncSize();
    expect(resizeCalls).toBe(1);

    expect(fakeCanvas.attrs.get("aria-label")).toBe("测试画布");
    expect(fakeCanvas.width).toBe(750);
    expect(fakeCanvas.height).toBe(1334);
    expect(fakeCtx.setTransform).toHaveBeenCalled();

    for (const fn of canvasListeners.get("pointerdown") ?? []) {
      fn({ clientX: 10 + 375 / 2, clientY: 20 + 667 / 2 });
    }
    expect(downPoints).toEqual([{ x: 375, y: 667 }]);

    for (const fn of canvasListeners.get("pointercancel") ?? []) {
      fn({ clientX: 10 + 375 / 2, clientY: 20 + 667 / 2 });
    }
    expect(cancelPoints).toEqual([{ x: 375, y: 667 }]);
    expect(upPoints).toEqual([]);

    for (const fn of winListeners.get("keydown") ?? []) {
      fn({ key: "a", target: { tagName: "INPUT" } });
      fn({ key: "Enter", target: { tagName: "BUTTON" } });
      fn({
        key: "Space",
        target: {
          tagName: "DIV",
          getAttribute: (name: string) => (name === "role" ? "button" : null),
        },
      });
      fn({ key: "Space", target: { tagName: "DIV" } });
    }
    expect(keys).toEqual(["Space"]);

    stage.destroy();
    expect(fakeCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointerup")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointercancel")?.size ?? 0).toBe(0);
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);
  });
});
