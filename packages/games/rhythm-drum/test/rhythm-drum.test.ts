import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_RHYTHM_DRUM_SKIN,
  DRUM_HIT_X,
  createRhythmDrumState,
  engineParamsSchema,
  resolveRhythmDrumBackdropMode,
  resolveRhythmDrumSkin,
  rhythmDrumManifest,
  rhythmDrumModule,
  shouldAcceptRhythmDrumInput,
  shouldAssignRhythmDrumRelativePosition,
  spawnDrumNote,
  startRhythmDrum,
  stepRhythmDrum,
  strikeDrum,
} from "../src/index.js";
import { renderRhythmDrum } from "../src/renderer.js";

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
    scale: noop,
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

describe("rhythm-drum Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(rhythmDrumManifest.engineId).toBe("rhythm-drum");
    expect(rhythmDrumManifest.mode).toBe("score");
    expect(rhythmDrumManifest.tier).toBeUndefined();
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: "no" }).success).toBe(false);

    const resolved = resolveRhythmDrumSkin({
      themePrimary: "#BE123C",
      drumImage: "",
      bgImage: "",
    });
    expect(resolved.themePrimary).toBe("#BE123C");
    expect(resolved.accentColor).toBe(DEFAULT_RHYTHM_DRUM_SKIN.accentColor);
    expect(resolved.drumImage).toBe("");
    expect(resolveRhythmDrumBackdropMode(resolved)).toBe("gradient");
    expect(
      resolveRhythmDrumBackdropMode(
        resolveRhythmDrumSkin({ bgImage: "/assets/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignRhythmDrumRelativePosition("static")).toBe(true);
    expect(shouldAcceptRhythmDrumInput("playing", true)).toBe(false);
    expect(
      shouldAcceptRhythmDrumInput("playing", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptRhythmDrumInput("playing", false, { tagName: "CANVAS" }),
    ).toBe(true);
  });

  it("judges Perfect (+25+combo), Good (+12), and resets combo on wrong color", () => {
    const state = createRhythmDrumState(30);
    startRhythmDrum(state);

    // Perfect DON hit right at hitX = 170
    spawnDrumNote(state, "don", DRUM_HIT_X + 6);
    const p1 = strikeDrum(state, "don");
    expect(p1.judge).toBe("perfect");
    expect(p1.scoreDelta).toBe(26); // 25 + combo 1
    expect(state.combo).toBe(1);

    // Good KA hit within outer window
    spawnDrumNote(state, "ka", DRUM_HIT_X + 64);
    const g1 = strikeDrum(state, "ka");
    expect(g1.judge).toBe("good");
    expect(g1.scoreDelta).toBe(12);
    expect(state.combo).toBe(2);

    // Wrong color hit resets combo
    spawnDrumNote(state, "don", DRUM_HIT_X + 4);
    const w1 = strikeDrum(state, "ka");
    expect(w1.judge).toBe("wrong");
    expect(w1.scoreDelta).toBe(0);
    expect(state.combo).toBe(0);
  });

  it("finishes cleanly at duration end, clamps score to [0, 2000], and avoids ctx.roundRect", () => {
    const state = createRhythmDrumState(1.2);
    startRhythmDrum(state);
    state.score = 1990;
    spawnDrumNote(state, "don", DRUM_HIT_X);
    strikeDrum(state, "don");
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepRhythmDrum(state, 0.05);
      if (res.ended) break;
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

  it("renders with drawRoundedRectPath, ParticleSystem bursts, and guards non-drawable images", () => {
    const state = createRhythmDrumState(30);
    startRhythmDrum(state);
    spawnDrumNote(state, "don", DRUM_HIT_X + 4);
    strikeDrum(state, "don");
    spawnDrumNote(state, "ka", DRUM_HIT_X + 180);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: DRUM_HIT_X,
      y: state.laneY,
      count: 14,
      colors: ["#FACC15", "#E11D48", "#FFFFFF"],
      shapes: ["star", "circle"],
    });
    particles.update(0.04);

    const { ctx, counts } = createLegacyCanvasContextMock();
    expect("roundRect" in ctx).toBe(false);
    const nonDrawable: AssetImageLike = {
      src: "/fake.png",
      onload: null,
      onerror: null,
      naturalWidth: 100,
      naturalHeight: 100,
    };

    renderRhythmDrum(
      ctx,
      state,
      { ...DEFAULT_RHYTHM_DRUM_SKIN, bgImage: "" },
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
      activityId: "act-rhythm-test",
      title: "国潮太鼓测试",
      engineId: "rhythm-drum",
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

    const runtime = rhythmDrumModule.mount({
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
    expect(fakeCanvas.attrs.get("aria-label")).toBe(rhythmDrumManifest.name);
    expect(counts.setTransform).toBeGreaterThan(0);

    runtime.applySkin({
      themeBgTop: "#331122",
      themeBgBottom: "#11050A",
      bgImage: "",
      drumImage: "",
    });
    expect(colorStops.some((stop) => stop.color === "#331122")).toBe(true);
    expect(colorStops.some((stop) => stop.color === "#11050A")).toBe(true);

    runtime.start();
    runtime.pause();

    const blockedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "KeyF",
        repeat: false,
        target: { tagName: "DIV" },
        preventDefault: blockedPrevent,
      });
    }
    expect(blockedPrevent).not.toHaveBeenCalled();

    runtime.resume();
    const allowedPrevent = vi.fn();
    for (const fn of winListeners.get("keydown") ?? []) {
      fn({
        code: "KeyJ",
        repeat: false,
        target: { tagName: "DIV" },
        preventDefault: allowedPrevent,
      });
    }
    expect(allowedPrevent).toHaveBeenCalledTimes(1);

    for (const fn of canvasListeners.get("pointerdown") ?? []) {
      fn({ clientX: 80, clientY: 320, pointerId: 1, target: { tagName: "CANVAS" } });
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
