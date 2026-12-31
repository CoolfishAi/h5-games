import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  DEFAULT_DIMSUM_STEAM_SKIN,
  DIMSUM_BASE_POINTS,
  DIMSUM_COMBO_STEP,
  DIMSUM_ITEMS,
  DIMSUM_RUSH_BONUS,
  DIMSUM_RUSH_WINDOW_MS,
  DimsumSteamController,
  dimsumSteamManifest,
  dimsumSteamModule,
  engineParamsSchema,
  resolveDimsumSteamSkin,
  type DimsumItemId,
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

describe("dimsum-steam DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(dimsumSteamManifest.engineId).toBe("dimsum-steam");
    expect(dimsumSteamManifest.mode).toBe("score");
    expect(dimsumSteamManifest.logicalWidth).toBe(390);
    expect(dimsumSteamManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const resolved = resolveDimsumSteamSkin({
      themePrimary: "#B45309",
      propImage: "/assets/custom-steamer.png",
    });
    expect(resolved.themePrimary).toBe("#B45309");
    expect(resolved.accentColor).toBe(DEFAULT_DIMSUM_STEAM_SKIN.accentColor);
    expect(resolved.propImage).toBe("/assets/custom-steamer.png");
  });

  it("renders crisp Chinese circular badges with zero high-codepoint tofu emojis", async () => {
    expect(DIMSUM_ITEMS).toHaveLength(5);
    for (const item of DIMSUM_ITEMS) {
      expect(/[\u{1F000}-\u{1FFFF}]/u.test(item.badgeChar)).toBe(false);
      expect(/[\u{1F000}-\u{1FFFF}]/u.test(item.label)).toBe(false);
    }

    const env = createFakeDomEnv();
    const runtime = await dimsumSteamModule.mount({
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

  it("picks 3 matching dim sum items, serves with combo & rush bonuses, and resets combo on wrong item", () => {
    const events: GameEvent[] = [];
    const ctrl = new DimsumSteamController(35, (e) => events.push(e), undefined, () => 10_000);
    ctrl.start();

    expect(ctrl.serveSteamer()).toBe("incomplete");
    expect(ctrl.score).toBe(0);

    // Order 0 (normal)
    const o0 = ctrl.currentOrder;
    expect(o0.isRush).toBe(false);
    expect(ctrl.pickItem(o0.items[0])).toBe("picked");
    expect(ctrl.pickItem(o0.items[1])).toBe("picked");
    expect(ctrl.pickItem(o0.items[2])).toBe("ready_to_serve");
    expect(ctrl.pickItem("har-gow")).toBe("already_full");
    expect(ctrl.serveSteamer()).toBe("served");
    expect(ctrl.basketsServed).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(DIMSUM_BASE_POINTS);

    // Order 1 (rush)
    const o1 = ctrl.currentOrder;
    expect(o1.isRush).toBe(true);
    expect(ctrl.rushRemainingMs).toBe(DIMSUM_RUSH_WINDOW_MS);
    expect(ctrl.pickItem(o1.items[0])).toBe("picked");
    expect(ctrl.pickItem(o1.items[1])).toBe("picked");
    expect(ctrl.pickItem(o1.items[2])).toBe("ready_to_serve");
    expect(ctrl.serveSteamer()).toBe("served_rush");
    expect(ctrl.rushServed).toBe(1);
    expect(ctrl.combo).toBe(2);
    expect(ctrl.score).toBe(
      DIMSUM_BASE_POINTS + DIMSUM_BASE_POINTS + DIMSUM_COMBO_STEP + DIMSUM_RUSH_BONUS,
    );

    // Wrong pick on Order 2 resets combo
    const o2 = ctrl.currentOrder;
    const needed = new Set<DimsumItemId>(o2.items);
    const wrong = DIMSUM_ITEMS.find((i) => !needed.has(i.id))!.id;
    expect(ctrl.pickItem(wrong)).toBe("wrong");
    expect(ctrl.combo).toBe(0);
    expect(events[events.length - 1]).toEqual({ kind: "score", score: ctrl.score, delta: 0, combo: 0 });
    ctrl.stop();
  });

  it("visibly updates DOM borders, accents, and propImage on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await dimsumSteamModule.mount({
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
      themePrimary: "#059669",
      accentColor: "#FDE047",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
      propImage: "/assets/custom-dimsum.png",
    });

    const steamer = env.created.find((el) => el.attrs["data-role"] === "dimsum-steamer");
    const serveBtn = env.created.find((el) => el.attrs["data-action"] === "serve-dimsum");
    const imgEl = env.created.find((el) => el.tagName === "img");
    const itemBtn = env.created.find((el) => el.attrs["data-dimsum"] === "har-gow");

    expect(steamer?.style["border"]).toContain("#FDE047");
    expect(serveBtn?.style["background"]).toContain("#059669");
    expect(itemBtn?.style["borderColor"]).toBe("#059669");
    expect(imgEl?.src).toBe("/assets/custom-dimsum.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(serveBtn?.listeners.get("click")).toBe(0);
    expect(itemBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("expires rushRemainingMs via syncClock when wall clock jumps past DIMSUM_RUSH_WINDOW_MS before serveSteamer", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 30_000;
      const events: GameEvent[] = [];
      let rushOnOrder1Tick: number | null = null;
      let ctrl: DimsumSteamController | undefined;
      ctrl = new DimsumSteamController(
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
      ctrl.pickItem(o0.items[0]);
      ctrl.pickItem(o0.items[1]);
      ctrl.pickItem(o0.items[2]);
      expect(ctrl.serveSteamer()).toBe("served");
      const scoreBeforeRush = ctrl.score;

      const o1 = ctrl.currentOrder;
      expect(o1.isRush).toBe(true);
      ctrl.pickItem(o1.items[0]);
      ctrl.pickItem(o1.items[1]);
      ctrl.pickItem(o1.items[2]);

      // Jump wall clock 8000ms (> DIMSUM_RUSH_WINDOW_MS) without interval ticks
      wallMs += 8000;
      const outcome = ctrl.serveSteamer();

      expect(rushOnOrder1Tick).toBe(0);
      expect(ctrl.elapsedMs).toBe(8000);
      expect(outcome).toBe("served");
      expect(ctrl.rushServed).toBe(0);
      expect(ctrl.score).toBe(scoreBeforeRush + DIMSUM_BASE_POINTS + DIMSUM_COMBO_STEP);

      // Pause exclusion & terminal destroy
      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(200);
      expect(ctrl.pickItem("har-gow")).toBe("ignored");
      expect(ctrl.serveSteamer()).toBe("ignored");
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
