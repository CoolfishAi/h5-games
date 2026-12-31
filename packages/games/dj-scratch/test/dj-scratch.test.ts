import { describe, expect, it } from "vitest";
import type { ActivitySnapshot } from "@h5-games/contract";
import {
  DEFAULT_DJ_SCRATCH_SKIN,
  DJ_JUDGE_Y,
  createDjScratchState,
  djScratchManifest,
  djScratchModule,
  engineParamsSchema,
  resolveDjScratchSkin,
  spawnDjNote,
  startDjScratch,
  stepDjScratch,
  tapDjLane,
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
  let winKeyListeners = 0;
  const canvas = {
    width: 750,
    height: 900,
    style: { cssText: "" },
    parentElement: null as unknown,
    setAttribute: () => {},
    getContext: () => ctx,
    addEventListener: (name: string) => listeners.set(name, (listeners.get(name) ?? 0) + 1),
    removeEventListener: (name: string) =>
      listeners.set(name, Math.max(0, (listeners.get(name) ?? 0) - 1)),
  };

  const container = {
    style: { position: "" },
    textContent: "",
    ownerDocument: {
      defaultView: {
        devicePixelRatio: 1,
        addEventListener: () => {
          winKeyListeners += 1;
        },
        removeEventListener: () => {
          winKeyListeners = Math.max(0, winKeyListeners - 1);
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

  return { container, fills, strokes, listeners, getWinKeyListeners: () => winKeyListeners };
}

describe("dj-scratch Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(djScratchManifest.engineId).toBe("dj-scratch");
    expect(djScratchManifest.mode).toBe("score");
    expect(djScratchManifest.logicalWidth).toBe(750);
    expect(djScratchManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 123 }).success).toBe(false);

    const resolved = resolveDjScratchSkin({ themePrimary: "#9333EA", deckImage: "" });
    expect(resolved.themePrimary).toBe("#9333EA");
    expect(resolved.accentColor).toBe(DEFAULT_DJ_SCRATCH_SKIN.accentColor);
    expect(resolved.deckImage).toBe("");
  });

  it("judges 3 DJ lanes at laser bar y=720: Perfect (+25+combo), Good (+12), and Miss combo reset", () => {
    expect(DJ_JUDGE_Y).toBe(720);
    const state = createDjScratchState(30);
    startDjScratch(state);

    // Perfect hit on lane 0 (BASS)
    spawnDjNote(state, 0, DJ_JUDGE_Y - 8);
    const r1 = tapDjLane(state, 0);
    expect(r1.judge).toBe("perfect");
    expect(r1.scoreDelta).toBe(26); // 25 + combo 1
    expect(state.combo).toBe(1);

    // Good hit on lane 1 (SYNTH)
    spawnDjNote(state, 1, DJ_JUDGE_Y + 68);
    const r2 = tapDjLane(state, 1);
    expect(r2.judge).toBe("good");
    expect(r2.scoreDelta).toBe(12);
    expect(state.combo).toBe(2);

    // Miss tap on empty lane 2 (DROP) resets combo cleanly
    const r3 = tapDjLane(state, 2);
    expect(r3.judge).toBe("miss");
    expect(r3.scoreDelta).toBe(0);
    expect(state.combo).toBe(0);

    // Passing past laser bar also marks miss and resets combo
    spawnDjNote(state, 2, DJ_JUDGE_Y);
    tapDjLane(state, 2);
    expect(state.combo).toBe(1);

    spawnDjNote(state, 0, DJ_JUDGE_Y + 120);
    const step = stepDjScratch(state, 0.05);
    expect(step.missedCount).toBe(1);
    expect(state.combo).toBe(0);
  });

  it("visibly re-themes on live applySkin and cleans up listeners on destroy", async () => {
    const env = createFakeCanvasEnv();
    const runtime = await djScratchModule.mount({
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
      deckImage: "",
    });

    expect(env.fills).toContain("#EC4899");
    expect(env.fills).toContain("#4ADE80");
    expect(env.strokes).toContain("#EC4899");
    expect(env.strokes).toContain("#4ADE80");

    runtime.destroy();
    expect(env.listeners.get("pointerdown")).toBe(0);
    expect(env.getWinKeyListeners()).toBe(0);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createDjScratchState(1.2);
    startDjScratch(state);
    state.score = 1990;
    spawnDjNote(state, 1, DJ_JUDGE_Y);
    tapDjLane(state, 1);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepDjScratch(state, 0.05);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
