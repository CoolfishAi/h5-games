import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  DEFAULT_TACO_TRUCK_SKIN,
  TACO_BASE_POINTS,
  TACO_COMBO_STEP,
  TACO_INGREDIENTS,
  TACO_RUSH_BONUS,
  TACO_RUSH_WINDOW_MS,
  TacoTruckController,
  engineParamsSchema,
  resolveTacoTruckSkin,
  tacoTruckManifest,
  tacoTruckModule,
  type TacoIngredientId,
} from "../src/index.js";

interface FakeEl {
  tagName: string;
  style: Record<string, string>;
  attrs: Record<string, string>;
  children: FakeEl[];
  textContent: string;
  src: string;
  alt: string;
  draggable: boolean;
  type: string;
  disabled: boolean;
  removed: boolean;
  listeners: Map<string, number>;
  setAttribute(k: string, v: string): void;
  removeAttribute(k: string): void;
  append(...els: FakeEl[]): void;
  appendChild(el: FakeEl): FakeEl;
  addEventListener(name: string): void;
  removeEventListener(name: string): void;
  remove(): void;
}

function createFakeDomEnv() {
  const created: FakeEl[] = [];
  const makeEl = (tagName: string): FakeEl => {
    const el: FakeEl = {
      tagName,
      style: {},
      attrs: {},
      children: [],
      textContent: "",
      src: "",
      alt: "",
      draggable: false,
      type: "",
      disabled: false,
      removed: false,
      listeners: new Map<string, number>(),
      setAttribute(k: string, v: string) {
        el.attrs[k] = v;
      },
      removeAttribute(k: string) {
        delete el.attrs[k];
        if (k === "src") el.src = "";
      },
      append(...els: FakeEl[]) {
        el.children.push(...els);
      },
      appendChild(child: FakeEl) {
        el.children.push(child);
        return child;
      },
      addEventListener(name: string) {
        el.listeners.set(name, (el.listeners.get(name) ?? 0) + 1);
      },
      removeEventListener(name: string) {
        el.listeners.set(name, Math.max(0, (el.listeners.get(name) ?? 0) - 1));
      },
      remove() {
        el.removed = true;
      },
    };
    created.push(el);
    return el;
  };

  let winKeyListeners = 0;
  const container = {
    textContent: "",
    children: [] as FakeEl[],
    ownerDocument: {
      defaultView: {
        addEventListener: () => {
          winKeyListeners += 1;
        },
        removeEventListener: () => {
          winKeyListeners = Math.max(0, winKeyListeners - 1);
        },
      },
      createElement: makeEl,
    },
    appendChild(child: FakeEl) {
      container.children.push(child);
      return child;
    },
  };

  return { container, created, getWinKeyListeners: () => winKeyListeners };
}

describe("taco-truck DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(tacoTruckManifest.engineId).toBe("taco-truck");
    expect(tacoTruckManifest.mode).toBe("score");
    expect(tacoTruckManifest.logicalWidth).toBe(390);
    expect(tacoTruckManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const resolved = resolveTacoTruckSkin({
      themePrimary: "#DC2626",
      propImage: "/assets/custom-taco.png",
    });
    expect(resolved.themePrimary).toBe("#DC2626");
    expect(resolved.accentColor).toBe(DEFAULT_TACO_TRUCK_SKIN.accentColor);
    expect(resolved.propImage).toBe("/assets/custom-taco.png");
  });

  it("renders vibrant CSS ingredient chips with zero high-codepoint tofu emojis", async () => {
    expect(TACO_INGREDIENTS).toHaveLength(5);
    for (const ing of TACO_INGREDIENTS) {
      expect(/[\u{1F000}-\u{1FFFF}]/u.test(ing.badgeChar)).toBe(false);
      expect(/[\u{1F000}-\u{1FFFF}]/u.test(ing.label)).toBe(false);
    }

    const env = createFakeDomEnv();
    const runtime = await tacoTruckModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: { propImage: "" },
        rules: { gameDurationSec: 35, minScoreToDraw: 60, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    for (const el of env.created) {
      expect(/[\u{1F000}-\u{1FFFF}]/u.test(el.textContent)).toBe(false);
    }
    runtime.destroy();
  });

  it("layers 3 ordered ingredients, serves with hot-streak combo & rush bonus, and resets combo on wrong layer", () => {
    const events: GameEvent[] = [];
    const ctrl = new TacoTruckController(35, (e) => events.push(e), undefined, () => 10_000);
    ctrl.start();

    expect(ctrl.serveTaco()).toBe("incomplete");

    // Order 0 (normal)
    const o0 = ctrl.currentOrder;
    expect(o0.isRush).toBe(false);
    expect(ctrl.addIngredient(o0.layers[0])).toBe("layered");
    expect(ctrl.addIngredient(o0.layers[1])).toBe("layered");
    expect(ctrl.addIngredient(o0.layers[2])).toBe("ready_to_serve");
    expect(ctrl.addIngredient("beef")).toBe("already_full");
    expect(ctrl.serveTaco()).toBe("served");
    expect(ctrl.tacosServed).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(TACO_BASE_POINTS);

    // Order 1 (rush)
    const o1 = ctrl.currentOrder;
    expect(o1.isRush).toBe(true);
    expect(ctrl.rushRemainingMs).toBe(TACO_RUSH_WINDOW_MS);
    expect(ctrl.addIngredient(o1.layers[0])).toBe("layered");
    expect(ctrl.addIngredient(o1.layers[1])).toBe("layered");
    expect(ctrl.addIngredient(o1.layers[2])).toBe("ready_to_serve");
    expect(ctrl.serveTaco()).toBe("served_rush");
    expect(ctrl.rushServed).toBe(1);
    expect(ctrl.combo).toBe(2);
    expect(ctrl.score).toBe(
      TACO_BASE_POINTS + TACO_BASE_POINTS + TACO_COMBO_STEP + TACO_RUSH_BONUS,
    );

    // Wrong ingredient resets combo
    const expected = ctrl.expectedIngredient!;
    const wrong: TacoIngredientId = expected === "beef" ? "lime" : "beef";
    expect(ctrl.addIngredient(wrong)).toBe("wrong");
    expect(ctrl.combo).toBe(0);
    expect(events[events.length - 1]).toEqual({ kind: "score", score: ctrl.score, delta: 0, combo: 0 });
    ctrl.stop();
  });

  it("visibly updates DOM borders, accents, and propImage on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await tacoTruckModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: {},
        rules: { gameDurationSec: 35, minScoreToDraw: 60, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    runtime.applySkin({
      themePrimary: "#E11D48",
      accentColor: "#A3E635",
      themeBgTop: "#4C0519",
      themeBgBottom: "#19030A",
      propImage: "/assets/custom-shell.png",
    });

    const plate = env.created.find((el) => el.attrs["data-role"] === "taco-plate");
    const serveBtn = env.created.find((el) => el.attrs["data-action"] === "serve-taco");
    const imgEl = env.created.find((el) => el.tagName === "img");
    const beefBtn = env.created.find((el) => el.attrs["data-ingredient"] === "beef");

    expect(plate?.style["border"]).toContain("#A3E635");
    expect(serveBtn?.style["background"]).toContain("#E11D48");
    expect(beefBtn?.style["borderColor"]).toBe("#E11D48");
    expect(imgEl?.src).toBe("/assets/custom-shell.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(serveBtn?.listeners.get("click")).toBe(0);
    expect(beefBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("expires rushRemainingMs via syncClock when wall clock jumps past TACO_RUSH_WINDOW_MS before serveTaco", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 40_000;
      const events: GameEvent[] = [];
      let rushOnOrder1Tick: number | null = null;
      let ctrl: TacoTruckController | undefined;
      ctrl = new TacoTruckController(
        35,
        (e) => events.push(e),
        () => {
          if (ctrl?.orderIndex === 1) {
            rushOnOrder1Tick = ctrl.rushRemainingMs;
          }
        },
        () => wallMs,
      );
      ctrl.start();

      // Finish order 0 -> enter order 1 (rush)
      const o0 = ctrl.currentOrder;
      ctrl.addIngredient(o0.layers[0]);
      ctrl.addIngredient(o0.layers[1]);
      ctrl.addIngredient(o0.layers[2]);
      expect(ctrl.serveTaco()).toBe("served");
      const scoreBeforeRush = ctrl.score;

      const o1 = ctrl.currentOrder;
      expect(o1.isRush).toBe(true);
      ctrl.addIngredient(o1.layers[0]);
      ctrl.addIngredient(o1.layers[1]);
      ctrl.addIngredient(o1.layers[2]);

      // Advance wall clock past TACO_RUSH_WINDOW_MS without interval firing
      wallMs += 8000;
      const outcome = ctrl.serveTaco();

      expect(rushOnOrder1Tick).toBe(0);
      expect(ctrl.elapsedMs).toBe(8000);
      expect(outcome).toBe("served");
      expect(ctrl.rushServed).toBe(0);
      expect(ctrl.score).toBe(scoreBeforeRush + TACO_BASE_POINTS + TACO_COMBO_STEP);

      // Pause & terminal destroy safety
      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(200);
      expect(ctrl.addIngredient("beef")).toBe("ignored");
      expect(ctrl.serveTaco()).toBe("ignored");
      ctrl.destroy();
      const count = events.length;
      ctrl.resume();
      wallMs += 40_000;
      vi.advanceTimersByTime(300);
      expect(events.length).toBe(count);
    } finally {
      vi.useRealTimers();
    }
  });
});
