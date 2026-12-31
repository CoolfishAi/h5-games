import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  BOBA_SHAKES_REQUIRED,
  BOBA_TOPPINGS,
  BobaShakeController,
  DEFAULT_BOBA_SHAKE_SKIN,
  bobaShakeManifest,
  bobaShakeModule,
  engineParamsSchema,
  resolveBobaShakeSkin,
  type BobaToppingId,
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

describe("boba-shake DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(bobaShakeManifest.engineId).toBe("boba-shake");
    expect(bobaShakeManifest.mode).toBe("score");
    expect(bobaShakeManifest.logicalWidth).toBe(390);
    expect(bobaShakeManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolveBobaShakeSkin({
      themePrimary: "#EA580C",
      propImage: "/assets/custom-shaker.png",
    });
    expect(resolved.themePrimary).toBe("#EA580C");
    expect(resolved.accentColor).toBe(DEFAULT_BOBA_SHAKE_SKIN.accentColor);
    expect(resolved.propImage).toBe("/assets/custom-shaker.png");
  });

  it("avoids Windows Chrome tofu glyph (U+1F9CB) in toppings and fallback cup icon", async () => {
    for (const topping of BOBA_TOPPINGS) {
      expect(topping.emoji).not.toContain("\u{1F9CB}");
    }
    expect(BOBA_TOPPINGS.find((t) => t.id === "pearl")?.emoji).toBe("⚫");

    const env = createFakeDomEnv();
    const runtime = await bobaShakeModule.mount({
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
      expect(el.textContent).not.toContain("\u{1F9CB}");
    }
    const fallbackEl = env.created.find((el) => el.textContent === "🥤");
    expect(fallbackEl).toBeDefined();
    runtime.destroy();
  });

  it("builds 3 ordered toppings, requires 3 shakes to serve (+25 + combo bonus), and resets combo on wrong topping", () => {
    const events: GameEvent[] = [];
    const ctrl = new BobaShakeController(35, (e) => events.push(e), undefined, () => 10_000);
    ctrl.start();

    // Shaking before toppings are added is rejected safely
    expect(ctrl.shakeCup()).toBe("need_toppings");
    expect(ctrl.score).toBe(0);

    // Complete first cup
    const firstOrder = ctrl.currentOrder;
    expect(ctrl.tapTopping(firstOrder.toppings[0])).toBe("added");
    expect(ctrl.tapTopping(firstOrder.toppings[1])).toBe("added");
    expect(ctrl.tapTopping(firstOrder.toppings[2])).toBe("ready_to_shake");
    expect(ctrl.tapTopping("pearl")).toBe("need_shake");

    for (let i = 1; i < BOBA_SHAKES_REQUIRED; i += 1) {
      expect(ctrl.shakeCup()).toBe("shaking");
    }
    expect(ctrl.shakeCup()).toBe("served");
    expect(ctrl.cupsServed).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(25);
    expect(ctrl.currentOrder.id).not.toBe(firstOrder.id);

    // Second cup gets combo bonus (+25 + 5 = +30)
    const secondOrder = ctrl.currentOrder;
    expect(ctrl.tapTopping(secondOrder.toppings[0])).toBe("added");
    expect(ctrl.tapTopping(secondOrder.toppings[1])).toBe("added");
    expect(ctrl.tapTopping(secondOrder.toppings[2])).toBe("ready_to_shake");
    expect(ctrl.shakeCup()).toBe("shaking");
    expect(ctrl.shakeCup()).toBe("shaking");
    expect(ctrl.shakeCup()).toBe("served");
    expect(ctrl.cupsServed).toBe(2);
    expect(ctrl.combo).toBe(2);
    expect(ctrl.score).toBe(55);

    // Wrong topping resets combo and emits combo=0
    const thirdExpected = ctrl.expectedTopping!;
    const wrongTopping: BobaToppingId = thirdExpected === "pearl" ? "matcha" : "pearl";
    expect(ctrl.tapTopping(wrongTopping)).toBe("wrong");
    expect(ctrl.combo).toBe(0);
    expect(events[events.length - 1]).toEqual({ kind: "score", score: 55, delta: 0, combo: 0 });
    ctrl.stop();
  });

  it("visibly updates DOM borders, accents, and propImage on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await bobaShakeModule.mount({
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
      themePrimary: "#10B981",
      accentColor: "#FDE047",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
      propImage: "/assets/custom-boba.png",
    });

    const shakerBtn = env.created.find((el) => el.attrs["data-action"] === "shake-cup");
    const imgEl = env.created.find((el) => el.tagName === "img");
    const pearlBtn = env.created.find((el) => el.attrs["data-topping"] === "pearl");

    expect(shakerBtn?.style["border"]).toContain("#FDE047");
    expect(shakerBtn?.style["background"]).toContain("#10B981");
    expect(pearlBtn?.style["borderColor"]).toBe("#10B981");
    expect(imgEl?.src).toBe("/assets/custom-boba.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(shakerBtn?.listeners.get("click")).toBe(0);
    expect(pearlBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("excludes paused wall-clock time, enforces deadline, clamps score, and stays terminal after destroy", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 5_000;
      const events: GameEvent[] = [];
      const ctrl = new BobaShakeController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      wallMs += 3000;
      vi.advanceTimersByTime(50);
      expect(ctrl.elapsedMs).toBe(3000);

      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      wallMs += 20_000;
      vi.advanceTimersByTime(250);
      expect(ctrl.tapTopping(ctrl.expectedTopping!)).toBe("ignored");
      expect(ctrl.shakeCup()).toBe("ignored");

      ctrl.resume();
      wallMs += 2000;
      vi.advanceTimersByTime(50);
      expect(ctrl.phase).toBe("playing");
      expect(ctrl.elapsedMs).toBe(5000);

      ctrl.score = 1995;
      const ord = ctrl.currentOrder;
      ctrl.tapTopping(ord.toppings[0]);
      ctrl.tapTopping(ord.toppings[1]);
      ctrl.tapTopping(ord.toppings[2]);
      ctrl.shakeCup();
      ctrl.shakeCup();
      ctrl.shakeCup();
      expect(ctrl.score).toBe(2000);

      // Destroy while paused must permanently block resume
      ctrl.pause();
      ctrl.destroy();
      const eventCount = events.length;
      ctrl.resume();
      wallMs += 15_000;
      vi.advanceTimersByTime(300);
      expect(events.length).toBe(eventCount);
    } finally {
      vi.useRealTimers();
    }
  });
});
