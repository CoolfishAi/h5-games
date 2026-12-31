import { afterEach, describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_IDIOM_CHAIN_SKIN,
  IDIOM_BANK,
  IdiomChainController,
  buildIdiomRound,
  idiomChainEngineParamsSchema,
  idiomChainManifest,
  resolveIdiomChainSkin,
} from "../src/index.js";
import { createIdiomChainView } from "../src/view.js";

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

describe("idiom-chain manifest, bank, and strict params", () => {
  it("conforms to GameEngineManifestSchema with 24+ unique 4-char idioms", () => {
    expect(GameEngineManifestSchema.safeParse(idiomChainManifest).success).toBe(true);
    expect(idiomChainManifest.engineId).toBe("idiom-chain");
    expect(idiomChainManifest.mode).toBe("score");
    expect(idiomChainManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "bgImage",
      "tileBg",
      "inkColor",
      "badgeImage",
    ]);

    expect(IDIOM_BANK.length).toBeGreaterThanOrEqual(24);
    expect(new Set(IDIOM_BANK).size).toBe(IDIOM_BANK.length);
    for (const idiom of IDIOM_BANK) {
      expect(Array.from(idiom).length).toBe(4);
    }

    expect(
      idiomChainEngineParamsSchema.safeParse({
        correctPoints: 20,
        wrongPenalty: 5,
      }).success,
    ).toBe(true);
    expect(idiomChainEngineParamsSchema.safeParse({ correctPoints: 99 }).success).toBe(false);
    expect(idiomChainEngineParamsSchema.safeParse({ extra: true }).success).toBe(false);

    const skin = resolveIdiomChainSkin({ tileBg: "#FFFBEB" });
    expect(skin.tileBg).toBe("#FFFBEB");
    expect(skin.inkColor).toBe(DEFAULT_IDIOM_CHAIN_SKIN.inkColor);
  });

  it("builds unambiguous rounds with 6 unique candidates", () => {
    const round = buildIdiomRound("一帆风顺", () => 0.42);
    expect(round.candidates.length).toBe(6);
    expect(new Set(round.candidates).size).toBe(6);
    expect(round.candidates).toContain(round.answerChar);
    const otherChars = round.candidates.filter((c) => c !== round.answerChar);
    for (const ch of otherChars) {
      expect(round.chars).not.toContain(ch);
    }
  });
});

describe("IdiomChainController scoring, streak bonus, clamping, and lifecycle", () => {
  it("scores correct with 3-streak +5 bonus, floors wrong penalty at 0, clamps at 2000, pauses cleanly, and finishes", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new IdiomChainController({
      durationSec: 10,
      correctPoints: 20,
      wrongPenalty: 5,
      rng: () => 0.3,
      onEmit: (ev) => events.push(ev),
    });

    // Ignored before start
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(0);

    controller.start();
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(20);
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(20);
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(25);
    expect(controller.getState().score).toBe(65);
    expect(controller.getState().combo).toBe(3);

    // Wrong pick deducts penalty, resets combo, activates shake
    const wrongChar = controller
      .getState()
      .round.candidates.find((c) => c !== controller.getState().round.answerChar)!;
    expect(controller.pickCandidate(wrongChar)).toBe(-5);
    expect(controller.getState().score).toBe(60);
    expect(controller.getState().combo).toBe(0);
    expect(controller.getState().shakeActive).toBe(true);

    // Floor at 0
    for (let i = 0; i < 20; i += 1) {
      const bad = controller
        .getState()
        .round.candidates.find((c) => c !== controller.getState().round.answerChar)!;
      controller.pickCandidate(bad);
    }
    expect(controller.getState().score).toBe(0);

    // Ceiling <= 2000
    for (let i = 0; i < 120; i += 1) {
      controller.pickCandidate(controller.getState().round.answerChar);
    }
    expect(controller.getState().score).toBe(2000);

    // Pause freezes timer and ignores picks
    const beforePauseMs = controller.getState().remainingMs;
    controller.pause();
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(0);
    vi.advanceTimersByTime(3000);
    expect(controller.getState().remainingMs).toBe(beforePauseMs);

    controller.resume();
    vi.advanceTimersByTime(10_500);
    expect(controller.getState().status).toBe("finished");

    const finishEv = events.find((e) => e.kind === "finish");
    expect(finishEv).toBeDefined();
    if (finishEv && finishEv.kind === "finish") {
      expect(finishEv.score).toBe(2000);
      expect(finishEv.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes paused time, rejects post-deadline picks, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    let wallMs = 50_000;
    const events: GameEvent[] = [];
    const controller = new IdiomChainController({
      durationSec: 10,
      correctPoints: 20,
      wrongPenalty: 5,
      rng: () => 0.3,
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
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(0);
    expect(controller.getState().remainingMs).toBe(7000);

    controller.resume();
    wallMs += 2000;
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(20);
    vi.advanceTimersByTime(100);
    expect(controller.getState().remainingMs).toBe(5000);
    expect(controller.getState().score).toBe(20);

    const scoreBeforeDeadline = controller.getState().score;
    wallMs += 6000;
    expect(controller.pickCandidate(controller.getState().round.answerChar)).toBe(0);
    expect(controller.getState().status).toBe("finished");
    expect(controller.getState().score).toBe(scoreBeforeDeadline);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    controller.destroy();

    const events2: GameEvent[] = [];
    const ctrl2 = new IdiomChainController({
      durationSec: 10,
      rng: () => 0.3,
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
    expect(ctrl2.pickCandidate(ctrl2.getState().round.answerChar)).toBe(0);
    expect(events2.length).toBe(countAfterDestroy);
  });
});

describe("createIdiomChainView resilience and keyboard safety", () => {
  it("falls back when badgeImage fails and ignores keydown on editable targets or paused state", () => {
    const { container, defaultView, findAll, winListeners } = createFakeDom();
    const pickedIndices: number[] = [];
    const controller = new IdiomChainController({
      durationSec: 30,
      onEmit: () => {},
    });
    const view = createIdiomChainView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveIdiomChainSkin({ badgeImage: "/broken-badge.png" }),
      initialState: controller.getState(),
      onPickCandidate: () => {},
      onPickIndex: (idx) => pickedIndices.push(idx),
    });

    const badgeImg = findAll((el) => el.className === "ic-badge-img")[0]!;
    const badgeFallback = findAll((el) => el.className === "ic-badge-fallback")[0]!;
    expect(badgeImg.src).toBe("/broken-badge.png");
    badgeImg.dispatch("error");
    expect(badgeImg.style["display"]).toBe("none");
    expect(badgeFallback.style["display"]).toBe("inline-flex");

    // Idle state ignores keydown
    defaultView.dispatch("keydown", { key: "1", target: { tagName: "BODY" }, preventDefault: () => {} });
    expect(pickedIndices).toEqual([]);

    // Running state ignores editable targets
    view.renderState({ ...controller.getState(), status: "running" });
    defaultView.dispatch("keydown", { key: "1", target: { tagName: "INPUT" }, preventDefault: () => {} });
    expect(pickedIndices).toEqual([]);

    // Running state accepts digit 1..6 on non-editable target
    defaultView.dispatch("keydown", { key: "2", target: { tagName: "DIV" }, preventDefault: () => {} });
    expect(pickedIndices).toEqual([1]);

    view.destroy();
    controller.destroy();
    expect(winListeners.get("keydown")?.size ?? 0).toBe(0);
  });
});
