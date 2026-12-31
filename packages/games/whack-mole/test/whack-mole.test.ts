import { afterEach, describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_WHACK_MOLE_SKIN,
  WhackMoleController,
  resolveWhackMoleSkin,
  whackMoleEngineParamsSchema,
  whackMoleManifest,
} from "../src/index.js";
import { createWhackMoleView } from "../src/view.js";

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
  listeners: Map<string, Set<() => void>>;
  ownerDocument: { createElement: (tag: string) => FakeEl };
  append: (...nodes: FakeEl[]) => void;
  appendChild: (node: FakeEl) => FakeEl;
  removeChild: (node: FakeEl) => FakeEl;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  addEventListener: (ev: string, fn: () => void) => void;
  removeEventListener: (ev: string, fn: () => void) => void;
  dispatch: (ev: string) => void;
}

function createFakeDom(): { container: FakeEl; findAll: (pred: (el: FakeEl) => boolean) => FakeEl[] } {
  const doc = {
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
          return k === "src" ? (this._src || null) : null;
        },
        addEventListener(ev: string, fn: () => void) {
          let set = this.listeners.get(ev);
          if (!set) {
            set = new Set();
            this.listeners.set(ev, set);
          }
          set.add(fn);
        },
        removeEventListener(ev: string, fn: () => void) {
          this.listeners.get(ev)?.delete(fn);
        },
        dispatch(ev: string) {
          for (const fn of this.listeners.get(ev) ?? []) fn();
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
  return { container, findAll };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("whack-mole manifest and strict params", () => {
  it("conforms to GameEngineManifestSchema with mole sprite skin slots", () => {
    expect(GameEngineManifestSchema.safeParse(whackMoleManifest).success).toBe(true);
    expect(whackMoleManifest.engineId).toBe("whack-mole");
    expect(whackMoleManifest.mode).toBe("score");
    expect(whackMoleManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "bgImage",
      "moleImage",
      "goldenMoleImage",
      "hazardMoleImage",
      "malletImage",
    ]);

    expect(
      whackMoleEngineParamsSchema.safeParse({
        gridSize: 9,
        molePoints: 10,
        goldenPoints: 25,
        hazardPenalty: 15,
        spawnIntervalMs: 650,
      }).success,
    ).toBe(true);
    expect(whackMoleEngineParamsSchema.safeParse({ gridSize: 4 }).success).toBe(false);
    expect(whackMoleEngineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const skin = resolveWhackMoleSkin({ moleImage: "/assets/nano-banana/sprite-mole-normal.png" });
    expect(skin.moleImage).toBe("/assets/nano-banana/sprite-mole-normal.png");
    expect(skin.themePrimary).toBe(DEFAULT_WHACK_MOLE_SKIN.themePrimary);
  });
});

describe("WhackMoleController scoring, clamping, pause, and finish lifecycle", () => {
  it("scores normal/golden/hazard moles, clamps to [0, 2000], freezes on pause, and emits finish", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new WhackMoleController({
      durationSec: 10,
      molePoints: 10,
      goldenPoints: 25,
      hazardPenalty: 15,
      spawnIntervalMs: 500,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    controller.forceSpawnForTest(0, "normal");
    expect(controller.whackHole(0)).toBe(10);
    expect(controller.getState().score).toBe(10);
    expect(controller.getState().combo).toBe(1);

    // Double-tapping already whacked hole is a no-op
    expect(controller.whackHole(0)).toBe(0);

    // Golden mole builds combo
    controller.forceSpawnForTest(1, "golden");
    expect(controller.whackHole(1)).toBe(25);
    expect(controller.getState().score).toBe(35);
    expect(controller.getState().combo).toBe(2);

    // Hazard mole resets combo and deducts penalty, flooring at 0
    controller.forceSpawnForTest(2, "hazard");
    expect(controller.whackHole(2)).toBe(-15);
    expect(controller.getState().score).toBe(20);
    expect(controller.getState().combo).toBe(0);

    for (let i = 0; i < 3; i += 1) {
      controller.forceSpawnForTest(3, "hazard");
      controller.whackHole(3);
    }
    expect(controller.getState().score).toBe(0);

    // Clamping ceiling <= 2000 (anti-cheat compliance)
    for (let i = 0; i < 95; i += 1) {
      controller.forceSpawnForTest(4, "golden");
      controller.whackHole(4);
    }
    expect(controller.getState().score).toBe(2000);

    // Pause freezes countdown
    const beforePauseMs = controller.getState().remainingMs;
    controller.pause();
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

  it("enforces wall-clock deadline under delayed callbacks, updates mole TTLs via deltaMs, excludes pause, rejects post-deadline whacks with 0 extra points, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    let wallMs = 90_000;
    const events: GameEvent[] = [];
    const controller = new WhackMoleController({
      durationSec: 10,
      molePoints: 10,
      spawnIntervalMs: 5000,
      now: () => wallMs,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    controller.forceSpawnForTest(0, "normal");
    for (let i = 0; i < 4; i += 1) {
      wallMs += 500;
      vi.advanceTimersByTime(100);
    }
    expect(controller.getState().remainingMs).toBe(8000);
    // 2000ms elapsed expired the 1800ms mole TTL on hole 0
    expect(controller.getState().holes[0]!.moleKind).toBeNull();

    controller.pause();
    controller.forceSpawnForTest(1, "golden");
    wallMs += 15_000;
    vi.advanceTimersByTime(500);
    expect(controller.getState().status).toBe("paused");
    expect(controller.whackHole(1)).toBe(0);
    expect(controller.getState().remainingMs).toBe(8000);

    controller.resume();
    expect(controller.whackHole(1)).toBe(25);
    const scoreBeforeDeadline = controller.getState().score;
    expect(scoreBeforeDeadline).toBe(25);

    // Post-deadline whack expires immediately with 0 extra points
    controller.forceSpawnForTest(2, "golden");
    wallMs += 8_500;
    expect(controller.whackHole(2)).toBe(0);
    expect(controller.getState().status).toBe("finished");
    expect(controller.getState().score).toBe(scoreBeforeDeadline);
    expect(events.filter((e) => e.kind === "finish")).toHaveLength(1);

    // Destroy while paused prevents timer resurrection on resume()
    const events2: GameEvent[] = [];
    const ctrl2 = new WhackMoleController({
      durationSec: 10,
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
    ctrl2.forceSpawnForTest(0, "normal");
    expect(ctrl2.whackHole(0)).toBe(0);
  });
});

describe("createWhackMoleView broken image resilience", () => {
  it("hides failed mole sprite images and falls back to emoji cleanly", () => {
    const { container, findAll } = createFakeDom();
    const view = createWhackMoleView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveWhackMoleSkin({ moleImage: "/broken-mole.png" }),
      initialState: {
        status: "running",
        score: 0,
        combo: 0,
        remainingMs: 20_000,
        holes: [
          { index: 0, moleKind: "normal", hitFeedback: null },
          ...Array.from({ length: 8 }, (_, idx) => ({
            index: idx + 1,
            moleKind: null as "normal" | "golden" | "hazard" | null,
            hitFeedback: null as string | null,
          })),
        ],
      },
      onWhackHole: () => {},
    });

    const imgs = findAll((el) => el.className === "wm-mole-img");
    const fallbacks = findAll((el) => el.className === "wm-mole-fallback");
    expect(imgs.length).toBe(9);

    imgs[0]!.dispatch("error");
    expect(imgs[0]!.style["display"]).toBe("none");
    expect(fallbacks[0]!.style["display"]).toBe("inline-flex");

    // Custom malletImage skin slot must wire into view and hide cleanly on error
    view.applySkin(resolveWhackMoleSkin({ malletImage: "/custom-mallet.png" }));
    const malletImg = findAll((el) => el.className === "wm-mallet-img")[0];
    expect(malletImg).toBeDefined();
    expect(malletImg!.src).toBe("/custom-mallet.png");
    malletImg!.dispatch("error");
    expect(malletImg!.style["display"]).toBe("none");

    view.destroy();
  });
});
