import { describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_MONEY_COUNT_SKIN,
  MoneyCountController,
  moneyCountEngineParamsSchema,
  moneyCountManifest,
} from "../src/index.js";
import { createMoneyCountView } from "../src/view.js";

describe("@h5-games/game-money-count", () => {
  it("exposes a valid manifest and strict engineParamsSchema", () => {
    const parsedManifest = GameEngineManifestSchema.safeParse(moneyCountManifest);
    expect(parsedManifest.success).toBe(true);
    expect(moneyCountManifest.engineId).toBe("money-count");
    expect(moneyCountManifest.mode).toBe("score");
    expect(moneyCountManifest.skinSlots.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "banknoteImage",
        "billLabel",
      ]),
    );

    expect(
      moneyCountEngineParamsSchema.safeParse({
        pointsPerNote: 10,
        minSwipePx: 28,
      }).success,
    ).toBe(true);
    expect(
      moneyCountEngineParamsSchema.safeParse({ pointsPerNote: 99 }).success,
    ).toBe(false);
    expect(
      moneyCountEngineParamsSchema.safeParse({ unknownKey: true }).success,
    ).toBe(false);
  });

  it("counts notes, tracks cosmetic cash, clamps score at 2000, pauses cleanly, and finishes with real durationMs", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new MoneyCountController({
      durationSec: 15,
      pointsPerNote: 10,
      onEmit: (event) => events.push(event),
    });

    // Ignored before start
    expect(controller.countNote()).toBe(false);

    controller.start();
    expect(controller.countNote()).toBe(true);
    expect(controller.getState().notesCount).toBe(1);
    expect(controller.getState().cashAmount).toBe(100);
    expect(controller.getState().score).toBe(10);

    // Pause blocks swipes and freezes countdown
    controller.pause();
    expect(controller.countNote()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(controller.getState().remainingMs).toBe(15000);

    controller.resume();
    // 250 rapid swipes must clamp score strictly at 2000
    for (let i = 0; i < 250; i += 1) {
      controller.countNote();
    }
    expect(controller.getState().notesCount).toBe(251);
    expect(controller.getState().cashAmount).toBe(25100);
    expect(controller.getState().score).toBe(2000);

    vi.advanceTimersByTime(15100);
    const finishEvent = events.find((ev) => ev.kind === "finish");
    expect(finishEvent).toBeDefined();
    if (finishEvent && finishEvent.kind === "finish") {
      expect(finishEvent.score).toBe(2000);
      expect(finishEvent.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
    vi.useRealTimers();
  });

  it("hides broken banknote image and reveals fallback card on image error", () => {
    type Listener = () => void;
    interface FakeEl {
      tagName: string;
      className: string;
      textContent: string;
      style: Record<string, unknown> & { setProperty(k: string, v: string): void };
      dataset: Record<string, string>;
      children: FakeEl[];
      parentElement: FakeEl | null;
      src: string;
      alt: string;
      draggable: boolean;
      ownerDocument?: unknown;
      setAttribute(k: string, v: string): void;
      getAttribute(k: string): string | null;
      appendChild(child: FakeEl): FakeEl;
      append(...nodes: FakeEl[]): void;
      removeChild(child: FakeEl): FakeEl;
      addEventListener(type: string, fn: Listener): void;
      removeEventListener(type: string, fn: Listener): void;
      dispatch(type: string): void;
    }

    const makeFakeElement = (tag: string): FakeEl => {
      const listeners = new Map<string, Set<Listener>>();
      const children: FakeEl[] = [];
      const attrs = new Map<string, string>();
      const el: FakeEl = {
        tagName: tag.toUpperCase(),
        className: "",
        textContent: "",
        style: {
          setProperty(k: string, v: string) {
            (this as unknown as Record<string, string>)[k] = v;
          },
        } as Record<string, unknown> & { setProperty(k: string, v: string): void },
        dataset: {} as Record<string, string>,
        children,
        parentElement: null,
        src: "",
        alt: "",
        draggable: false,
        setAttribute(k: string, v: string) {
          attrs.set(k, v);
        },
        getAttribute(k: string) {
          return attrs.get(k) ?? null;
        },
        appendChild(child: FakeEl) {
          child.parentElement = el;
          children.push(child);
          return child;
        },
        append(...nodes: FakeEl[]) {
          for (const n of nodes) {
            n.parentElement = el;
            children.push(n);
          }
        },
        removeChild(child: FakeEl) {
          const idx = children.indexOf(child);
          if (idx >= 0) {
            children.splice(idx, 1);
          }
          child.parentElement = null;
          return child;
        },
        addEventListener(type: string, fn: Listener) {
          let set = listeners.get(type);
          if (!set) {
            set = new Set();
            listeners.set(type, set);
          }
          set.add(fn);
        },
        removeEventListener(type: string, fn: Listener) {
          listeners.get(type)?.delete(fn);
        },
        dispatch(type: string) {
          for (const fn of listeners.get(type) ?? []) {
            fn();
          }
        },
      };
      return el;
    };

    const doc = {
      createElement: (tag: string) => makeFakeElement(tag),
      defaultView: null,
    };
    const container: FakeEl = Object.assign(makeFakeElement("div"), { ownerDocument: doc });

    const view = createMoneyCountView({
      container: container as unknown as HTMLElement,
      initialSkin: {
        ...DEFAULT_MONEY_COUNT_SKIN,
        banknoteImage: "/assets/nano-banana/prop-banknote-100.png",
      },
      initialState: {
        kind: "running",
        notesCount: 0,
        cashAmount: 0,
        score: 0,
        combo: 0,
        remainingMs: 15000,
        totalMs: 15000,
      },
      minSwipePx: 28,
      onCountNote: () => {},
    });

    const findByClass = (
      node: FakeEl,
      cls: string,
    ): FakeEl | null => {
      if (node.className.split(" ").includes(cls)) {
        return node;
      }
      for (const child of node.children) {
        const hit = findByClass(child, cls);
        if (hit) return hit;
      }
      return null;
    };

    const img = findByClass(container, "mc-bill-img");
    const fallback = findByClass(container, "mc-bill-fallback");
    expect(img).not.toBeNull();
    expect(fallback).not.toBeNull();

    img!.dispatch("error");
    expect(img!.style.display).toBe("none");
    expect(fallback!.style.display).toBe("flex");

    view.destroy();
  });

  it("ignores Space/ArrowUp when inactive or typing in inputs, and does not count pointercancel as a note", () => {
    type AnyListener = (ev?: unknown) => void;
    const winListeners = new Map<string, Set<AnyListener>>();
    const win = {
      addEventListener(type: string, fn: AnyListener) {
        let s = winListeners.get(type);
        if (!s) { s = new Set(); winListeners.set(type, s); }
        s.add(fn);
      },
      removeEventListener(type: string, fn: AnyListener) {
        winListeners.get(type)?.delete(fn);
      },
      dispatch(type: string, ev: unknown) {
        for (const fn of winListeners.get(type) ?? []) fn(ev);
      },
    };
    interface MiniEl {
      tagName: string;
      className: string;
      textContent: string;
      style: Record<string, unknown> & { setProperty(k: string, v: string): void };
      dataset: Record<string, string>;
      children: MiniEl[];
      parentElement: MiniEl | null;
      src: string;
      alt: string;
      draggable: boolean;
      ownerDocument?: unknown;
      listeners: Map<string, Set<AnyListener>>;
      setAttribute(): void;
      getAttribute(): string | null;
      appendChild(c: MiniEl): MiniEl;
      append(...n: MiniEl[]): void;
      removeChild(c: MiniEl): MiniEl;
      addEventListener(t: string, fn: AnyListener): void;
      removeEventListener(t: string, fn: AnyListener): void;
      dispatch(t: string, ev?: unknown): void;
    }
    const mk = (tag: string): MiniEl => {
      const listeners = new Map<string, Set<AnyListener>>();
      const el: MiniEl = {
        tagName: tag.toUpperCase(),
        className: "",
        textContent: "",
        style: { setProperty(k: string, v: string) { (this as Record<string, unknown>)[k] = v; } },
        dataset: {},
        children: [],
        parentElement: null,
        src: "",
        alt: "",
        draggable: false,
        listeners,
        setAttribute() {},
        getAttribute() { return null; },
        appendChild(c) { c.parentElement = el; el.children.push(c); return c; },
        append(...n) { for (const x of n) el.appendChild(x); },
        removeChild(c) { el.children = el.children.filter((x) => x !== c); c.parentElement = null; return c; },
        addEventListener(t, fn) { let s = listeners.get(t); if (!s) { s = new Set(); listeners.set(t, s); } s.add(fn); },
        removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
        dispatch(t, ev) { for (const fn of listeners.get(t) ?? []) fn(ev); },
      };
      return el;
    };
    const doc = { createElement: (t: string) => mk(t), defaultView: win };
    const container = Object.assign(mk("div"), { ownerDocument: doc });

    let counts = 0;
    let active = false;
    const view = createMoneyCountView({
      container: container as unknown as HTMLElement,
      initialSkin: DEFAULT_MONEY_COUNT_SKIN,
      initialState: {
        kind: "idle",
        notesCount: 0,
        cashAmount: 0,
        score: 0,
        combo: 0,
        remainingMs: 15000,
        totalMs: 15000,
      },
      minSwipePx: 28,
      isActive: () => active,
      onCountNote: () => { counts += 1; },
    });

    // While idle/inactive, Space MUST NOT call preventDefault or count
    let prevented = false;
    win.dispatch("keydown", {
      code: "Space",
      target: { tagName: "BUTTON" },
      preventDefault: () => { prevented = true; },
    });
    expect(prevented).toBe(false);
    expect(counts).toBe(0);

    // While active, typing in an INPUT MUST NOT call preventDefault or count
    active = true;
    win.dispatch("keydown", {
      code: "Space",
      target: { tagName: "INPUT" },
      preventDefault: () => { prevented = true; },
    });
    expect(prevented).toBe(false);
    expect(counts).toBe(0);

    // Pointercancel on deckZone MUST NOT count a note
    const findDeck = (node: MiniEl): MiniEl | null => {
      if (node.className === "mc-deck-zone") return node;
      for (const c of node.children) { const h = findDeck(c); if (h) return h; }
      return null;
    };
    const deck = findDeck(container)!;
    deck.dispatch("pointerdown", { clientY: 200, pointerId: 1 });
    deck.dispatch("pointercancel", { clientY: 200, pointerId: 1 });
    expect(counts).toBe(0);

    view.destroy();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes pause, rejects post-deadline inputs with 0 extra points, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 20_000;
      const events: GameEvent[] = [];
      const controller = new MoneyCountController({
        durationSec: 10,
        pointsPerNote: 10,
        now: () => wallMs,
        onEmit: (ev) => events.push(ev),
      });

      controller.start();
      for (let i = 0; i < 4; i += 1) {
        wallMs += 500;
        vi.advanceTimersByTime(100);
      }
      expect(controller.getState().remainingMs).toBe(8000);

      controller.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(controller.countNote()).toBe(false);
      expect(controller.getState().remainingMs).toBe(8000);

      controller.resume();
      expect(controller.countNote()).toBe(true);
      const scoreBeforeDeadline = controller.getState().score;
      expect(scoreBeforeDeadline).toBe(10);

      // Post-deadline input expires immediately with 0 extra points
      wallMs += 8_500;
      expect(controller.countNote()).toBe(false);
      expect(controller.getState().kind).toBe("finished");
      expect(controller.getState().score).toBe(scoreBeforeDeadline);
      expect(events.filter((e) => e.kind === "finish")).toHaveLength(1);

      // Destroy while paused prevents timer resurrection on resume()
      const events2: GameEvent[] = [];
      const ctrl2 = new MoneyCountController({
        durationSec: 10,
        pointsPerNote: 10,
        now: () => wallMs,
        onEmit: (ev) => events2.push(ev),
      });
      ctrl2.start();
      wallMs += 500;
      vi.advanceTimersByTime(100);
      ctrl2.pause();
      ctrl2.destroy();
      const eventCountAfterDestroy = events2.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events2.length).toBe(eventCountAfterDestroy);
      expect(ctrl2.countNote()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
