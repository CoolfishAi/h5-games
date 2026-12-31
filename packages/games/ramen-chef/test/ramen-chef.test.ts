import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  DEFAULT_RAMEN_CHEF_SKIN,
  RAMEN_RUSH_BONUS,
  RAMEN_RUSH_WINDOW_MS,
  RAMEN_SERVE_BASE_POINTS,
  RamenChefController,
  engineParamsSchema,
  ramenChefManifest,
  ramenChefModule,
  resolveRamenChefSkin,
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

describe("ramen-chef DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(ramenChefManifest.engineId).toBe("ramen-chef");
    expect(ramenChefManifest.mode).toBe("score");
    expect(ramenChefManifest.logicalWidth).toBe(390);
    expect(ramenChefManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const resolved = resolveRamenChefSkin({
      themePrimary: "#B91C1C",
      propImage: "/assets/custom-ramen.png",
    });
    expect(resolved.themePrimary).toBe("#B91C1C");
    expect(resolved.accentColor).toBe(DEFAULT_RAMEN_CHEF_SKIN.accentColor);
    expect(resolved.propImage).toBe("/assets/custom-ramen.png");
  });

  it("assembles broth + 2 toppings, awards combo & hot rush bonus, and resets combo on mismatch", () => {
    const events: GameEvent[] = [];
    const ctrl = new RamenChefController(35, (e) => events.push(e), undefined, () => 10_000);
    ctrl.start();

    // Order 0 (normal): tonkotsu + chashu + egg
    const order0 = ctrl.currentOrder;
    expect(order0.isRush).toBe(false);
    expect(ctrl.selectBroth(order0.broth)).toBe("selected");
    expect(ctrl.toggleTopping(order0.toppings[1])).toBe("selected");
    expect(ctrl.toggleTopping(order0.toppings[0])).toBe("selected");
    expect(ctrl.serveBowl()).toBe("served");
    expect(ctrl.bowlsServed).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(RAMEN_SERVE_BASE_POINTS + 5); // 25 + combo(1)*5

    // Order 1 (hot rush): miso + chashu + bamboo
    const order1 = ctrl.currentOrder;
    expect(order1.isRush).toBe(true);
    expect(ctrl.rushRemainingMs).toBeGreaterThan(0);
    ctrl.selectBroth(order1.broth);
    ctrl.toggleTopping(order1.toppings[0]);
    ctrl.toggleTopping(order1.toppings[1]);
    expect(ctrl.serveBowl()).toBe("served_rush");
    expect(ctrl.rushServed).toBe(1);
    expect(ctrl.combo).toBe(2);
    expect(ctrl.score).toBe(30 + RAMEN_SERVE_BASE_POINTS + 10 + RAMEN_RUSH_BONUS);

    // Mismatch resets combo and clears bowl
    ctrl.selectBroth("tonkotsu");
    ctrl.toggleTopping("chashu");
    expect(ctrl.serveBowl()).toBe("mismatch");
    expect(ctrl.combo).toBe(0);
    expect(ctrl.selectedBroth).toBeNull();
    expect(ctrl.selectedToppings).toEqual([]);
    expect(events[events.length - 1]).toEqual({ kind: "score", score: ctrl.score, delta: 0, combo: 0 });
    ctrl.stop();
  });

  it("visibly updates DOM borders, accents, and propImage on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await ramenChefModule.mount({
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
      accentColor: "#38BDF8",
      themeBgTop: "#4C0519",
      themeBgBottom: "#19030A",
      propImage: "/assets/custom-bowl.png",
    });

    const serveBtn = env.created.find((el) => el.attrs["data-action"] === "serve-ramen");
    const bowl = env.created.find((el) => el.attrs["data-role"] === "ramen-bowl");
    const imgEl = env.created.find((el) => el.tagName === "img");

    expect(serveBtn?.style["background"]).toContain("#38BDF8");
    expect(serveBtn?.style["background"]).toContain("#E11D48");
    expect(bowl?.style["border"]).toContain("#38BDF8");
    expect(imgEl?.src).toBe("/assets/custom-bowl.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(serveBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("excludes paused time from both round clock and rush countdown, and stays terminal on destroy", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 20_000;
      const events: GameEvent[] = [];
      const ctrl = new RamenChefController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      // Move to rush order (index 1)
      const o0 = ctrl.currentOrder;
      ctrl.selectBroth(o0.broth);
      ctrl.toggleTopping(o0.toppings[0]);
      ctrl.toggleTopping(o0.toppings[1]);
      ctrl.serveBowl();
      const rushBeforePause = ctrl.rushRemainingMs;
      expect(rushBeforePause).toBeGreaterThan(0);

      wallMs += 2000;
      vi.advanceTimersByTime(50);
      expect(ctrl.elapsedMs).toBe(2000);
      expect(ctrl.rushRemainingMs).toBe(rushBeforePause - 2000);

      ctrl.pause();
      const rushAtPause = ctrl.rushRemainingMs;
      wallMs += 15_000;
      vi.advanceTimersByTime(250);
      expect(ctrl.serveBowl()).toBe("ignored");
      expect(ctrl.rushRemainingMs).toBe(rushAtPause);

      ctrl.resume();
      wallMs += 1000;
      vi.advanceTimersByTime(50);
      expect(ctrl.elapsedMs).toBe(3000);
      expect(ctrl.rushRemainingMs).toBe(rushAtPause - 1000);

      ctrl.pause();
      ctrl.destroy();
      const count = events.length;
      ctrl.resume();
      wallMs += 12_000;
      vi.advanceTimersByTime(300);
      expect(events.length).toBe(count);
    } finally {
      vi.useRealTimers();
    }
  });

  it("expires rushRemainingMs via syncClock when wall clock advances 8000ms past RAMEN_RUSH_WINDOW_MS before serveBowl", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 30_000;
      const events: GameEvent[] = [];
      let rushOnOrder1Tick: number | null = null;
      let ctrl: RamenChefController | undefined;
      ctrl = new RamenChefController(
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

      // Serve order 0 (normal) to advance to order 1 (hot rush)
      const o0 = ctrl.currentOrder;
      ctrl.selectBroth(o0.broth);
      ctrl.toggleTopping(o0.toppings[0]);
      ctrl.toggleTopping(o0.toppings[1]);
      expect(ctrl.serveBowl()).toBe("served");
      const scoreBeforeRush = ctrl.score;

      // Assemble order 1 (rush) completely before wall clock stalls
      const o1 = ctrl.currentOrder;
      expect(o1.isRush).toBe(true);
      expect(ctrl.rushRemainingMs).toBe(RAMEN_RUSH_WINDOW_MS);
      ctrl.selectBroth(o1.broth);
      ctrl.toggleTopping(o1.toppings[0]);
      ctrl.toggleTopping(o1.toppings[1]);

      // Advance wall clock by 8000ms (> RAMEN_RUSH_WINDOW_MS) without firing interval ticks
      wallMs += 8000;
      const outcome = ctrl.serveBowl();

      expect(rushOnOrder1Tick).toBe(0);
      expect(ctrl.elapsedMs).toBe(8000);
      expect(outcome).toBe("served");
      expect(ctrl.rushServed).toBe(0);
      expect(ctrl.score).toBe(scoreBeforeRush + RAMEN_SERVE_BASE_POINTS + 10);
      ctrl.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
