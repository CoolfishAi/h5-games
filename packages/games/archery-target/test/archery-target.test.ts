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
    setLineDash: () => {},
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

describe("@h5-games/game-archery-target", () => {
  it("validates strict params, canonical skin slots, and backdrop transparency", () => {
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

    expect(archeryTargetManifest.tier).not.toBe("heavy");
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

  it("scores bullseye, inner, outer, streak bonus, popups, shake/ripple, handles misses safely, and guards pause/editable", () => {
    const sim = createArcheryTargetSimulation({
      durationSec: 25,
      bullseyePoints: 30,
      innerPoints: 20,
      outerPoints: 10,
      targetSpeed: 180,
    });
    expect(sim.fireArrow()).toBe(false);
    sim.start();

    // 1) Bullseye hit (+30), sets shakeSec, hitRippleSec, arrowTrail, and "+30 靶心!" popup
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    expect(sim.fireArrow()).toBe(true);
    expect(sim.fireArrow()).toBe(false); // arrow in flight guard
    const ev1 = sim.step(200);
    expect(ev1.some((e) => e.kind === "hit" && e.ring === "bullseye")).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(1);
    expect(sim.getSnapshot().shakeSec).toBeGreaterThan(0);
    expect(sim.getSnapshot().hitRippleSec).toBeGreaterThan(0);
    expect(sim.getSnapshot().arrowTrail.length).toBeGreaterThanOrEqual(2);
    expect(
      sim.getSnapshot().popups.some((p) => p.text.includes("+30 靶心!")),
    ).toBe(true);

    // 2) Wait reload and hit consecutive bullseye (+30 + 5 streak = +35 -> 65) + x2 连击 popup
    sim.step(300);
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    expect(sim.fireArrow()).toBe(true);
    const ev2 = sim.step(200);
    expect(ev2.some((e) => e.kind === "hit" && e.ring === "bullseye")).toBe(true);
    expect(sim.getSnapshot().score).toBe(65);
    expect(sim.getSnapshot().combo).toBe(2);
    expect(
      sim.getSnapshot().popups.some((p) => p.text === "x2 连击"),
    ).toBe(true);

    // 3) Inner ring hit (+20 -> 85, combo 3 -> x3 连击 popup)
    sim.step(300);
    const speed3 = 180 * (1 + 2 * 0.05);
    sim.setTargetPositionForTest(375 - speed3 * 0.16 - 46);
    expect(sim.fireArrow()).toBe(true);
    const evInner = sim.step(200);
    expect(evInner.some((e) => e.kind === "hit" && e.ring === "inner")).toBe(true);
    expect(sim.getSnapshot().score).toBe(85);
    expect(sim.getSnapshot().combo).toBe(3);
    expect(
      sim.getSnapshot().popups.some((p) => p.text === "x3 连击"),
    ).toBe(true);

    // 4) Outer ring hit (+10 -> 95, combo 4)
    sim.step(300);
    const speed4 = 180 * (1 + 3 * 0.05);
    sim.setTargetPositionForTest(375 - speed4 * 0.16 - 82);
    expect(sim.fireArrow()).toBe(true);
    const evOuter = sim.step(200);
    expect(evOuter.some((e) => e.kind === "hit" && e.ring === "outer")).toBe(true);
    expect(sim.getSnapshot().score).toBe(95);
    expect(sim.getSnapshot().combo).toBe(4);

    // 5) Miss far left resets combo without ending game
    sim.step(300);
    sim.setTargetPositionForTest(160);
    expect(sim.fireArrow()).toBe(true);
    const missEvs = sim.step(200);
    expect(missEvs.some((e) => e.kind === "miss")).toBe(true);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // 6) Pause & editable / interactive target guards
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
        tagName: "DIV",
        getAttribute: (name: string) => (name === "role" ? "button" : null),
      }),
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

  it("renders screen shake, arrow trail, hit ring ripple, particles, popups without ctx.roundRect and guards non-drawable images", () => {
    const sim = createArcheryTargetSimulation({
      durationSec: 25,
      bullseyePoints: 30,
      targetSpeed: 180,
    });
    sim.start();
    sim.setTargetPositionForTest(375 - 180 * 0.16);
    sim.fireArrow();
    // Advance mid-flight so active arrow + trail render, then impact so ripple + shake + popup render
    sim.step(80);
    sim.step(110);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 375,
      y: 330,
      count: 18,
      colors: ["#FACC15", "#FDE047", "#FFFFFF"],
      shapes: ["star", "circle"],
    });
    particles.update(1 / 60);
    expect(particles.getActiveCount()).toBe(18);

    const { ctx, counts, drawnTexts } = createRecordingCtx();
    expect("roundRect" in ctx).toBe(false);

    const nonDrawable: AssetImageLike = {
      src: "/fake-arrow.png",
      onload: null,
      onerror: null,
      naturalWidth: 59,
      naturalHeight: 256,
    };
    const images = new Map<string, AssetImageLike>([
      ["arrowImage", nonDrawable],
    ]);

    // Step through reload so nocked arrow is also rendered against the non-drawable image
    const snap = sim.getSnapshot();
    expect(snap.shakeSec).toBeGreaterThan(0);
    expect(snap.hitRippleSec).toBeGreaterThan(0);

    renderArcheryTargetCanvas({
      ctx,
      snapshot: snap,
      skin: resolveArcheryTargetSkin({ bgImage: "" }),
      images,
      particles,
    });

    // Rounded rail + popups via drawRoundedRectPath (arcTo), never ctx.roundRect
    expect(counts.arcTo).toBeGreaterThanOrEqual(8);
    expect(counts.translate).toBeGreaterThan(0);
    expect(counts.fillText).toBeGreaterThanOrEqual(1);
    expect(drawnTexts.some((t) => t.includes("+30 靶心!"))).toBe(true);
    // Non-drawable plain object rejected by isDrawableImage -> safe fallback
    expect(counts.drawImage).toBe(0);
    expect(counts.save).toBe(counts.restore);

    particles.update(2.0);
    expect(particles.getActiveCount()).toBe(0);
  });

  it("mounts on createCanvasStage, hot-reloads skin via SkinSpriteBank, supports setMuted/pause/resume/reset, guards inputs, and cleans up on destroy", () => {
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
      activityId: "act-archery-target",
      engineId: "archery-target",
      title: "神箭手射靶",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#15803D", bgImage: "" },
      rules: { maxPlaysPerDay: 5, gameDurationSec: 15, rulesText: ["规则"] },
      share: {
        title: "神箭手射靶",
        description: "描述",
        imageUrl: "/assets/saas/cover-archery-target.jpg",
      },
      prizes: [
        {
          prizeId: "at-p1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 100,
        },
      ],
      engineParams: {
        bullseyePoints: 30,
        innerPoints: 20,
        outerPoints: 10,
        targetSpeed: 180,
      },
    });

    const runtime = archeryTargetModule.mount({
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
      expect(stubCanvas.attrs.get("aria-label")).toBe(archeryTargetManifest.name);
      expect(counts.setTransform).toBeGreaterThan(0);

      // Hot-reload skin updates gradient colors and repaints
      const rendersBeforeSkin = counts.clearRect;
      runtime.applySkin({
        themeBgTop: "#123456",
        themeBgBottom: "#654321",
        accentColor: "#F97316",
        bgImage: "",
      });
      expect(counts.clearRect).toBeGreaterThan(rendersBeforeSkin);
      expect(colorStops.some((s) => s.color === "#123456")).toBe(true);
      expect(colorStops.some((s) => s.color === "#654321")).toBe(true);

      // Mute toggle works without throwing
      runtime.setMuted(false);
      runtime.setMuted(true);

      // Start & advance loop
      runtime.start();
      vi.advanceTimersByTime(160);
      expect(emitted.some((e) => e.kind === "progress")).toBe(true);

      // Editable/button target keydown ignored
      const blockedPrevent = vi.fn();
      for (const fn of winListeners.get("keydown") ?? []) {
        fn({
          code: "Space",
          target: { tagName: "BUTTON" },
          preventDefault: blockedPrevent,
        });
      }
      expect(blockedPrevent).not.toHaveBeenCalled();

      // Pause blocks keyboard fire
      runtime.pause();
      for (const fn of winListeners.get("keydown") ?? []) {
        fn({
          code: "Space",
          target: { tagName: "DIV" },
          preventDefault: blockedPrevent,
        });
      }
      expect(blockedPrevent).not.toHaveBeenCalled();

      // Resume allows keyboard fire (Space) and pointer fire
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

      vi.advanceTimersByTime(450);
      for (const fn of canvasListeners.get("pointerdown") ?? []) {
        fn({ clientX: 180, clientY: 300, target: { tagName: "CANVAS" } });
      }
      vi.advanceTimersByTime(260);
      expect(emitted.some((e) => e.kind === "score")).toBe(true);

      runtime.reset();
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }

    // Verify clean teardown and post-destroy idempotency
    expect(stubCanvas.parentElement).toBeNull();
    expect(canvasListeners.get("pointerdown")?.size ?? 0).toBe(0);
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);
    const rendersAtDestroy = counts.clearRect;
    runtime.applySkin({ themeBgTop: "#000000", bgImage: "" });
    runtime.start();
    expect(counts.clearRect).toBe(rendersAtDestroy);
  });
});
