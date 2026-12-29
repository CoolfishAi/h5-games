import { describe, expect, it, vi } from "vitest";
import {
  AssetLoader,
  AudioController,
  FixedTimestepLoop,
  ObjectPool,
  ViewportScaler,
  aabbIntersects,
  type AssetImageLike,
  type OscillatorNodeLike,
  type WebAudioContextLike,
} from "../src/index.js";

describe("ViewportScaler", () => {
  it("computes letterboxed backing canvas transform and converts client points to logical coordinates", () => {
    const scaler = new ViewportScaler({
      logicalWidth: 750,
      logicalHeight: 1334,
      maxDpr: 2,
    });

    const canvas = {
      width: 0,
      height: 0,
      style: { width: "", height: "" },
    };
    const setTransform = vi.fn();

    // Container wider than 750:1334 -> horizontal letterbox offset
    const transform = scaler.applyToCanvas(canvas, { setTransform }, 500, 667, 3);

    expect(transform.dpr).toBe(2); // clamped from 3 to maxDpr 2
    expect(transform.scale).toBeCloseTo(0.5, 6);
    expect(transform.offsetX).toBeCloseTo(62.5, 6);
    expect(transform.offsetY).toBeCloseTo(0, 6);
    expect(canvas.width).toBe(1000);
    expect(canvas.height).toBe(1334);
    expect(canvas.style).toEqual({ width: "500px", height: "667px" });
    expect(setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 125, 0);

    const rect = { left: 20, top: 10, width: 500, height: 667 };
    const topLeft = scaler.toLogicalPoint(20 + 62.5, 10, rect);
    const center = scaler.toLogicalPoint(20 + 250, 10 + 333.5, rect);
    const bottomRight = scaler.toLogicalPoint(20 + 62.5 + 375, 10 + 667, rect);

    expect(topLeft.x).toBeCloseTo(0, 5);
    expect(topLeft.y).toBeCloseTo(0, 5);
    expect(center.x).toBeCloseTo(375, 5);
    expect(center.y).toBeCloseTo(667, 5);
    expect(bottomRight.x).toBeCloseTo(750, 5);
    expect(bottomRight.y).toBeCloseTo(1334, 5);
  });

  it("supports cover fit mode", () => {
    const scaler = new ViewportScaler({
      logicalWidth: 750,
      logicalHeight: 1334,
      fit: "cover",
    });
    const transform = scaler.computeTransform(750, 1000, 1);
    expect(transform.scale).toBeCloseTo(1, 6);
    expect(transform.offsetX).toBeCloseTo(0, 6);
    expect(transform.offsetY).toBeCloseTo(-167, 6);
  });
});

describe("FixedTimestepLoop", () => {
  function createFakeRaf() {
    let nextId = 1;
    const callbacks = new Map<number, (timestampMs: number) => void>();
    const cancelled: number[] = [];

    return {
      raf: (cb: (timestampMs: number) => void): number => {
        const id = nextId;
        nextId += 1;
        callbacks.set(id, cb);
        return id;
      },
      cancelRaf: (id: number): void => {
        cancelled.push(id);
        callbacks.delete(id);
      },
      stepFrame: (timestampMs: number): void => {
        const entry = callbacks.entries().next().value;
        if (!entry) {
          throw new Error("No scheduled animation frame");
        }
        const [id, cb] = entry;
        callbacks.delete(id);
        cb(timestampMs);
      },
      pendingCount: () => callbacks.size,
      cancelled,
    };
  }

  it("runs fixed logic updates, clamps large spikes, and handles pause/resume/destroy cleanly", () => {
    const scheduler = createFakeRaf();
    const updateDts: number[] = [];
    const renderAlphas: number[] = [];

    const loop = new FixedTimestepLoop({
      fixedDt: 0.02, // 20ms
      maxFrameDt: 0.06, // 60ms clamp -> max 3 steps
      maxStepsPerFrame: 4,
      update: (dt) => updateDts.push(dt),
      render: (alpha) => renderAlphas.push(alpha),
      raf: scheduler.raf,
      cancelRaf: scheduler.cancelRaf,
    });

    expect(loop.getState()).toBe("idle");
    loop.start();
    expect(loop.getState()).toBe("running");

    // First frame establishes baseline timestamp with 0 logic steps
    scheduler.stepFrame(1000);
    expect(updateDts).toHaveLength(0);
    expect(renderAlphas).toEqual([0]);

    // 50ms elapsed -> 2 fixed steps (40ms) + 10ms remainder (alpha = 0.5)
    scheduler.stepFrame(1050);
    expect(updateDts).toEqual([0.02, 0.02]);
    expect(renderAlphas[1]).toBeCloseTo(0.5, 5);

    // Tab switch spike of 5000ms -> clamped to 60ms (+10ms remainder = 70ms -> 3 steps, 10ms left)
    scheduler.stepFrame(6050);
    expect(updateDts).toHaveLength(5);

    // Pause cancels pending frame and ignores time elapsed while paused
    loop.pause();
    expect(loop.getState()).toBe("paused");
    expect(scheduler.pendingCount()).toBe(0);
    expect(scheduler.cancelled).toHaveLength(1);

    loop.resume();
    expect(loop.getState()).toBe("running");
    // Resume first frame after 10 seconds paused should not burst updates
    scheduler.stepFrame(16050);
    expect(updateDts).toHaveLength(5);

    // Destroy stops loop permanently
    loop.destroy();
    expect(loop.getState()).toBe("destroyed");
    expect(scheduler.pendingCount()).toBe(0);
    loop.start();
    loop.resume();
    expect(loop.getState()).toBe("destroyed");
    expect(scheduler.pendingCount()).toBe(0);
  });

  it("stops scheduling when update pauses or destroys the loop", () => {
    const scheduler = createFakeRaf();
    let ticks = 0;
    const renderSpy = vi.fn();

    const loop = new FixedTimestepLoop({
      fixedDt: 0.01,
      update: () => {
        ticks += 1;
        if (ticks === 1) {
          loop.destroy();
        }
      },
      render: renderSpy,
      raf: scheduler.raf,
      cancelRaf: scheduler.cancelRaf,
    });

    loop.start();
    scheduler.stepFrame(0);
    scheduler.stepFrame(30); // would be 3 ticks if destroy did not halt loop

    expect(ticks).toBe(1);
    expect(loop.getState()).toBe("destroyed");
    expect(scheduler.pendingCount()).toBe(0);
    expect(renderSpy).toHaveBeenCalledTimes(1); // only initial baseline frame
  });
});

describe("AssetLoader", () => {
  it("loads images, reports progress 0..100, and gracefully falls back on error and timeout", async () => {
    const createdImages: AssetImageLike[] = [];
    const timers: Array<{ cb: () => void; cleared: boolean }> = [];

    const loader = new AssetLoader({
      timeoutMs: 100,
      createImage: () => {
        const img: AssetImageLike = {
          src: "",
          onload: null,
          onerror: null,
          naturalWidth: 128,
          naturalHeight: 128,
        };
        createdImages.push(img);
        return img;
      },
      scheduleTimeout: (cb) => {
        const entry = { cb, cleared: false };
        timers.push(entry);
        return () => {
          entry.cleared = true;
        };
      },
    });

    const progressEvents: number[] = [];
    const loadPromise = loader.load(
      {
        bg: "/assets/bg.png",
        broken: "/assets/broken.png",
        slow: "/assets/slow.png",
      },
      (percent) => progressEvents.push(percent),
    );

    expect(createdImages).toHaveLength(3);
    createdImages[0]?.onload?.(new Event("load"));
    createdImages[1]?.onerror?.("404");
    timers[2]?.cb(); // simulate timeout on slow asset

    const report = await loadPromise;
    expect(progressEvents).toEqual([0, 33, 67, 100]);
    expect(report.totalCount).toBe(3);
    expect(report.loadedCount).toBe(1);
    expect(report.failedCount).toBe(2);
    expect(report.images.get("bg")?.src).toBe("/assets/bg.png");
    expect(loader.get("bg")?.src).toBe("/assets/bg.png");
    expect(report.entries.get("broken")).toEqual({
      status: "failed",
      key: "broken",
      url: "/assets/broken.png",
      reason: "error",
    });
    expect(report.entries.get("slow")).toEqual({
      status: "failed",
      key: "slow",
      url: "/assets/slow.png",
      reason: "timeout",
    });
    expect(timers[0]?.cleared).toBe(true);
    expect(timers[1]?.cleared).toBe(true);
  });

  it("handles empty manifests and headless environments without Image", async () => {
    const emptyProgress: number[] = [];
    const loader = new AssetLoader({ timeoutMs: 50 });

    const emptyReport = await loader.load({}, (p) => emptyProgress.push(p));
    expect(emptyProgress).toEqual([100]);
    expect(emptyReport.totalCount).toBe(0);

    // Node test environment has no global Image constructor
    const unsupportedReport = await loader.load({ icon: "/assets/icon.png" });
    expect(unsupportedReport.failedCount).toBe(1);
    expect(unsupportedReport.entries.get("icon")).toEqual({
      status: "failed",
      key: "icon",
      url: "/assets/icon.png",
      reason: "unsupported",
    });
  });
});

describe("AudioController", () => {
  it("gracefully no-ops when WebAudio AudioContext is unavailable", async () => {
    const audio = new AudioController({ createAudioContext: () => null });
    expect(await audio.unlock()).toBe(false);
    expect(audio.play("tick")).toBe(false);
    expect(audio.toggleMuted()).toBe(true);
    expect(audio.isMuted()).toBe(true);
    await expect(audio.dispose()).resolves.toBeUndefined();
  });

  it("unlocks suspended audio, synthesizes all SFX recipes, and respects mute and dispose", async () => {
    const startedOscillators: Array<{ type: OscillatorType; startTime: number }> = [];
    let state = "suspended";
    const resume = vi.fn(async () => {
      state = "running";
    });
    const close = vi.fn(async () => {
      state = "closed";
    });

    const fakeContext: WebAudioContextLike = {
      get state() {
        return state;
      },
      currentTime: 1.5,
      destination: {},
      resume,
      close,
      createOscillator: () => {
        const osc: OscillatorNodeLike = {
          type: "sine",
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          start: vi.fn((when = 0) => {
            startedOscillators.push({ type: osc.type, startTime: when });
          }),
          stop: vi.fn(),
        };
        return osc;
      },
      createGain: () => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      }),
    };

    const audio = new AudioController({
      createAudioContext: () => fakeContext,
    });

    expect(await audio.unlock()).toBe(true);
    expect(resume).toHaveBeenCalledTimes(1);

    expect(audio.play("tick")).toBe(true);
    expect(audio.play("catch")).toBe(true);
    expect(audio.play("bomb")).toBe(true);
    expect(audio.play("win")).toBe(true);
    expect(audio.play("lose")).toBe(true);
    // 1 + 1 + 1 + 4 + 2 = 9 synthesized notes across all 5 SFX
    expect(startedOscillators).toHaveLength(9);

    audio.setMuted(true);
    expect(audio.play("tick")).toBe(false);
    expect(startedOscillators).toHaveLength(9);

    audio.setMuted(false);
    await audio.dispose();
    expect(close).toHaveBeenCalledTimes(1);
    expect(audio.play("tick")).toBe(false);
  });
});

describe("ObjectPool and aabbIntersects", () => {
  it("reuses pooled instances, ignores duplicate releases, and caps pool capacity", () => {
    let createdCount = 0;
    let resetCount = 0;
    const pool = new ObjectPool<{ id: number; y: number }>({
      create: () => {
        createdCount += 1;
        return { id: createdCount, y: 0 };
      },
      reset: (item) => {
        resetCount += 1;
        item.y = 0;
      },
      initialSize: 2,
      maxSize: 2,
    });

    expect(createdCount).toBe(2);
    expect(pool.getAvailableCount()).toBe(2);

    const a = pool.acquire();
    const b = pool.acquire();
    const c = pool.acquire();
    expect(createdCount).toBe(3);
    expect(pool.getActiveCount()).toBe(3);

    a.y = 500;
    pool.release(a);
    pool.release(a); // duplicate release must be ignored
    expect(resetCount).toBe(1);
    expect(a.y).toBe(0);
    expect(pool.getActiveCount()).toBe(2);
    expect(pool.getAvailableCount()).toBe(1);

    const reused = pool.acquire();
    expect(reused).toBe(a);

    // Releasing inside forEachActive is safe
    pool.forEachActive((item) => {
      if (item === b) {
        pool.release(item);
      }
    });
    expect(pool.getActiveCount()).toBe(2);

    pool.releaseAll();
    expect(pool.getActiveCount()).toBe(0);
    expect(pool.getAvailableCount()).toBe(2); // capped by maxSize: 2
    expect(c.y).toBe(0);
  });

  it("checks strict AABB intersection and excludes edge-touching or degenerate boxes", () => {
    const basket = { x: 100, y: 1000, width: 120, height: 60 };

    expect(
      aabbIntersects(basket, { x: 150, y: 980, width: 40, height: 40 }),
    ).toBe(true);
    expect(
      aabbIntersects(basket, { x: 110, y: 1010, width: 20, height: 20 }),
    ).toBe(true);
    // Touching edge only -> no area overlap
    expect(
      aabbIntersects(basket, { x: 220, y: 1000, width: 40, height: 40 }),
    ).toBe(false);
    // Separated
    expect(
      aabbIntersects(basket, { x: 400, y: 1000, width: 40, height: 40 }),
    ).toBe(false);
    // Zero-width degenerate box
    expect(
      aabbIntersects(basket, { x: 150, y: 1010, width: 0, height: 20 }),
    ).toBe(false);
  });
});
