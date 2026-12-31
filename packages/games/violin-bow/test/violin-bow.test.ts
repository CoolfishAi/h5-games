import { describe, expect, it } from "vitest";
import type { ActivitySnapshot } from "@h5-games/contract";
import {
  DEFAULT_VIOLIN_BOW_SKIN,
  VIOLIN_BRIDGE_Y,
  VIOLIN_GOOD_POINTS,
  VIOLIN_PERFECT_POINTS,
  VIOLIN_STRING_NAMES,
  VIOLIN_SUSTAIN_BONUS,
  createViolinBowState,
  engineParamsSchema,
  getViolinComboMultiplier,
  mapLogicalXToViolinLane,
  pressViolinLane,
  releaseAllViolinLanes,
  releaseViolinLane,
  resolveViolinBowSkin,
  spawnViolinNote,
  startViolinBow,
  stepViolinBow,
  violinBowManifest,
  violinBowModule,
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
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    setTransform: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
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

describe("violin-bow Canvas 2D score engine", () => {
  it("declares valid score manifest, G/D/A/E strings, strict params schema, and resolves canonical skin", () => {
    expect(violinBowManifest.engineId).toBe("violin-bow");
    expect(violinBowManifest.mode).toBe("score");
    expect(violinBowManifest.logicalWidth).toBe(750);
    expect(violinBowManifest.logicalHeight).toBe(900);
    expect(VIOLIN_STRING_NAMES).toEqual(["G", "D", "A", "E"]);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolveViolinBowSkin({ themePrimary: "#B45309", propImage: "" });
    expect(resolved.themePrimary).toBe("#B45309");
    expect(resolved.accentColor).toBe(DEFAULT_VIOLIN_BOW_SKIN.accentColor);
    expect(resolved.propImage).toBe("");
  });

  it("judges G/D/A/E strikes with PERFECT (+20) / GOOD (+10), sustain ribbons (+15), combo fever, and miss resets", () => {
    expect(mapLogicalXToViolinLane(120)).toBe(0);
    expect(mapLogicalXToViolinLane(290)).toBe(1);
    expect(mapLogicalXToViolinLane(460)).toBe(2);
    expect(mapLogicalXToViolinLane(620)).toBe(3);

    const state = createViolinBowState(35);
    startViolinBow(state);

    // Perfect orb on G string -> +20 (1x)
    spawnViolinNote(state, 0, VIOLIN_BRIDGE_Y - 8, 0);
    const r1 = pressViolinLane(state, 0);
    expect(r1.judge).toBe("perfect");
    expect(r1.scoreDelta).toBe(VIOLIN_PERFECT_POINTS);
    expect(r1.startedHold).toBe(false);
    releaseViolinLane(state, 0);

    // Good orb on E string -> +10 (1x)
    spawnViolinNote(state, 3, VIOLIN_BRIDGE_Y + 66, 0);
    const r2 = pressViolinLane(state, 3);
    expect(r2.judge).toBe("good");
    expect(r2.scoreDelta).toBe(VIOLIN_GOOD_POINTS);
    releaseViolinLane(state, 3);

    // Sustain ribbon note on A string: hold until tail crosses bridge -> +15 sustain bonus!
    spawnViolinNote(state, 2, VIOLIN_BRIDGE_Y, 120);
    const rHold = pressViolinLane(state, 2);
    expect(rHold.judge).toBe("perfect");
    expect(rHold.startedHold).toBe(true);
    let sustainAwarded = 0;
    for (let i = 0; i < 20; i += 1) {
      const step = stepViolinBow(state, 0.05);
      sustainAwarded += step.sustainScoreDelta;
      if (sustainAwarded > 0) break;
    }
    expect(sustainAwarded).toBe(VIOLIN_SUSTAIN_BONUS);
    expect(state.sustainCount).toBe(1);
    releaseViolinLane(state, 2);

    // Reach 5 combo -> 2x fever multiplier
    for (let i = 0; i < 2; i += 1) {
      spawnViolinNote(state, 1, VIOLIN_BRIDGE_Y, 0);
      pressViolinLane(state, 1);
      releaseViolinLane(state, 1);
    }
    expect(state.combo).toBe(5);
    expect(getViolinComboMultiplier(state.combo)).toBe(2);

    spawnViolinNote(state, 0, VIOLIN_BRIDGE_Y, 0);
    const rFever = pressViolinLane(state, 0);
    expect(rFever.multiplier).toBe(2);
    expect(rFever.scoreDelta).toBe(VIOLIN_PERFECT_POINTS * 2);

    // Empty strike resets combo
    const rMiss = pressViolinLane(state, 3);
    expect(rMiss.judge).toBe("miss");
    expect(state.combo).toBe(0);
    releaseAllViolinLanes(state);
    expect(state.heldLanes).toEqual([false, false, false, false]);
  });

  it("visibly re-themes on live applySkin, wires pointercancel/keyup/blur, and cleans up on terminal destroy", async () => {
    const env = createFakeCanvasEnv();
    const runtime = await violinBowModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: {},
        rules: { gameDurationSec: 35, minScoreToDraw: 60, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    env.fills.length = 0;
    env.strokes.length = 0;
    runtime.applySkin({
      themePrimary: "#E11D48",
      accentColor: "#38BDF8",
      themeBgTop: "#3B0764",
      themeBgBottom: "#090418",
      propImage: "",
    });

    expect(env.fills).toContain("#E11D48");
    expect(env.fills).toContain("#38BDF8");
    expect(env.strokes).toContain("#E11D48");
    expect(env.strokes).toContain("#38BDF8");

    expect(env.listeners.get("pointercancel")).toBe(1);
    expect(env.winListeners.get("blur")).toBe(1);
    expect(env.winListeners.get("keyup")).toBe(1);

    runtime.start();

    // Pressing a string captures pointer so releasing outside canvas still releases the held lane
    for (const fn of env.listenerFns.get("pointerdown") ?? []) {
      fn({ clientX: 60, clientY: 340, pointerId: 17 });
    }
    expect(env.capturedPointers).toEqual([17]);
    for (const fn of env.listenerFns.get("pointerup") ?? []) {
      fn({ clientX: 60, clientY: 340, pointerId: 17 });
    }

    runtime.pause();
    runtime.resume();
    runtime.destroy();
    runtime.resume();
    runtime.start();

    expect(env.listeners.get("pointerdown")).toBe(0);
    expect(env.listeners.get("pointerup")).toBe(0);
    expect(env.listeners.get("pointercancel")).toBe(0);
    expect(env.winListeners.get("keydown")).toBe(0);
    expect(env.winListeners.get("keyup")).toBe(0);
    expect(env.winListeners.get("blur")).toBe(0);
  });

  it("finishes cleanly at duration end, releases held lanes, and clamps score to [0, 2000]", () => {
    const state = createViolinBowState(1.1);
    startViolinBow(state);
    state.score = 1995;
    spawnViolinNote(state, 1, VIOLIN_BRIDGE_Y, 0);
    pressViolinLane(state, 1);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepViolinBow(state, 0.05);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBe(2000);
    expect(state.heldLanes).toEqual([false, false, false, false]);
  });
});
