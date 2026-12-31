import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  COCKTAIL_BASE_POINTS,
  COCKTAIL_COMBO_STEP,
  COCKTAIL_POURS,
  COCKTAIL_RUSH_BONUS,
  COCKTAIL_RUSH_WINDOW_MS,
  COCKTAIL_SHAKES_REQUIRED,
  CocktailMixController,
  DEFAULT_COCKTAIL_MIX_SKIN,
  cocktailMixManifest,
  cocktailMixModule,
  engineParamsSchema,
  resolveCocktailMixSkin,
  type CocktailPourId,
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

describe("cocktail-mix DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(cocktailMixManifest.engineId).toBe("cocktail-mix");
    expect(cocktailMixManifest.mode).toBe("score");
    expect(cocktailMixManifest.logicalWidth).toBe(390);
    expect(cocktailMixManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolveCocktailMixSkin({
      themePrimary: "#0284C7",
      propImage: "/assets/custom-shaker.png",
    });
    expect(resolved.themePrimary).toBe("#0284C7");
    expect(resolved.accentColor).toBe(DEFAULT_COCKTAIL_MIX_SKIN.accentColor);
    expect(resolved.propImage).toBe("/assets/custom-shaker.png");
  });

  it("renders colorful layered liquid badges with zero high-codepoint tofu emojis", async () => {
    expect(COCKTAIL_POURS).toHaveLength(5);
    for (const pour of COCKTAIL_POURS) {
      expect(/[\u{1F000}-\u{1FFFF}]/u.test(pour.badgeChar)).toBe(false);
      expect(/[\u{1F000}-\u{1FFFF}]/u.test(pour.label)).toBe(false);
    }

    const env = createFakeDomEnv();
    const runtime = await cocktailMixModule.mount({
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
    const liquidStack = env.created.find((el) => el.attrs["data-role"] === "liquid-stack");
    expect(liquidStack?.style["height"]).toBe("0%");
    runtime.destroy();
  });

  it("pours 3 ordered layers, requires 2 shakes to serve with combo & VIP rush bonus, and resets combo on wrong pour", () => {
    const events: GameEvent[] = [];
    const ctrl = new CocktailMixController(35, (e) => events.push(e), undefined, () => 10_000);
    ctrl.start();

    expect(ctrl.shakeCocktail()).toBe("need_layers");
    expect(ctrl.score).toBe(0);

    // Recipe 0 (normal)
    const r0 = ctrl.currentRecipe;
    expect(r0.isRush).toBe(false);
    expect(ctrl.pourIngredient(r0.layers[0])).toBe("poured");
    expect(ctrl.pourIngredient(r0.layers[1])).toBe("poured");
    expect(ctrl.pourIngredient(r0.layers[2])).toBe("ready_to_shake");
    expect(ctrl.pourIngredient("curacao")).toBe("need_shake");

    for (let i = 1; i < COCKTAIL_SHAKES_REQUIRED; i += 1) {
      expect(ctrl.shakeCocktail()).toBe("shaking");
    }
    expect(ctrl.shakeCocktail()).toBe("served");
    expect(ctrl.drinksServed).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(COCKTAIL_BASE_POINTS);

    // Recipe 1 (VIP rush)
    const r1 = ctrl.currentRecipe;
    expect(r1.isRush).toBe(true);
    expect(ctrl.rushRemainingMs).toBe(COCKTAIL_RUSH_WINDOW_MS);
    expect(ctrl.pourIngredient(r1.layers[0])).toBe("poured");
    expect(ctrl.pourIngredient(r1.layers[1])).toBe("poured");
    expect(ctrl.pourIngredient(r1.layers[2])).toBe("ready_to_shake");
    expect(ctrl.shakeCocktail()).toBe("shaking");
    expect(ctrl.shakeCocktail()).toBe("served_rush");
    expect(ctrl.rushServed).toBe(1);
    expect(ctrl.combo).toBe(2);
    expect(ctrl.score).toBe(
      COCKTAIL_BASE_POINTS + COCKTAIL_BASE_POINTS + COCKTAIL_COMBO_STEP + COCKTAIL_RUSH_BONUS,
    );

    // Wrong pour resets combo
    const expected = ctrl.expectedPour!;
    const wrong: CocktailPourId = expected === "curacao" ? "gin" : "curacao";
    expect(ctrl.pourIngredient(wrong)).toBe("wrong");
    expect(ctrl.combo).toBe(0);
    expect(events[events.length - 1]).toEqual({ kind: "score", score: ctrl.score, delta: 0, combo: 0 });
    ctrl.stop();
  });

  it("visibly updates DOM borders, accents, and propImage on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await cocktailMixModule.mount({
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
      themePrimary: "#8B5CF6",
      accentColor: "#22D3EE",
      themeBgTop: "#2E1065",
      themeBgBottom: "#090418",
      propImage: "/assets/custom-cocktail-shaker.png",
    });

    const shakerBtn = env.created.find((el) => el.attrs["data-action"] === "shake-cocktail");
    const imgEl = env.created.find((el) => el.tagName === "img");
    const pourBtn = env.created.find((el) => el.attrs["data-pour"] === "curacao");

    expect(shakerBtn?.style["border"]).toContain("#22D3EE");
    expect(shakerBtn?.style["background"]).toContain("#8B5CF6");
    expect(pourBtn?.style["borderColor"]).toBe("#8B5CF6");
    expect(imgEl?.src).toBe("/assets/custom-cocktail-shaker.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(shakerBtn?.listeners.get("click")).toBe(0);
    expect(pourBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("expires rushRemainingMs via syncClock when wall clock jumps past COCKTAIL_RUSH_WINDOW_MS before shakeCocktail", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      let rushOnRecipe1Tick: number | null = null;
      let ctrl: CocktailMixController | undefined;
      ctrl = new CocktailMixController(
        35,
        (e) => events.push(e),
        () => {
          if (ctrl?.recipeIndex === 1) {
            rushOnRecipe1Tick = ctrl.rushRemainingMs;
          }
        },
        () => wallMs,
      );
      ctrl.start();

      // Finish recipe 0 -> advance to recipe 1 (VIP rush)
      const r0 = ctrl.currentRecipe;
      ctrl.pourIngredient(r0.layers[0]);
      ctrl.pourIngredient(r0.layers[1]);
      ctrl.pourIngredient(r0.layers[2]);
      ctrl.shakeCocktail();
      expect(ctrl.shakeCocktail()).toBe("served");
      const scoreBeforeRush = ctrl.score;

      const r1 = ctrl.currentRecipe;
      expect(r1.isRush).toBe(true);
      ctrl.pourIngredient(r1.layers[0]);
      ctrl.pourIngredient(r1.layers[1]);
      ctrl.pourIngredient(r1.layers[2]);
      expect(ctrl.shakeCocktail()).toBe("shaking");

      // Advance wall clock past COCKTAIL_RUSH_WINDOW_MS without firing interval ticks
      wallMs += 8000;
      const outcome = ctrl.shakeCocktail();

      expect(rushOnRecipe1Tick).toBe(0);
      expect(ctrl.elapsedMs).toBe(8000);
      expect(outcome).toBe("served");
      expect(ctrl.rushServed).toBe(0);
      expect(ctrl.score).toBe(scoreBeforeRush + COCKTAIL_BASE_POINTS + COCKTAIL_COMBO_STEP);

      // Pause & terminal destroy safety
      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(200);
      expect(ctrl.pourIngredient("curacao")).toBe("ignored");
      expect(ctrl.shakeCocktail()).toBe("ignored");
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
