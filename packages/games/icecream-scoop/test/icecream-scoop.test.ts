import { describe, expect, it } from "vitest";
import type { ActivitySnapshot } from "@h5-games/contract";
import {
  DEFAULT_ICECREAM_SCOOP_SKIN,
  createIcecreamScoopState,
  engineParamsSchema,
  icecreamScoopManifest,
  icecreamScoopModule,
  moveIcecreamConeTo,
  resolveIcecreamScoopSkin,
  spawnScoopItem,
  startIcecreamScoop,
  stepIcecreamScoop,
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

describe("icecream-scoop Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(icecreamScoopManifest.engineId).toBe("icecream-scoop");
    expect(icecreamScoopManifest.mode).toBe("score");
    expect(icecreamScoopManifest.logicalWidth).toBe(750);
    expect(icecreamScoopManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const resolved = resolveIcecreamScoopSkin({ themePrimary: "#112233", coneImage: "" });
    expect(resolved.themePrimary).toBe("#112233");
    expect(resolved.accentColor).toBe(DEFAULT_ICECREAM_SCOOP_SKIN.accentColor);
    expect(resolved.coneImage).toBe("");
  });

  it("stacks 5 macaron scoops for golden cherry mega-serve (+35 + combo) and handles melted ice", () => {
    const state = createIcecreamScoopState(30);
    startIcecreamScoop(state);
    moveIcecreamConeTo(state, 375);

    const flavors = ["strawberry", "matcha", "mango", "blueberry", "strawberry"] as const;
    for (const flavor of flavors) {
      const item = spawnScoopItem(state, () => 0.5, flavor, 375);
      item.y = state.coneY - 40 - state.stack.length * 38 - 10;
      stepIcecreamScoop(state, 0.05, () => 0.5);
    }

    expect(state.conesServed).toBe(1);
    expect(state.stack.length).toBe(0);
    expect(state.combo).toBe(5);
    // 5 * 12 + (35 + 5) = 100
    expect(state.score).toBe(100);

    // Dodging an ice cube off to the side preserves combo
    const dodgedIce = spawnScoopItem(state, () => 0.5, "ice", 120);
    dodgedIce.y = 945;
    stepIcecreamScoop(state, 0.05, () => 0.5);
    expect(state.combo).toBe(5);

    // Catching a scoop then getting hit by melted ice drops top scoop and resets combo
    const scoop = spawnScoopItem(state, () => 0.5, "matcha", 375);
    scoop.y = state.coneY - 50;
    stepIcecreamScoop(state, 0.05, () => 0.5);
    expect(state.stack.length).toBe(1);

    const ice = spawnScoopItem(state, () => 0.5, "ice", 375);
    ice.y = state.coneY - 88;
    stepIcecreamScoop(state, 0.05, () => 0.5);
    expect(state.combo).toBe(0);
    expect(state.stack.length).toBe(0);
  });

  it("visibly re-themes on live applySkin and cleans up on destroy", async () => {
    const env = createFakeCanvasEnv();
    const runtime = await icecreamScoopModule.mount({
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
      themePrimary: "#10B981",
      accentColor: "#F97316",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
      coneImage: "",
    });

    expect(env.fills).toContain("#10B981");
    expect(env.strokes).toContain("#F97316");
    expect(env.fills).toContain("#064E3B");
    expect(env.fills).toContain("#022C22");

    runtime.destroy();
    expect(env.listeners.get("pointerdown")).toBe(0);
    expect(env.listeners.get("pointermove")).toBe(0);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createIcecreamScoopState(1.2);
    startIcecreamScoop(state);
    state.score = 1994;
    const item = spawnScoopItem(state, () => 0.5, "mango", 375);
    item.y = state.coneY - 50;
    stepIcecreamScoop(state, 0.05, () => 0.5);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepIcecreamScoop(state, 0.05, () => 0.5);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
