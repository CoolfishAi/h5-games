import { describe, expect, it } from "vitest";
import type { ActivitySnapshot } from "@h5-games/contract";
import {
  DEFAULT_POTTERY_WHEEL_SKIN,
  INITIAL_CLAY_RADII,
  POTTERY_BAND_YS,
  POTTERY_BASE_POINTS,
  POTTERY_SHAPES,
  POTTERY_TARGET_ACCURACY,
  cancelPotteryDrag,
  computePotteryAccuracy,
  createPotteryWheelState,
  engineParamsSchema,
  getCurrentPotteryShape,
  hitTestPotteryButton,
  mapLogicalYToPotteryBand,
  movePotteryBandSelection,
  nudgeActivePotteryBand,
  potteryWheelManifest,
  potteryWheelModule,
  resolvePotteryWheelSkin,
  sculptPotteryBand,
  startPotteryWheel,
  stepPotteryWheel,
  type PotteryBandIndex,
} from "../src/index.js";

function createFakeCanvasEnv() {
  const fills: string[] = [];
  const strokes: string[] = [];
  let fillStyle = "";
  let strokeStyle = "";

  const ctx = {
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(v: string) {
      fillStyle = v;
    },
    get strokeStyle() {
      return strokeStyle;
    },
    set strokeStyle(v: string) {
      strokeStyle = v;
    },
    lineWidth: 1,
    font: "",
    textAlign: "left",
    globalAlpha: 1,
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    clip: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    setTransform: () => {},
    setLineDash: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    ellipse: () => {},
    fillRect: () => {
      fills.push(fillStyle);
    },
    fill: () => {
      fills.push(fillStyle);
    },
    stroke: () => {
      strokes.push(strokeStyle);
    },
    fillText: () => {},
    drawImage: () => {},
  };

  const listeners = new Map<string, number>();
  const listenerFns = new Map<string, Array<(ev: unknown) => void>>();
  const winListeners = new Map<string, number>();
  const capturedPointers: number[] = [];
  const canvas = {
    width: 750,
    height: 900,
    style: { cssText: "", width: "", height: "", cursor: "" },
    parentElement: null as unknown,
    setAttribute: () => {},
    setPointerCapture: (pointerId: number) => {
      capturedPointers.push(pointerId);
    },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 375, height: 450, left: 0, top: 0 }),
    addEventListener: (name: string, fn: (ev: unknown) => void) => {
      listeners.set(name, (listeners.get(name) ?? 0) + 1);
      (listenerFns.get(name) ?? listenerFns.set(name, []).get(name)!).push(fn);
    },
    removeEventListener: (name: string, fn: (ev: unknown) => void) => {
      listeners.set(name, Math.max(0, (listeners.get(name) ?? 0) - 1));
      const arr = listenerFns.get(name);
      if (arr) {
        listenerFns.set(
          name,
          arr.filter((f) => f !== fn),
        );
      }
    },
  };

  const container = {
    clientWidth: 375,
    clientHeight: 450,
    style: { position: "" },
    textContent: "",
    ownerDocument: {
      defaultView: {
        devicePixelRatio: 1,
        addEventListener: (name: string) =>
          winListeners.set(name, (winListeners.get(name) ?? 0) + 1),
        removeEventListener: (name: string) =>
          winListeners.set(name, Math.max(0, (winListeners.get(name) ?? 0) - 1)),
      },
      createElement: () => canvas,
    },
    getBoundingClientRect: () => ({ width: 375, height: 450, left: 0, top: 0 }),
    appendChild: (el: typeof canvas) => {
      el.parentElement = container;
      return el;
    },
    removeChild: (el: typeof canvas) => {
      el.parentElement = null;
      return el;
    },
  };

  return { container, fills, strokes, listeners, listenerFns, winListeners, capturedPointers };
}

describe("pottery-wheel Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(potteryWheelManifest.engineId).toBe("pottery-wheel");
    expect(potteryWheelManifest.mode).toBe("score");
    expect(potteryWheelManifest.logicalWidth).toBe(750);
    expect(potteryWheelManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolvePotteryWheelSkin({ themePrimary: "#1D4ED8", propImage: "" });
    expect(resolved.themePrimary).toBe("#1D4ED8");
    expect(resolved.accentColor).toBe(DEFAULT_POTTERY_WHEEL_SKIN.accentColor);
    expect(resolved.propImage).toBe("");
  });

  it("ensures every classic vase profile starts below 82% accuracy and fires with score + combo when sculpted to >= 82%", () => {
    for (const shape of POTTERY_SHAPES) {
      const startAcc = computePotteryAccuracy(INITIAL_CLAY_RADII, shape.targetRadii);
      expect(startAcc).toBeLessThan(POTTERY_TARGET_ACCURACY);
    }

    expect(mapLogicalYToPotteryBand(POTTERY_BAND_YS[0])).toBe(0);
    expect(mapLogicalYToPotteryBand(POTTERY_BAND_YS[6])).toBe(6);
    expect(hitTestPotteryButton(260, 800)).toBe("narrow");
    expect(hitTestPotteryButton(440, 800)).toBe("widen");

    const state = createPotteryWheelState(35);
    startPotteryWheel(state);
    const firstShape = getCurrentPotteryShape(state);

    // Band selection & nudge work cleanly
    expect(movePotteryBandSelection(state, -1)).toBe(1);
    const nudgeRes = nudgeActivePotteryBand(state, 10);
    expect(nudgeRes.changed).toBe(true);

    // Sculpt all 7 bands onto target curve -> triggers kiln firing!
    let fired = false;
    for (let i = 0; i < 7; i += 1) {
      const res = sculptPotteryBand(
        state,
        i as PotteryBandIndex,
        firstShape.targetRadii[i]!,
        false,
      );
      if (res.fired) {
        fired = true;
        expect(res.scoreDelta).toBeGreaterThanOrEqual(POTTERY_BASE_POINTS);
        expect(res.firedVaseName).toBe(firstShape.name);
        break;
      }
    }

    expect(fired).toBe(true);
    expect(state.vasesFired).toBe(1);
    expect(state.combo).toBe(1);
    expect(getCurrentPotteryShape(state).id).not.toBe(firstShape.id);
    expect(state.isDragging).toBe(false);
  });

  it("visibly re-themes on live applySkin, handles pointercancel/blur, and cleans up all listeners on destroy", async () => {
    const env = createFakeCanvasEnv();
    const runtime = await potteryWheelModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: {},
        rules: { gameDurationSec: 35, minScoreToDraw: 55, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    env.fills.length = 0;
    env.strokes.length = 0;
    runtime.applySkin({
      themePrimary: "#0D9488",
      accentColor: "#FACC15",
      themeBgTop: "#134E4A",
      themeBgBottom: "#042F2E",
      propImage: "",
    });

    expect(env.fills).toContain("#0D9488");
    expect(env.strokes).toContain("#0D9488");
    expect(env.strokes).toContain("#FACC15");

    expect(env.listeners.get("pointercancel")).toBe(1);
    expect(env.winListeners.get("blur")).toBe(1);

    runtime.start();

    // Dragging inside clay zone captures pointer so release outside canvas still delivers pointerup
    for (const fn of env.listenerFns.get("pointerdown") ?? []) {
      fn({ clientX: 187.5, clientY: 225, pointerId: 42 });
    }
    expect(env.capturedPointers).toEqual([42]);
    for (const fn of env.listenerFns.get("pointerup") ?? []) {
      fn({ clientX: 187.5, clientY: 225, pointerId: 42 });
    }

    runtime.pause();
    runtime.resume();
    runtime.destroy();
    runtime.resume();
    runtime.start();

    expect(env.listeners.get("pointerdown")).toBe(0);
    expect(env.listeners.get("pointermove")).toBe(0);
    expect(env.listeners.get("pointerup")).toBe(0);
    expect(env.listeners.get("pointercancel")).toBe(0);
    expect(env.winListeners.get("blur")).toBe(0);
    expect(env.winListeners.get("keydown")).toBe(0);
  });

  it("rotates wheel, cancels drag on end, and finishes cleanly at duration end", () => {
    const state = createPotteryWheelState(1.0);
    startPotteryWheel(state);
    state.isDragging = true;
    state.activePointerId = 7;

    stepPotteryWheel(state, 0.25);
    expect(state.wheelAngle).toBeGreaterThan(0);

    cancelPotteryDrag(state);
    expect(state.isDragging).toBe(false);
    expect(state.activePointerId).toBeNull();

    state.isDragging = true;
    for (let i = 0; i < 30; i += 1) {
      const res = stepPotteryWheel(state, 0.05);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.isDragging).toBe(false);
  });
});
