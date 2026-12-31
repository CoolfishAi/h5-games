import { describe, expect, it } from "vitest";
import type { ActivitySnapshot } from "@h5-games/contract";
import {
  DEFAULT_POPCORN_POP_SKIN,
  createPopcornPopState,
  engineParamsSchema,
  hitPopcornAt,
  popHighestGoldenKernel,
  popcornPopManifest,
  popcornPopModule,
  resolvePopcornPopSkin,
  spawnPopcornKernel,
  startPopcornPop,
  stepPopcornPop,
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
    lineCap: "butt",
    lineJoin: "miter",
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
        addEventListener: () => {},
        removeEventListener: () => {},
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

  return { container, fills, strokes, listeners };
}

describe("popcorn-pop Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(popcornPopManifest.engineId).toBe("popcorn-pop");
    expect(popcornPopManifest.mode).toBe("score");
    expect(popcornPopManifest.logicalWidth).toBe(750);
    expect(popcornPopManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: "nope" }).success).toBe(false);

    const resolved = resolvePopcornPopSkin({ themePrimary: "#DC2626", boxImage: "" });
    expect(resolved.themePrimary).toBe("#DC2626");
    expect(resolved.accentColor).toBe(DEFAULT_POPCORN_POP_SKIN.accentColor);
    expect(resolved.boxImage).toBe("");
  });

  it("pops golden (+15) and giant caramel (+30 + combo), supports Space highest-pop, and resets combo on burnt kernels", () => {
    const state = createPopcornPopState(30);
    startPopcornPop(state);

    spawnPopcornKernel(state, () => 0.5, "golden", { x: 300, y: 420 });
    const h1 = hitPopcornAt(state, 304, 424);
    expect(h1.hitKind).toBe("golden");
    expect(h1.scoreDelta).toBe(15);
    expect(state.combo).toBe(1);

    // Spawn two kernels and pop highest via Space helper
    spawnPopcornKernel(state, () => 0.5, "golden", { x: 240, y: 520 });
    spawnPopcornKernel(state, () => 0.5, "caramel", { x: 460, y: 260 });
    const h2 = popHighestGoldenKernel(state);
    expect(h2.hitKind).toBe("caramel");
    expect(h2.scoreDelta).toBeGreaterThanOrEqual(30);
    expect(state.combo).toBe(2);

    // Hitting smoky burnt kernel resets combo cleanly without adding points
    const prevScore = state.score;
    spawnPopcornKernel(state, () => 0.5, "burnt", { x: 380, y: 380 });
    const h3 = hitPopcornAt(state, 380, 380);
    expect(h3.hitKind).toBe("burnt");
    expect(h3.scoreDelta).toBe(0);
    expect(state.combo).toBe(0);
    expect(state.score).toBe(prevScore);
  });

  it("visibly re-themes on live applySkin and cleans up listeners on destroy", async () => {
    const env = createFakeCanvasEnv();
    const runtime = await popcornPopModule.mount({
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
      themeBgBottom: "#1F020A",
      boxImage: "",
    });

    expect(env.fills).toContain("#E11D48");
    expect(env.strokes).toContain("#38BDF8");
    expect(env.fills).toContain("#4C0519");
    expect(env.fills).toContain("#1F020A");

    runtime.destroy();
    expect(env.listeners.get("pointerdown")).toBe(0);
    expect(env.listeners.get("pointermove")).toBe(0);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createPopcornPopState(1.2);
    startPopcornPop(state);
    state.score = 1990;
    spawnPopcornKernel(state, () => 0.5, "caramel", { x: 375, y: 360 });
    hitPopcornAt(state, 375, 360);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepPopcornPop(state, 0.05, () => 0.5);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
