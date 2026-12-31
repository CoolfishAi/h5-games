import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  penaltyKickEngineParamsSchema,
  penaltyKickManifest,
  resolvePenaltyKickSkin,
} from "../src/manifest.js";
import { renderPenaltyKickCanvas } from "../src/renderer.js";
import {
  DEFAULT_GOAL_BOUNDS,
  createPenaltyKickSimulation,
  isCornerGoalX,
} from "../src/simulation.js";
import {
  penaltyKickModule,
  resolvePenaltyBackdropMode,
  shouldAcceptPenaltyInput,
  shouldAssignPenaltyRelativePosition,
} from "../src/index.js";

function createRecordingCtx() {
  const counts = {
    arcTo: 0,
    arc: 0,
    ellipse: 0,
    fillRect: 0,
    drawImage: 0,
    fillText: 0,
    stroke: 0,
    translate: 0,
    save: 0,
    restore: 0,
    clearRect: 0,
    setTransform: 0,
  };
  const drawnTexts: string[] = [];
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
    translate: () => {
      counts.translate += 1;
    },
    rotate: () => {},
    scale: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arcTo: () => {
      counts.arcTo += 1;
    },
    arc: () => {
      counts.arc += 1;
    },
    ellipse: () => {
      counts.ellipse += 1;
    },
    closePath: () => {},
    fill: () => {},
    stroke: () => {
      counts.stroke += 1;
    },
    fillText: (text: string) => {
      counts.fillText += 1;
      drawnTexts.push(text);
    },
    drawImage: () => {
      counts.drawImage += 1;
    },
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    counts,
    drawnTexts,
    colorStops,
  };
}

describe("@h5-games/game-penalty-kick", () => {
  it("validates strict engine params, canonical skin slots, and transparent backdrop mode", () => {
    expect(
      penaltyKickEngineParamsSchema.safeParse({
        cornerPoints: 30,
        goalPoints: 20,
        keeperSpeed: 160,
      }).success,
    ).toBe(true);
    expect(
      penaltyKickEngineParamsSchema.safeParse({ keeperSpeed: 500 }).success,
    ).toBe(false);
    expect(
      penaltyKickEngineParamsSchema.safeParse({ unknown: true }).success,
    ).toBe(false);

    expect(penaltyKickManifest.tier).not.toBe("heavy");
    const keys = penaltyKickManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "ballImage",
        "keeperImage",
        "goalAccent",
      ]),
    );
    expect(resolvePenaltyBackdropMode(resolvePenaltyKickSkin({ bgImage: "" }))).toBe("gradient");
    expect(
      resolvePenaltyBackdropMode(
        resolvePenaltyKickSkin({ bgImage: "/assets/nano-banana/penalty-kick-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignPenaltyRelativePosition("static")).toBe(true);
    expect(shouldAssignPenaltyRelativePosition("absolute")).toBe(false);
    expect(shouldAcceptPenaltyInput("running", true)).toBe(false);
    expect(shouldAcceptPenaltyInput("running", false, { tagName: "INPUT" })).toBe(false);
    expect(shouldAcceptPenaltyInput("running", false, { tagName: "BUTTON" })).toBe(false);
    expect(shouldAcceptPenaltyInput("running", false, { tagName: "A" })).toBe(false);
    expect(shouldAcceptPenaltyInput("running", false, { isContentEditable: true })).toBe(false);
    expect(
      shouldAcceptPenaltyInput("running", false, {
        tagName: "SPAN",
        closest: (sel: string) => (sel.includes("button") ? {} : null),
      }),
    ).toBe(false);
  });

  it("scores corner/center goals, awards hat-trick streak bonus, triggers shake/net-ripple/popups, handles keeper saves and 280ms reload", () => {
    expect(isCornerGoalX(160, DEFAULT_GOAL_BOUNDS)).toBe(true);
    expect(isCornerGoalX(375, DEFAULT_GOAL_BOUNDS)).toBe(false);

    const sim = createPenaltyKickSimulation({
      durationSec: 25,
      cornerPoints: 30,
      goalPoints: 20,
      keeperSpeed: 160,
      reloadMs: 280,
      flightMs: 300,
    });
    sim.start();

    // Shoot corner left while keeper is on right -> corner goal + screen shake + net ripple + popup
    sim.setKeeperPositionForTest(540, -1);
    expect(sim.shootLane("left")).toBe(true);
    expect(sim.shootLane("right")).toBe(false); // blocked while flying
    let events = sim.step(310);
    expect(events.some((e) => e.kind === "goal" && e.corner)).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().ballPhase).toBe("reloading");
    expect(sim.getSnapshot().shakeSec).toBeGreaterThan(0);
    expect(sim.getSnapshot().netRippleSec).toBeGreaterThan(0);
    expect(sim.getSnapshot().trail.length).toBeGreaterThanOrEqual(3);
    expect(
      sim.getSnapshot().popups.some((p) => p.text.includes("死角绝杀")),
    ).toBe(true);

    // Finish 280ms reload
    sim.step(290);
    expect(sim.getSnapshot().ballPhase).toBe("ready");

    // Center goal (+20)
    sim.setKeeperPositionForTest(540, -1);
    expect(sim.shootLane("center")).toBe(true);
    sim.step(310);
    expect(sim.getSnapshot().score).toBe(50);
    expect(sim.getSnapshot().combo).toBe(2);
    expect(
      sim.getSnapshot().popups.some((p) => p.text.includes("+20 破门!")),
    ).toBe(true);
    sim.step(290);

    // Hat-trick corner goal (+30 + 5 = 35)
    sim.setKeeperPositionForTest(540, -1);
    expect(sim.shootLane("left")).toBe(true);
    events = sim.step(310);
    expect(events.some((e) => e.kind === "goal" && e.hatTrickBonus)).toBe(true);
    expect(sim.getSnapshot().score).toBe(85);
    expect(
      sim.getSnapshot().popups.some((p) => p.text.includes("帽子戏法")),
    ).toBe(true);
    sim.step(290);

    // Keeper save resets combo, triggers shake + "扑救!" popup without premature end
    sim.setKeeperPositionForTest(375, 1);
    expect(sim.shootLane("center")).toBe(true);
    events = sim.step(310);
    expect(events.some((e) => e.kind === "saved")).toBe(true);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().shakeSec).toBeGreaterThan(0);
    expect(sim.getSnapshot().popups.some((p) => p.text === "扑救!")).toBe(true);
    expect(sim.getSnapshot().status).toBe("running");
  });

  it("finishes cleanly at timer expiration, clamps score <= 2000, and avoids ctx.roundRect", () => {
    const sim = createPenaltyKickSimulation({
      durationSec: 25,
      cornerPoints: 45,
      reloadMs: 100,
      flightMs: 100,
    });
    sim.start();
    for (let i = 0; i < 80; i += 1) {
      sim.setKeeperPositionForTest(540, -1);
      sim.shootLane("left");
      sim.step(120);
      sim.step(120);
    }
    expect(sim.getSnapshot().score).toBeLessThanOrEqual(2000);
    let finished: { durationMs: number } | null = null;
    for (let i = 0; i < 100; i += 1) {
      for (const ev of sim.step(100)) {
        if (ev.kind === "finish") finished = ev;
      }
    }
    expect(finished).not.toBeNull();
    expect(finished!.durationMs).toBeGreaterThanOrEqual(24_900);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders screen shake, curved ball trail, net ripple pulse, confetti particles, and guards non-drawable sprites", () => {
    const sim = createPenaltyKickSimulation({
      durationSec: 25,
      cornerPoints: 30,
      goalPoints: 20,
      reloadMs: 280,
      flightMs: 300,
    });
    sim.start();
    sim.setKeeperPositionForTest(540, -1);
    sim.shootLane("left");
    // Step to impact so netRippleSec, shakeSec, curved trail, and popup are active
    sim.step(150);
    sim.step(160);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 178,
      y: 298,
      count: 24,
      colors: ["#FACC15", "#22C55E", "#38BDF8", "#FFFFFF"],
      shapes: ["star", "rect", "circle"],
    });
    particles.update(1 / 60);
    expect(particles.getActiveCount()).toBe(24);

    const { ctx, counts, drawnTexts } = createRecordingCtx();
    expect("roundRect" in ctx).toBe(false);

    const nonDrawable: AssetImageLike = {
      src: "/fake.png",
      onload: null,
      onerror: null,
      naturalWidth: 128,
      naturalHeight: 128,
    };
    const images = new Map<string, AssetImageLike>([
      ["ballImage", nonDrawable],
      ["keeperImage", nonDrawable],
    ]);

    renderPenaltyKickCanvas({
      ctx,
      snapshot: sim.getSnapshot(),
      skin: resolvePenaltyKickSkin({ bgImage: "" }),
      images,
      particles,
    });

    // Keeper fallback + popups rendered via drawRoundedRectPath (arcTo), never ctx.roundRect
    expect(counts.arcTo).toBeGreaterThanOrEqual(8);
    expect(counts.translate).toBeGreaterThan(0);
    expect(counts.fillText).toBeGreaterThanOrEqual(1);
    expect(drawnTexts.some((t) => t.includes("死角绝杀"))).toBe(true);
    // Non-drawable sprites safely fall back without calling ctx.drawImage
    expect(counts.drawImage).toBe(0);
    expect(counts.save).toBe(counts.restore);

    particles.update(2.0);
    expect(particles.getActiveCount()).toBe(0);
  });

  it("mounts via createCanvasStage, hot-reloads skin, resets swipe on pointercancel, handles pause/resume/keys, and cleans up on destroy", () => {
    vi.useFakeTimers();
    const winListeners = new Map<string, Set<(e: unknown) => void>>();
    const canvasListeners = new Map<string, Set<(e: unknown) => void>>();
    const { ctx, counts, colorStops } = createRecordingCtx();

    const stubCanvas = {
      style: { cssText: "", width: "", height: "", position: "", inset: "" },
      width: 0,
      height: 0,
      parentElement: null as unknown,
      attrs: new Map<string, string>(),
      setAttribute(k: string, v: string) {
        this.attrs.set(k, v);
      },
      setPointerCapture: vi.fn(),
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
    const stubWin = {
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
    const stubContainer = {
      style: { position: "static" },
      textContent: "",
      clientWidth: 375,
      clientHeight: 500,
      ownerDocument: {
        defaultView: stubWin,
        createElement: () => stubCanvas,
      },
      appendChild(el: typeof stubCanvas) {
        el.parentElement = this;
      },
      removeChild(el: typeof stubCanvas) {
        el.parentElement = null;
      },
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 375,
        height: 500,
      }),
    };

    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-penalty-kick",
      engineId: "penalty-kick",
      title: "绿茵点球大战",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#16A34A", bgImage: "" },
      rules: { maxPlaysPerDay: 5, gameDurationSec: 15, rulesText: ["规则"] },
      share: {
        title: "绿茵点球大战",
        description: "描述",
        imageUrl: "/assets/saas/cover-penalty-kick.jpg",
      },
      prizes: [
        {
          prizeId: "pk-p1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 100,
        },
      ],
      engineParams: {
        cornerPoints: 30,
        goalPoints: 20,
        keeperSpeed: 160,
      },
    });

    const runtime = penaltyKickModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });
    if (runtime instanceof Promise) {
      throw new Error("Expected synchronous GameRuntime");
    }

    try {
      expect(stubContainer.style.position).toBe("relative");
      expect(stubCanvas.parentElement).toBe(stubContainer);
      expect(stubCanvas.attrs.get("aria-label")).toBe(penaltyKickManifest.name);
      expect(counts.setTransform).toBeGreaterThan(0);

      // Skin hot reload updates gradient & repaints
      const rendersBeforeSkin = counts.clearRect;
      runtime.applySkin({
        themeBgTop: "#102030",
        themeBgBottom: "#051018",
        accentColor: "#38BDF8",
        bgImage: "",
      });
      expect(counts.clearRect).toBeGreaterThan(rendersBeforeSkin);
      expect(colorStops.some((s) => s.color === "#102030")).toBe(true);
      expect(colorStops.some((s) => s.color === "#051018")).toBe(true);

      runtime.setMuted(false);
      runtime.setMuted(true);

      runtime.start();
      vi.advanceTimersByTime(120);
      expect(emitted.some((e) => e.kind === "progress")).toBe(true);

      // Verify pointercancel clears swipeStart so a stray pointerup does NOT shoot
      const scoreEventsBeforeCancel = emitted.filter(
        (e) => e.kind === "score",
      ).length;
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({
          clientX: 188,
          clientY: 410,
          pointerId: 7,
          target: { tagName: "CANVAS" },
        });
      }
      for (const fn of canvasListeners.get("pointercancel") ?? []) {
        fn({ clientX: 188, clientY: 360, pointerId: 7 });
      }
      for (const fn of canvasListeners.get("pointerup") ?? []) {
        fn({ clientX: 90, clientY: 160, pointerId: 7 });
      }
      vi.advanceTimersByTime(450);
      expect(emitted.filter((e) => e.kind === "score").length).toBe(
        scoreEventsBeforeCancel,
      );

      // Clean flick after pointercancel shoots and resolves to a score event (goal or save)
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({
          clientX: 188,
          clientY: 410,
          pointerId: 8,
          target: { tagName: "CANVAS" },
        });
      }
      for (const fn of canvasListeners.get("pointerup") ?? []) {
        fn({ clientX: 80, clientY: 150, pointerId: 8 });
      }
      vi.advanceTimersByTime(420);
      expect(emitted.filter((e) => e.kind === "score").length).toBeGreaterThan(
        scoreEventsBeforeCancel,
      );

      // Wait reload, test pause blocks keydown, resume re-enables keydown
      vi.advanceTimersByTime(350);
      runtime.pause();
      const blockedPrevent = vi.fn();
      for (const fn of winListeners.get("keydown") ?? []) {
        fn({
          code: "KeyA",
          target: { tagName: "DIV" },
          preventDefault: blockedPrevent,
        });
      }
      expect(blockedPrevent).not.toHaveBeenCalled();

      runtime.resume();
      const allowedPrevent = vi.fn();
      for (const fn of winListeners.get("keydown") ?? []) {
        fn({
          code: "KeyD",
          target: { tagName: "DIV" },
          preventDefault: allowedPrevent,
        });
      }
      expect(allowedPrevent).toHaveBeenCalledTimes(1);

      runtime.reset();
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }

    // Verify clean teardown and post-destroy idempotency
    expect(stubCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointerup")?.size ?? 0).toBe(0);
    expect(canvasListeners.get("pointercancel")?.size ?? 0).toBe(0);
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);
    const rendersAtDestroy = counts.clearRect;
    runtime.applySkin({ themeBgTop: "#000000", bgImage: "" });
    runtime.start();
    expect(counts.clearRect).toBe(rendersAtDestroy);
  });
});
