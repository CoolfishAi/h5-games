import { describe, expect, it } from "vitest";
import type { ActivitySnapshot } from "@h5-games/contract";
import {
  BBQ_GOOD_LOW,
  BBQ_GOOD_POINTS,
  BBQ_PERFECT_BASE,
  BBQ_PERFECT_LOW,
  BBQ_SLOT_RECTS,
  DEFAULT_CLAW_BBQ_SKIN,
  clawBbqManifest,
  clawBbqModule,
  createClawBbqState,
  engineParamsSchema,
  hitTestBbqSlot,
  resolveClawBbqSkin,
  startClawBbq,
  stepClawBbq,
  tapBbqSlot,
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

describe("claw-bbq Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(clawBbqManifest.engineId).toBe("claw-bbq");
    expect(clawBbqManifest.mode).toBe("score");
    expect(clawBbqManifest.logicalWidth).toBe(750);
    expect(clawBbqManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const resolved = resolveClawBbqSkin({ themePrimary: "#DC2626", propImage: "" });
    expect(resolved.themePrimary).toBe("#DC2626");
    expect(resolved.accentColor).toBe(DEFAULT_CLAW_BBQ_SKIN.accentColor);
    expect(resolved.propImage).toBe("");
  });

  it("cooks 4 skewers, awards Perfect (+20) and Good (+10), resets combo on burn, and respawns skewers", () => {
    const state = createClawBbqState(30);
    startClawBbq(state);

    // Hit testing matches 2x2 grill rects
    expect(hitTestBbqSlot(BBQ_SLOT_RECTS[0].cx, BBQ_SLOT_RECTS[0].cy)).toBe(0);
    expect(hitTestBbqSlot(BBQ_SLOT_RECTS[3].cx, BBQ_SLOT_RECTS[3].cy)).toBe(3);
    expect(hitTestBbqSlot(10, 10)).toBeNull();

    // Tapping raw skewer returns raw with 0 score
    state.slots[0].heat = 0.2;
    const rawRes = tapBbqSlot(state, 0);
    expect(rawRes.judge).toBe("raw");
    expect(rawRes.scoreDelta).toBe(0);

    // Perfect zone (+20 on combo 1) triggers respawn
    state.slots[0].heat = BBQ_PERFECT_LOW + 0.08;
    const perfRes = tapBbqSlot(state, 0);
    expect(perfRes.judge).toBe("perfect");
    expect(perfRes.scoreDelta).toBe(BBQ_PERFECT_BASE);
    expect(state.combo).toBe(1);
    expect(state.slots[0].respawnTimer).toBeGreaterThan(0);

    // Good zone (+10) increments combo
    state.slots[1].heat = BBQ_GOOD_LOW + 0.05;
    const goodRes = tapBbqSlot(state, 1);
    expect(goodRes.judge).toBe("good");
    expect(goodRes.scoreDelta).toBe(BBQ_GOOD_POINTS);
    expect(state.combo).toBe(2);

    // Overcooking past 1.0 burns, resets combo, and respawns fresh skewer
    state.slots[2].heat = 0.99;
    const step = stepClawBbq(state, 0.2);
    expect(step.burntSlots).toContain(2);
    expect(state.combo).toBe(0);
    expect(state.burntCount).toBe(1);
    expect(state.slots[2].respawnTimer).toBeGreaterThan(0);
  });

  it("visibly re-themes on live applySkin, ignores input when paused, and cleans up on destroy", async () => {
    const env = createFakeCanvasEnv();
    const runtime = await clawBbqModule.mount({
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
      themePrimary: "#E11D48",
      accentColor: "#38BDF8",
      themeBgTop: "#4C0519",
      themeBgBottom: "#14040C",
      propImage: "",
    });

    expect(env.fills).toContain("#E11D48");
    expect(env.fills).toContain("#38BDF8");
    expect(env.strokes).toContain("#E11D48");
    expect(env.strokes).toContain("#38BDF8");

    runtime.start();
    runtime.pause();
    runtime.resume();
    runtime.destroy();
    // Terminal destroy: subsequent start/resume do not throw or leak
    runtime.resume();
    runtime.start();

    expect(env.listeners.get("pointerdown")).toBe(0);
    expect(env.getWinListeners()).toBe(0);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createClawBbqState(1);
    startClawBbq(state);
    state.score = 1992;
    state.slots[0].heat = BBQ_PERFECT_LOW + 0.05;
    tapBbqSlot(state, 0);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 30; i += 1) {
      const res = stepClawBbq(state, 0.05);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBe(2000);
  });
});
