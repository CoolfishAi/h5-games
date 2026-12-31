import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem } from "@h5-games/canvas-kit";
import {
  ActivitySnapshotSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  DEFAULT_SPACE_SHOOTER_SKIN,
  resolveSpaceShooterSkin,
  spaceShooterEngineParamsSchema,
  spaceShooterManifest,
} from "../src/manifest.js";
import { renderSpaceShooterCanvas } from "../src/renderer.js";
import { createSpaceShooterSimulation } from "../src/simulation.js";
import {
  resolveSpaceShooterBackdropMode,
  shouldAcceptSpaceShooterInput,
  shouldAssignSpaceShooterRelativePosition,
  spaceShooterModule,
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
    fillText: noop,
    drawImage: noop,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    shadowColor: "",
    shadowBlur: 0,
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    globalAlpha: 1,
    // Deliberately NO roundRect method (legacy WeChat WebView compatibility)
  } as unknown as CanvasRenderingContext2D;
  return { ctx, arcTo, fill, fillRect, setTransform, colorStops };
}

describe("@h5-games/game-space-shooter", () => {
  it("validates strict engineParams, canonical skin slots, and backdrop mode", () => {
    expect(spaceShooterManifest.tier).toBeUndefined();
    expect(
      spaceShooterEngineParamsSchema.safeParse({
        enemyPoints: 10,
        bossPoints: 30,
        hitPenalty: 15,
      }).success,
    ).toBe(true);
    expect(
      spaceShooterEngineParamsSchema.safeParse({ bossPoints: 99 }).success,
    ).toBe(false);
    expect(
      spaceShooterEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = spaceShooterManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "shipImage",
        "enemyImage",
        "bossImage",
        "laserColor",
      ]),
    );
    expect(
      resolveSpaceShooterBackdropMode(resolveSpaceShooterSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveSpaceShooterBackdropMode(
        resolveSpaceShooterSkin({ bgImage: "https://example.com/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignSpaceShooterRelativePosition("static")).toBe(true);
    expect(shouldAcceptSpaceShooterInput("running", true)).toBe(false);
    expect(
      shouldAcceptSpaceShooterInput("running", false, { tagName: "TEXTAREA" }),
    ).toBe(false);
    expect(
      shouldAcceptSpaceShooterInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptSpaceShooterInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptSpaceShooterInput("running", false, {
        isContentEditable: true,
      }),
    ).toBe(false);
    expect(
      shouldAcceptSpaceShooterInput("running", false, {
        tagName: "DIV",
        getAttribute: (name: string) => (name === "role" ? "button" : null),
      }),
    ).toBe(false);
    expect(
      shouldAcceptSpaceShooterInput("running", false, {
        tagName: "SPAN",
        closest: () => ({ tagName: "BUTTON" }),
      }),
    ).toBe(false);
    expect(
      shouldAcceptSpaceShooterInput("running", false, { tagName: "CANVAS" }),
    ).toBe(true);
  });

  it("auto-fires lasers, destroys drones and 3-HP motherships, handles 800ms shield blink, and clamps <= 2000", () => {
    const sim = createSpaceShooterSimulation({
      durationSec: 25,
      enemyPoints: 10,
      bossPoints: 30,
      hitPenalty: 15,
    });
    sim.start();

    // Auto-fire after 170ms
    const fireEvs = [
      ...sim.step(50),
      ...sim.step(50),
      ...sim.step(50),
      ...sim.step(50),
    ];
    expect(fireEvs.some((e) => e.kind === "laser_fired")).toBe(true);

    // Destroy drone (+10)
    sim.spawnEnemyForTest("drone", 375, 420, 0);
    sim.spawnBoltForTest(375, 425);
    let evs = sim.step(16);
    expect(
      evs.some((e) => e.kind === "enemy_destroyed" && e.enemyKind === "drone"),
    ).toBe(true);
    expect(sim.getSnapshot().score).toBe(10);

    // 3-HP mothership takes 3 hits (+30), emitting enemy_hit on non-lethal impacts
    sim.spawnEnemyForTest("boss", 220, 320, 0);
    sim.spawnBoltForTest(220, 325);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "enemy_destroyed")).toBe(false);
    expect(
      evs.some((e) => e.kind === "enemy_hit" && e.enemyKind === "boss"),
    ).toBe(true);
    sim.spawnBoltForTest(220, 325);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "enemy_destroyed")).toBe(false);
    expect(evs.some((e) => e.kind === "enemy_hit")).toBe(true);
    sim.spawnBoltForTest(220, 325);
    evs = sim.step(16);
    expect(
      evs.some((e) => e.kind === "enemy_destroyed" && e.enemyKind === "boss"),
    ).toBe(true);
    expect(sim.getSnapshot().score).toBe(40);
    expect(sim.getSnapshot().combo).toBe(2);

    // Player collision -> -15, combo reset, 800ms shield
    sim.setShipX(375);
    sim.spawnEnemyForTest("drone", 375, 824, 0);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "player_hit")).toBe(true);
    expect(sim.getSnapshot().score).toBe(25);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().shieldSec).toBeGreaterThan(0.7);

    // Second collision during shield ignored
    sim.spawnEnemyForTest("drone", 375, 824, 0);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "player_hit")).toBe(false);
    expect(sim.getSnapshot().score).toBe(25);

    // Clamp at 2000
    for (let i = 0; i < 80; i += 1) {
      sim.spawnEnemyForTest("boss", 180, 300, 0);
      sim.spawnBoltForTest(180, 305);
      sim.spawnBoltForTest(180, 305);
      sim.spawnBoltForTest(180, 305);
      sim.step(16);
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes at durationSec >= 1500ms and avoids ctx.roundRect", () => {
    const sim = createSpaceShooterSimulation({ durationSec: 25 });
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

  it("renders without ctx.roundRect (legacy WeChat WebView safety) and integrates ParticleSystem bursts", () => {
    const sim = createSpaceShooterSimulation({ durationSec: 25 });
    sim.start();
    // Create active bolts, a drone, a damaged boss (for HP bar), and a popup
    sim.spawnEnemyForTest("drone", 220, 400, 0);
    sim.spawnBoltForTest(220, 405);
    sim.spawnEnemyForTest("boss", 520, 260, 0);
    sim.spawnBoltForTest(520, 265);
    sim.spawnBoltForTest(375, 560);
    sim.step(16);

    const snapshot = sim.getSnapshot();
    expect(snapshot.bolts.length).toBeGreaterThan(0);
    expect(snapshot.enemies.some((e) => e.kind === "boss")).toBe(true);
    expect(snapshot.popups.length).toBeGreaterThan(0);

    const baselineMock = createLegacyCanvasContextMock();
    expect("roundRect" in baselineMock.ctx).toBe(false);
    const emptyParticles = new ParticleSystem({ maxParticles: 96 });
    expect(() =>
      renderSpaceShooterCanvas({
        ctx: baselineMock.ctx,
        snapshot,
        skin: { ...DEFAULT_SPACE_SHOOTER_SKIN, bgImage: "" },
        images: new Map(),
        particles: emptyParticles,
      }),
    ).not.toThrow();
    expect(baselineMock.arcTo).toHaveBeenCalled();

    const activeMock = createLegacyCanvasContextMock();
    const activeParticles = new ParticleSystem({ maxParticles: 96 });
    // Plasma thruster + laser impact + explosion particles
    activeParticles.burst({
      x: snapshot.shipX,
      y: snapshot.shipY + 42,
      count: 6,
      colors: ["#38BDF8", "#3B82F6", "#FFFFFF"],
      shapes: ["circle", "rect"],
    });
    activeParticles.burst({
      x: 520,
      y: 260,
      count: 14,
      colors: ["#FACC15", "#F97316", "#FFFFFF"],
      shapes: ["star", "circle", "rect"],
    });
    activeParticles.update(0.05);
    expect(activeParticles.getActiveCount()).toBe(20);

    renderSpaceShooterCanvas({
      ctx: activeMock.ctx,
      snapshot,
      skin: { ...DEFAULT_SPACE_SHOOTER_SKIN, bgImage: "" },
      images: new Map(),
      particles: activeParticles,
    });
    const baselineDraws =
      baselineMock.fill.mock.calls.length +
      baselineMock.fillRect.mock.calls.length;
    const activeDraws =
      activeMock.fill.mock.calls.length +
      activeMock.fillRect.mock.calls.length;
    expect(activeDraws).toBeGreaterThan(baselineDraws);
  });

  it("mounts via createCanvasStage, hot-reloads skin via SkinSpriteBank, guards inputs, and cleans up", () => {
    const winListeners = new Map<string, Set<(e: unknown) => void>>();
    const canvasListeners = new Map<string, Set<(e: unknown) => void>>();
    const { ctx, colorStops, fill, fillRect, setTransform } =
      createLegacyCanvasContextMock();

    const fakeCanvas = {
      width: 0,
      height: 0,
      style: { cssText: "", width: "", height: "" },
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
      activityId: "act-space-test",
      title: "星际打飞机测试",
      engineId: "space-shooter",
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

    const runtime = spaceShooterModule.mount({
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
    expect(fakeCanvas.attrs.get("aria-label")).toBe(spaceShooterManifest.name);
    expect(setTransform).toHaveBeenCalled();

    runtime.applySkin({
      themeBgTop: "#112233",
      themeBgBottom: "#332211",
      bgImage: "",
    });
    expect(colorStops.some((stop) => stop.color === "#112233")).toBe(true);
    expect(colorStops.some((stop) => stop.color === "#332211")).toBe(true);

    runtime.start();

    // Button / editable targets must not trigger movement or preventDefault
    const blockedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "ArrowLeft",
        target: { tagName: "BUTTON" },
        preventDefault: blockedPrevent,
      });
    }
    expect(blockedPrevent).not.toHaveBeenCalled();

    // Paused state blocks ArrowLeft
    runtime.pause();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "ArrowLeft",
        target: { tagName: "DIV" },
        preventDefault: blockedPrevent,
      });
    }
    expect(blockedPrevent).not.toHaveBeenCalled();

    // Resume + ArrowLeft is handled
    runtime.resume();
    const allowedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "ArrowLeft",
        target: { tagName: "DIV" },
        preventDefault: allowedPrevent,
      });
    }
    expect(allowedPrevent).toHaveBeenCalledTimes(1);

    // Pointer drag + release works without throwing
    for (const fn of canvasListeners.get("pointerdown") ?? []) {
      fn({ clientX: 100, clientY: 300, pointerId: 1, target: { tagName: "CANVAS" } });
    }
    for (const fn of canvasListeners.get("pointermove") ?? []) {
      fn({ clientX: 250, clientY: 300, pointerId: 1 });
    }
    for (const fn of canvasListeners.get("pointerup") ?? []) {
      fn({ clientX: 250, clientY: 300, pointerId: 1 });
    }

    runtime.destroy();
    expect(fakeCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointermove")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointerup")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointercancel")?.size ?? 0).toBe(0);
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);
    expect(winListeners.get("keyup")?.size ?? 0).toBe(0);

    // Deterministic fixed-loop check: plasma thruster & auto-fire particles render during gameplay
    vi.useFakeTimers();
    try {
      const loopRuntime = spaceShooterModule.mount({
        container: fakeContainer as unknown as HTMLElement,
        snapshot,
        hostEnv: "wechat",
        muted: true,
        emit: (ev) => emitted.push(ev),
      });
      if (loopRuntime instanceof Promise) {
        throw new Error("Expected synchronous GameRuntime");
      }
      loopRuntime.start();
      const drawsBeforeTick =
        fill.mock.calls.length + fillRect.mock.calls.length;
      vi.advanceTimersByTime(220);
      const drawsAfterTick =
        fill.mock.calls.length + fillRect.mock.calls.length;
      expect(drawsAfterTick).toBeGreaterThan(drawsBeforeTick);

      // Measure single repaint with active thruster/laser particles vs after reset()
      const withParticlesStart =
        fill.mock.calls.length + fillRect.mock.calls.length;
      loopRuntime.applySkin({
        themeBgTop: "#112233",
        themeBgBottom: "#332211",
        bgImage: "",
      });
      const drawsWithParticles =
        fill.mock.calls.length + fillRect.mock.calls.length - withParticlesStart;

      loopRuntime.reset();
      const afterResetStart =
        fill.mock.calls.length + fillRect.mock.calls.length;
      loopRuntime.applySkin({
        themeBgTop: "#112233",
        themeBgBottom: "#332211",
        bgImage: "",
      });
      const drawsAfterReset =
        fill.mock.calls.length + fillRect.mock.calls.length - afterResetStart;
      expect(drawsWithParticles).toBeGreaterThan(drawsAfterReset);

      loopRuntime.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
