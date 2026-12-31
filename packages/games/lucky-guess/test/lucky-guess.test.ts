import { afterEach, describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_LUCKY_GUESS_SKIN,
  LuckyGuessController,
  drawCard,
  luckyGuessEngineParamsSchema,
  luckyGuessManifest,
  resolveLuckyGuessSkin,
} from "../src/index.js";
import { createLuckyGuessView } from "../src/view.js";

interface FakeEl {
  tagName: string;
  className: string;
  dataset: Record<string, string>;
  style: Record<string, string> & { setProperty: (k: string, v: string) => void };
  children: FakeEl[];
  parentElement: FakeEl | null;
  textContent: string;
  type: string;
  disabled: boolean;
  alt: string;
  draggable: boolean;
  _src: string;
  src: string;
  listeners: Map<string, Set<(...args: unknown[]) => void>>;
  ownerDocument: {
    createElement: (tag: string) => FakeEl;
    defaultView: {
      addEventListener: (ev: string, fn: (e: unknown) => void) => void;
      removeEventListener: (ev: string, fn: (e: unknown) => void) => void;
      dispatch: (ev: string, payload: unknown) => void;
    };
  };
  append: (...nodes: FakeEl[]) => void;
  appendChild: (node: FakeEl) => FakeEl;
  removeChild: (node: FakeEl) => FakeEl;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  addEventListener: (ev: string, fn: (...args: unknown[]) => void) => void;
  removeEventListener: (ev: string, fn: (...args: unknown[]) => void) => void;
  dispatch: (ev: string, payload?: unknown) => void;
}

function createFakeDom() {
  const winListeners = new Map<string, Set<(e: unknown) => void>>();
  const defaultView = {
    addEventListener(ev: string, fn: (e: unknown) => void) {
      let set = winListeners.get(ev);
      if (!set) {
        set = new Set();
        winListeners.set(ev, set);
      }
      set.add(fn);
    },
    removeEventListener(ev: string, fn: (e: unknown) => void) {
      winListeners.get(ev)?.delete(fn);
    },
    dispatch(ev: string, payload: unknown) {
      for (const fn of winListeners.get(ev) ?? []) fn(payload);
    },
  };
  const doc = {
    defaultView,
    createElement(tag: string): FakeEl {
      const styleMap: Record<string, string> = {};
      const style = Object.assign(styleMap, {
        setProperty(k: string, v: string) {
          styleMap[k] = v;
        },
      });
      const el: FakeEl = {
        tagName: tag.toUpperCase(),
        className: "",
        dataset: {},
        style,
        children: [],
        parentElement: null,
        textContent: "",
        type: "",
        disabled: false,
        alt: "",
        draggable: false,
        _src: "",
        get src() {
          return this._src;
        },
        set src(val: string) {
          this._src = val;
        },
        listeners: new Map(),
        ownerDocument: doc,
        append(...nodes: FakeEl[]) {
          for (const n of nodes) this.appendChild(n);
        },
        appendChild(node: FakeEl) {
          node.parentElement = this;
          this.children.push(node);
          return node;
        },
        removeChild(node: FakeEl) {
          this.children = this.children.filter((c) => c !== node);
          node.parentElement = null;
          return node;
        },
        setAttribute() {},
        getAttribute(k: string) {
          return k === "src" ? this._src || null : null;
        },
        addEventListener(ev: string, fn: (...args: unknown[]) => void) {
          let set = this.listeners.get(ev);
          if (!set) {
            set = new Set();
            this.listeners.set(ev, set);
          }
          set.add(fn);
        },
        removeEventListener(ev: string, fn: (...args: unknown[]) => void) {
          this.listeners.get(ev)?.delete(fn);
        },
        dispatch(ev: string, payload?: unknown) {
          for (const fn of this.listeners.get(ev) ?? []) fn(payload);
        },
      };
      return el;
    },
  };
  const container = doc.createElement("div");
  const findAll = (pred: (el: FakeEl) => boolean): FakeEl[] => {
    const out: FakeEl[] = [];
    const walk = (node: FakeEl) => {
      if (pred(node)) out.push(node);
      for (const child of node.children) walk(child);
    };
    walk(container);
    return out;
  };
  return { container, defaultView, findAll, winListeners };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("lucky-guess manifest, card ranks, and strict params", () => {
  it("conforms to GameEngineManifestSchema with expected skin slots", () => {
    expect(GameEngineManifestSchema.safeParse(luckyGuessManifest).success).toBe(true);
    expect(luckyGuessManifest.engineId).toBe("lucky-guess");
    expect(luckyGuessManifest.mode).toBe("score");
    expect(luckyGuessManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "bgImage",
      "cardBackImage",
      "tableAccent",
    ]);

    expect(
      luckyGuessEngineParamsSchema.safeParse({
        winPoints: 20,
        tiePoints: 10,
        missPenalty: 5,
      }).success,
    ).toBe(true);
    expect(luckyGuessEngineParamsSchema.safeParse({ winPoints: 99 }).success).toBe(false);
    expect(luckyGuessEngineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const skin = resolveLuckyGuessSkin({ cardBackImage: "/custom-card-back.png" });
    expect(skin.cardBackImage).toBe("/custom-card-back.png");
    expect(skin.tableAccent).toBe(DEFAULT_LUCKY_GUESS_SKIN.tableAccent);
  });

  it("maps card ranks 2..14 to labels 2..10, J, Q, K, A", () => {
    expect(drawCard(() => 0, 2).label).toBe("2");
    expect(drawCard(() => 0, 10).label).toBe("10");
    expect(drawCard(() => 0, 11).label).toBe("J");
    expect(drawCard(() => 0, 12).label).toBe("Q");
    expect(drawCard(() => 0, 13).label).toBe("K");
    expect(drawCard(() => 0, 14).label).toBe("A");
  });
});

describe("LuckyGuessController reveal flow, scoring, clamping, and lifecycle", () => {
  it("scores higher/lower/tie accurately, blocks duplicate clicks while flipping, clamps at 2000, and finishes", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new LuckyGuessController({
      durationSec: 20,
      winPoints: 20,
      tiePoints: 10,
      missPenalty: 5,
      rng: () => 0.5,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();

    // Win higher
    controller.forceCardsForTest(4, 10);
    expect(controller.guess("higher")).toBe(20);
    expect(controller.getState().isRevealing).toBe(true);
    // Duplicate guess during flip ignored
    expect(controller.guess("lower")).toBe(0);
    vi.advanceTimersByTime(500);
    expect(controller.getState().isRevealing).toBe(false);
    expect(controller.getState().currentCard.rank).toBe(10);

    // Win lower
    controller.forceCardsForTest(10, 3);
    expect(controller.guess("lower")).toBe(20);
    vi.advanceTimersByTime(500);

    // 3rd streak win adds +5 bonus
    controller.forceCardsForTest(3, 14);
    expect(controller.guess("higher")).toBe(25);
    expect(controller.getState().score).toBe(65);
    expect(controller.getState().combo).toBe(3);
    vi.advanceTimersByTime(500);

    // Tie awards tiePoints without breaking combo
    controller.forceCardsForTest(8, 8);
    expect(controller.guess("higher")).toBe(10);
    expect(controller.getState().score).toBe(75);
    expect(controller.getState().combo).toBe(3);
    vi.advanceTimersByTime(500);

    // Miss deducts missPenalty and resets combo
    controller.forceCardsForTest(12, 3);
    expect(controller.guess("higher")).toBe(-5);
    expect(controller.getState().score).toBe(70);
    expect(controller.getState().combo).toBe(0);
    vi.advanceTimersByTime(500);

    // Pause freezes countdown
    const pausedMs = controller.getState().remainingMs;
    controller.pause();
    expect(controller.guess("higher")).toBe(0);
    vi.advanceTimersByTime(3000);
    expect(controller.getState().remainingMs).toBe(pausedMs);

    controller.resume();
    // Clamp ceiling at 2000
    for (let i = 0; i < 120; i += 1) {
      controller.forceCardsForTest(2, 14);
      controller.guess("higher");
    }
    expect(controller.getState().score).toBe(2000);

    vi.advanceTimersByTime(20_500);
    expect(controller.getState().status).toBe("finished");

    const finishEv = events.find((e) => e.kind === "finish");
    expect(finishEv).toBeDefined();
    if (finishEv && finishEv.kind === "finish") {
      expect(finishEv.score).toBe(2000);
      expect(finishEv.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes paused time, rejects post-deadline guesses, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    let wallMs = 50_000;
    const events: GameEvent[] = [];
    const controller = new LuckyGuessController({
      durationSec: 10,
      winPoints: 20,
      tiePoints: 10,
      missPenalty: 5,
      rng: () => 0.5,
      now: () => wallMs,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    wallMs += 3000;
    vi.advanceTimersByTime(100);
    expect(controller.getState().remainingMs).toBe(7000);

    controller.pause();
    wallMs += 20_000;
    vi.advanceTimersByTime(1000);
    controller.forceCardsForTest(4, 10);
    expect(controller.guess("higher")).toBe(0);
    expect(controller.getState().remainingMs).toBe(7000);

    controller.resume();
    wallMs += 1500;
    expect(controller.guess("higher")).toBe(20);
    expect(controller.getState().isRevealing).toBe(true);
    wallMs += 500;
    vi.advanceTimersByTime(100);
    expect(controller.getState().isRevealing).toBe(false);
    expect(controller.getState().remainingMs).toBe(5000);

    const scoreBeforeDeadline = controller.getState().score;
    controller.forceCardsForTest(4, 10);
    wallMs += 6000;
    expect(controller.guess("higher")).toBe(0);
    expect(controller.getState().status).toBe("finished");
    expect(controller.getState().score).toBe(scoreBeforeDeadline);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    controller.destroy();

    const events2: GameEvent[] = [];
    const ctrl2 = new LuckyGuessController({
      durationSec: 10,
      rng: () => 0.5,
      now: () => wallMs,
      onEmit: (ev) => events2.push(ev),
    });
    ctrl2.start();
    wallMs += 1000;
    vi.advanceTimersByTime(100);
    ctrl2.pause();
    ctrl2.destroy();
    const countAfterDestroy = events2.length;
    ctrl2.resume();
    wallMs += 20_000;
    vi.advanceTimersByTime(2000);
    expect(ctrl2.guess("higher")).toBe(0);
    expect(events2.length).toBe(countAfterDestroy);
  });
});

describe("createLuckyGuessView card-back fallback and arrow key safety", () => {
  it("falls back to ornate CSS when cardBackImage errors and honors editable target guards", () => {
    const { container, defaultView, findAll, winListeners } = createFakeDom();
    const guesses: string[] = [];
    const controller = new LuckyGuessController({
      durationSec: 30,
      onEmit: () => {},
    });
    const view = createLuckyGuessView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveLuckyGuessSkin({ cardBackImage: "/broken-card-back.png" }),
      initialState: controller.getState(),
      onGuess: (dir) => guesses.push(dir),
    });

    const backImg = findAll((el) => el.className === "lg-card-back-img")[0]!;
    const backFallback = findAll((el) => el.className === "lg-card-back-fallback")[0]!;
    expect(backImg.src).toBe("/broken-card-back.png");
    backImg.dispatch("error");
    expect(backImg.style["display"]).toBe("none");
    expect(backFallback.style["display"]).toBe("flex");

    defaultView.dispatch("keydown", { key: "ArrowUp", target: { tagName: "DIV" }, preventDefault: () => {} });
    expect(guesses).toEqual([]);

    view.renderState({ ...controller.getState(), status: "running" });
    defaultView.dispatch("keydown", { key: "ArrowUp", target: { tagName: "TEXTAREA" }, preventDefault: () => {} });
    expect(guesses).toEqual([]);

    defaultView.dispatch("keydown", { key: "ArrowUp", target: { tagName: "DIV" }, preventDefault: () => {} });
    defaultView.dispatch("keydown", { key: "ArrowDown", target: { tagName: "DIV" }, preventDefault: () => {} });
    expect(guesses).toEqual(["higher", "lower"]);

    view.destroy();
    controller.destroy();
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);
  });
});
