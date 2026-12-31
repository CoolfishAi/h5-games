import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem } from "@h5-games/canvas-kit";
import {
  ActivitySnapshotSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  DEFAULT_FISHING_JOY_SKIN,
  fishingJoyEngineParamsSchema,
  fishingJoyManifest,
  resolveFishingJoySkin,
} from "../src/manifest.js";
import { renderFishingJoyCanvas } from "../src/renderer.js";
import { createFishingJoySimulation } from "../src/simulation.js";
import {
  fishingJoyModule,
  resolveFishingJoyBackdropMode,
  shouldAcceptFishingJoyInput,
  shouldAssignFishingJoyRelativePosition,
} from "../src/index.js";

function createLegacyCanvasContextMock() {
  const colorStops: Array<{ offset: number; color: string }> = [];
  const noop = () => {};
  const grad = {
    addColorStop: vi.fn((offset: number, color: string) => {
      colorStops.push({ offset, color });
    }),
  };
  const arcTo = vi.fn();
  const fill = vi.fn();
  const fillRect = vi.fn();
  const setTransform = vi.fn();
  const ctx = {
    save: noop,
    restore: noop,
    setTransform,
    clearRect: noop,
    createLinearGradient: () => grad,
    fillRect,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arcTo,
    closePath: noop,
    arc: noop,
    ellipse: noop,
    fill,
    stroke: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    fillText: noop,
    drawImage: noop,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    globalAlpha: 1,
    // Deliberately NO roundRect method (legacy WeChat WebView compatibility)
  } as unknown as CanvasRenderingContext2D;
  return { ctx, arcTo, fill, fillRect, setTransform, colorStops };
}

describe("@h5-games/game-fishing-joy", () => {
  it("validates strict engine params, canonical skin slots, and backdrop mode", () => {
    expect(fishingJoyManifest.tier).toBeUndefined();
    expect(
      fishingJoyEngineParamsSchema.safeParse({
        fishPoints: 10,
        koiPoints: 30,
        pufferPenalty: 15,
      }).success,
    ).toBe(true);
    expect(
      fishingJoyEngineParamsSchema.safeParse({ fishPoints: 99 }).success,
    ).toBe(false);
    expect(
      fishingJoyEngineParamsSchema.safeParse({ unknown: 1 }).success,
    ).toBe(false);

    const keys = fishingJoyManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "fishImage",
        "koiImage",
        "pufferImage",
        "netColor",
      ]),
    );
    expect(
      resolveFishingJoyBackdropMode(resolveFishingJoySkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveFishingJoyBackdropMode(
        resolveFishingJoySkin({
          bgImage: "/assets/nano-banana/fishing-joy-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignFishingJoyRelativePosition("static")).toBe(true);
    expect(shouldAcceptFishingJoyInput("running", true)).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, { tagName: "TEXTAREA" }),
    ).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, { isContentEditable: true }),
    ).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, {
        tagName: "DIV",
        getAttribute: (name: string) => (name === "role" ? "button" : null),
      }),
    ).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, {
        tagName: "SPAN",
        closest: () => ({ tagName: "BUTTON" }),
      }),
    ).toBe(false);
    expect(
      shouldAcceptFishingJoyInput("running", false, { tagName: "CANVAS" }),
    ).toBe(true);
  });

  it("applies multi-catch +5 bonus, penalizes pufferfish without early finish, and clamps score <= 2000", () => {
    const sim = createFishingJoySimulation({
      durationSec: 25,
      fishPoints: 10,
      koiPoints: 30,
      pufferPenalty: 15,
    });

    expect(sim.fireAt(375, 500)).toEqual([]);
    sim.start();
    sim.clearFishes();

    // Two fish in the same net -> 10 + 30 + 5 = 45
    sim.spawnFish({ kind: "clown", x: 360, y: 500, vx: 0 });
    sim.spawnFish({ kind: "koi", x: 400, y: 500, vx: 0 });
    sim.fireAt(380, 500);
    let caughtEv: {
      count: number;
      multiBonus: number;
      points: number;
      hasKoi: boolean;
      x: number;
      y: number;
    } | null = null;
    let sawNetCast = false;
    for (let i = 0; i < 10; i += 1) {
      for (const ev of sim.step(30)) {
        if (ev.kind === "net_cast") sawNetCast = true;
        if (ev.kind === "fish_caught") caughtEv = ev;
      }
    }
    expect(sawNetCast).toBe(true);
    expect(caughtEv).not.toBeNull();
    expect(caughtEv!.count).toBe(2);
    expect(caughtEv!.multiBonus).toBe(5);
    expect(caughtEv!.points).toBe(45);
    expect(caughtEv!.hasKoi).toBe(true);
    expect(caughtEv!.x).toBe(380);
    expect(caughtEv!.y).toBe(500);
    expect(sim.getSnapshot().score).toBe(45);
    expect(sim.getSnapshot().combo).toBe(2);

    // Pufferfish penalty resets combo and never ends early
    sim.clearFishes();
    sim.spawnFish({ kind: "puffer", x: 375, y: 450, vx: 0 });
    sim.fireAt(375, 450);
    let hitPuffer = false;
    for (let i = 0; i < 10; i += 1) {
      if (sim.step(30).some((e) => e.kind === "puffer_hit")) hitPuffer = true;
    }
    expect(hitPuffer).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Pause blocks firing
    sim.pause();
    expect(sim.quickFire()).toEqual([]);
    sim.resume();

    // Ceiling <= 2000
    for (let k = 0; k < 100; k += 1) {
      sim.clearFishes();
      sim.spawnFish({ kind: "koi", x: 375, y: 420, vx: 0 });
      sim.quickFire();
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly when duration expires with durationMs >= 1500 and avoids ctx.roundRect", () => {
    const sim = createFishingJoySimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 260; i += 1) {
      const evs = sim.step(100);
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

  it("renders without ctx.roundRect (legacy WeChat WebView safety) and integrates ParticleSystem bursts", () => {
    const sim = createFishingJoySimulation({ durationSec: 25 });
    sim.start();
    sim.clearFishes();
    sim.spawnFish({ kind: "clown", x: 240, y: 420, vx: 80 });
    sim.spawnFish({ kind: "koi", x: 375, y: 460, vx: -90 });
    sim.spawnFish({ kind: "puffer", x: 540, y: 520, vx: 70 });
    sim.fireAt(240, 420);
    sim.quickFire();

    const snapshot = sim.getSnapshot();
    expect(snapshot.shots.length).toBeGreaterThan(0);
    expect(snapshot.nets.length).toBeGreaterThan(0);
    expect(snapshot.popups.length).toBeGreaterThan(0);

    const baselineMock = createLegacyCanvasContextMock();
    expect("roundRect" in baselineMock.ctx).toBe(false);
    const emptyParticles = new ParticleSystem({ maxParticles: 64 });
    expect(() =>
      renderFishingJoyCanvas({
        ctx: baselineMock.ctx,
        snapshot,
        skin: { ...DEFAULT_FISHING_JOY_SKIN, bgImage: "" },
        images: new Map(),
        particles: emptyParticles,
      }),
    ).not.toThrow();
    expect(baselineMock.arcTo).toHaveBeenCalled();

    const activeMock = createLegacyCanvasContextMock();
    const activeParticles = new ParticleSystem({ maxParticles: 64 });
    activeParticles.burst({
      x: 375,
      y: 460,
      count: 14,
      colors: ["#FDE047", "#38BDF8", "#FFFFFF"],
      gravity: -120,
      shapes: ["star", "circle"],
    });
    activeParticles.update(0.05);
    expect(activeParticles.getActiveCount()).toBe(14);

    renderFishingJoyCanvas({
      ctx: activeMock.ctx,
      snapshot,
      skin: { ...DEFAULT_FISHING_JOY_SKIN, bgImage: "" },
      images: new Map(),
      particles: activeParticles,
    });
    expect(activeMock.fill.mock.calls.length).toBeGreaterThan(
      baselineMock.fill.mock.calls.length,
    );
  });

  it("mounts via createCanvasStage, hot-reloads skin via SkinSpriteBank, guards inputs, and cleans up", () => {
    const winListeners = new Map<string, Set<(e: unknown) => void>>();
    const canvasListeners = new Map<string, Set<(e: unknown) => void>>();
    const { ctx, colorStops, fill, setTransform } = createLegacyCanvasContextMock();

    const fakeCanvas = {
      width: 0,
      height: 0,
      style: { cssText: "", width: "", height: "", cursor: "" },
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
      activityId: "act-fishing-test",
      title: "深海捕鱼测试",
      engineId: "fishing-joy",
      status: "active",
      startsAt: "2026-01-01T00:00:00.000Z",
      endsAt: "2026-12-31T23:59:59.000Z",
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

    const runtime = fishingJoyModule.mount({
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
    expect(fakeCanvas.attrs.get("aria-label")).toBe(fishingJoyManifest.name);
    expect(setTransform).toHaveBeenCalled();

    runtime.applySkin({
      themeBgTop: "#123456",
      themeBgBottom: "#654321",
      bgImage: "",
    });
    expect(colorStops.some((stop) => stop.color === "#123456")).toBe(true);
    expect(colorStops.some((stop) => stop.color === "#654321")).toBe(true);

    runtime.start();
    const scoreCountBefore = emitted.filter((e) => e.kind === "score").length;

    // Button / input targets must be ignored even while running
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "Space",
        target: { tagName: "BUTTON" },
        preventDefault: vi.fn(),
      });
    }
    expect(emitted.filter((e) => e.kind === "score").length).toBe(
      scoreCountBefore,
    );

    // Paused state blocks Space quick-fire
    runtime.pause();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "Space",
        target: { tagName: "DIV" },
        preventDefault: vi.fn(),
      });
    }
    expect(emitted.filter((e) => e.kind === "score").length).toBe(
      scoreCountBefore,
    );

    // Resume + Space triggers quickFire catch, bursts particles, and emits score
    runtime.resume();
    const fillCountBeforeFire = fill.mock.calls.length;
    const preventDefault = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "Space",
        target: { tagName: "DIV" },
        preventDefault,
      });
    }
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(emitted.filter((e) => e.kind === "score").length).toBeGreaterThan(
      scoreCountBefore,
    );

    // Triggering a repaint draws the newly spawned underwater/sparkle particles
    runtime.applySkin({ themeBgTop: "#123456", themeBgBottom: "#654321", bgImage: "" });
    const drawsWithParticles = fill.mock.calls.length - fillCountBeforeFire;

    // Reset clears active particles so subsequent repaint draws fewer fills
    runtime.reset();
    const fillCountAfterReset = fill.mock.calls.length;
    runtime.applySkin({ themeBgTop: "#123456", themeBgBottom: "#654321", bgImage: "" });
    const drawsAfterReset = fill.mock.calls.length - fillCountAfterReset;
    expect(drawsWithParticles).toBeGreaterThan(drawsAfterReset);

    runtime.destroy();
    expect(fakeCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);
  });
});
