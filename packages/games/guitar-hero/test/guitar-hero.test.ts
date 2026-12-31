import { describe, expect, it } from "vitest";
import type { ActivitySnapshot } from "@h5-games/contract";
import {
  DEFAULT_GUITAR_HERO_SKIN,
  GUITAR_GREAT_POINTS,
  GUITAR_JUDGE_Y,
  GUITAR_PERFECT_POINTS,
  createGuitarHeroState,
  engineParamsSchema,
  getGuitarComboMultiplier,
  guitarHeroManifest,
  guitarHeroModule,
  mapLogicalXToGuitarLane,
  resolveGuitarHeroSkin,
  spawnGuitarNote,
  startGuitarHero,
  stepGuitarHero,
  strumGuitarLane,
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
  let winListeners = 0;
  const canvas = {
    width: 750,
    height: 900,
    style: { cssText: "", width: "", height: "", cursor: "" },
    parentElement: null as unknown,
    setAttribute: () => {},
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 375, height: 450, left: 0, top: 0 }),
    addEventListener: (name: string) => listeners.set(name, (listeners.get(name) ?? 0) + 1),
    removeEventListener: (name: string) =>
      listeners.set(name, Math.max(0, (listeners.get(name) ?? 0) - 1)),
  };

  const container = {
    clientWidth: 375,
    clientHeight: 450,
    style: { position: "" },
    textContent: "",
    ownerDocument: {
      defaultView: {
        devicePixelRatio: 1,
        addEventListener: () => {
          winListeners += 1;
        },
        removeEventListener: () => {
          winListeners = Math.max(0, winListeners - 1);
        },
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

  return { container, fills, strokes, listeners, getWinListeners: () => winListeners };
}

describe("guitar-hero Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(guitarHeroManifest.engineId).toBe("guitar-hero");
    expect(guitarHeroManifest.mode).toBe("score");
    expect(guitarHeroManifest.logicalWidth).toBe(750);
    expect(guitarHeroManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolveGuitarHeroSkin({ themePrimary: "#9333EA", propImage: "" });
    expect(resolved.themePrimary).toBe("#9333EA");
    expect(resolved.accentColor).toBe(DEFAULT_GUITAR_HERO_SKIN.accentColor);
    expect(resolved.propImage).toBe("");
  });

  it("judges 4 strings at fret strike line with Perfect (+20), Great (+10), combo multipliers, and miss resets", () => {
    expect(mapLogicalXToGuitarLane(120)).toBe(0);
    expect(mapLogicalXToGuitarLane(290)).toBe(1);
    expect(mapLogicalXToGuitarLane(460)).toBe(2);
    expect(mapLogicalXToGuitarLane(620)).toBe(3);

    const state = createGuitarHeroState(30);
    startGuitarHero(state);

    // Perfect on lane 0 -> +20 (1x)
    spawnGuitarNote(state, 0, GUITAR_JUDGE_Y - 10);
    const r1 = strumGuitarLane(state, 0);
    expect(r1.judge).toBe("perfect");
    expect(r1.scoreDelta).toBe(GUITAR_PERFECT_POINTS);
    expect(r1.multiplier).toBe(1);

    // Great on lane 3 -> +10 (1x)
    spawnGuitarNote(state, 3, GUITAR_JUDGE_Y + 66);
    const r2 = strumGuitarLane(state, 3);
    expect(r2.judge).toBe("great");
    expect(r2.scoreDelta).toBe(GUITAR_GREAT_POINTS);
    expect(state.combo).toBe(2);

    // Reach 5 combo -> 2x multiplier!
    for (let i = 0; i < 3; i += 1) {
      spawnGuitarNote(state, 1, GUITAR_JUDGE_Y);
      strumGuitarLane(state, 1);
    }
    expect(state.combo).toBe(5);
    expect(getGuitarComboMultiplier(state.combo)).toBe(2);

    spawnGuitarNote(state, 2, GUITAR_JUDGE_Y);
    const rBonus = strumGuitarLane(state, 2);
    expect(rBonus.judge).toBe("perfect");
    expect(rBonus.multiplier).toBe(2);
    expect(rBonus.scoreDelta).toBe(GUITAR_PERFECT_POINTS * 2);

    // Empty strum resets combo
    const rMiss = strumGuitarLane(state, 0);
    expect(rMiss.judge).toBe("miss");
    expect(state.combo).toBe(0);

    // Passing note past strike window also breaks combo
    spawnGuitarNote(state, 1, GUITAR_JUDGE_Y);
    strumGuitarLane(state, 1);
    expect(state.combo).toBe(1);

    spawnGuitarNote(state, 3, GUITAR_JUDGE_Y + 115);
    const step = stepGuitarHero(state, 0.05);
    expect(step.missedCount).toBe(1);
    expect(state.combo).toBe(0);
  });

  it("visibly re-themes on live applySkin, pauses cleanly, and cleans up listeners on terminal destroy", async () => {
    const env = createFakeCanvasEnv();
    const runtime = await guitarHeroModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: {},
        rules: { gameDurationSec: 30, minScoreToDraw: 60, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    env.fills.length = 0;
    env.strokes.length = 0;
    runtime.applySkin({
      themePrimary: "#EC4899",
      accentColor: "#4ADE80",
      themeBgTop: "#500724",
      themeBgBottom: "#140418",
      propImage: "",
    });

    expect(env.fills).toContain("#EC4899");
    expect(env.fills).toContain("#4ADE80");
    expect(env.strokes).toContain("#EC4899");
    expect(env.strokes).toContain("#4ADE80");

    runtime.start();
    runtime.pause();
    runtime.resume();
    runtime.destroy();
    runtime.resume();
    runtime.start();

    expect(env.listeners.get("pointerdown")).toBe(0);
    expect(env.getWinListeners()).toBe(0);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createGuitarHeroState(1.1);
    startGuitarHero(state);
    state.score = 1995;
    spawnGuitarNote(state, 1, GUITAR_JUDGE_Y);
    strumGuitarLane(state, 1);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepGuitarHero(state, 0.05);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBe(2000);
  });
});
