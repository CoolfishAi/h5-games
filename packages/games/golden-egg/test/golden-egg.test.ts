import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  GameEngineManifestSchema,
  parseActivityId,
  parseParticipantId,
  parsePrizeId,
  parsePrizeRecordId,
  parseRedeemCode,
  type DrawOutcome,
  type GameEvent,
} from "@h5-games/contract";
import {
  DEFAULT_GOLDEN_EGG_SKIN,
  GoldenEggController,
  goldenEggEngineParamsSchema,
  goldenEggManifest,
  goldenEggModule,
  resolveGoldenEggSkin,
} from "../src/index.js";
import { createGoldenEggView } from "../src/view.js";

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
  attrs: Map<string, string>;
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
      const attrs = new Map<string, string>();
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
        attrs,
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
        setAttribute(k: string, v: string) {
          attrs.set(k, v);
        },
        getAttribute(k: string) {
          if (k === "src") return this._src || null;
          return attrs.get(k) ?? null;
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

function makeWinOutcome(prizeId = "prize-1", prizeName = "智能家电礼盒"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-golden-egg"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
      wonAt: "2026-05-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("EGG-2026-8888"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

function makeMissOutcome(): DrawOutcome {
  return {
    kind: "miss",
    prizeId: parsePrizeId("prize-miss"),
    prizeName: "再接再厉",
    message: "差一点点，下次一定中",
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("golden-egg manifest and strict engine params", () => {
  it("conforms to GameEngineManifestSchema with canonical and prop skin slots", () => {
    expect(GameEngineManifestSchema.safeParse(goldenEggManifest).success).toBe(true);
    expect(goldenEggManifest.engineId).toBe("golden-egg");
    expect(goldenEggManifest.mode).toBe("lottery");
    expect(goldenEggManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "eggImage",
      "eggCrackedImage",
      "hammerImage",
    ]);

    expect(
      goldenEggEngineParamsSchema.safeParse({ eggCount: 3, crackDurationMs: 1100 })
        .success,
    ).toBe(true);
    expect(
      goldenEggEngineParamsSchema.safeParse({ eggCount: 2 }).success,
    ).toBe(false);
    expect(
      goldenEggEngineParamsSchema.safeParse({ unknownKey: true }).success,
    ).toBe(false);

    const skin = resolveGoldenEggSkin({
      themePrimary: "#dc2626",
      eggImage: "/assets/nano-banana/egg-golden-intact.png",
    });
    expect(skin.themePrimary).toBe("#dc2626");
    expect(skin.eggImage).toBe("/assets/nano-banana/egg-golden-intact.png");
    expect(skin.centerButtonText).toBe(DEFAULT_GOLDEN_EGG_SKIN.centerButtonText);
  });
});

describe("GoldenEggController lifecycle and double-click guard", () => {
  it("swings, cracks, guards rapid taps, overlapping reveals, and pause-deferred completion, allows redraw, and cleans up on destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const phases: string[] = [];
    const controller = new GoldenEggController({
      eggCount: 3,
      crackDurationMs: 900,
      onEmit: (ev) => events.push(ev),
      onStateChange: (s) => phases.push(s.kind),
    });

    expect(controller.getState()).toEqual({ kind: "idle", eggCount: 3 });

    controller.setPaused(true);
    expect(controller.smashEgg(0)).toBe(false);
    controller.setPaused(false);

    // Select egg 1
    expect(controller.smashEgg(1)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      eggCount: 3,
      selectedEggIndex: 1,
    });
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid second tap while requesting is ignored
    expect(controller.smashEgg(2)).toBe(false);
    expect(events).toHaveLength(1);

    // Server resolves draw -> enters cracking animation
    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("cracking");

    // Rapid click and overlapping reveal_draw during cracking are ignored
    expect(controller.smashEgg(0)).toBe(false);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("prize-miss"),
        outcome: makeMissOutcome(),
      }),
    ).toBe(false);

    // Pause defers reveal completion until resume
    controller.setPaused(true);
    vi.advanceTimersByTime(900);
    expect(controller.getState().kind).toBe("cracking");
    expect(events).toHaveLength(1);

    controller.setPaused(false);
    expect(controller.getState()).toEqual({
      kind: "revealed",
      eggCount: 3,
      selectedEggIndex: 1,
      prizeId,
      outcome,
    });
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Redraw directly from revealed (post modal dismiss)
    expect(controller.smashEgg(2)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      eggCount: 3,
      selectedEggIndex: 2,
    });

    // Miss resolution & clean reset
    controller.dispatch({
      kind: "reveal_draw",
      prizeId: parsePrizeId("prize-miss"),
      outcome: makeMissOutcome(),
    });
    vi.runAllTimers();
    expect(controller.getState().kind).toBe("revealed");

    controller.reset();
    expect(controller.getState()).toEqual({ kind: "idle", eggCount: 3 });

    // Destroy clears pending timers and turns subsequent reset into a no-op
    expect(controller.smashEgg(0)).toBe(true);
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    const beforeEvents = events.length;
    const beforePhases = phases.length;
    controller.destroy();
    expect(vi.getTimerCount()).toBe(0);
    controller.reset();
    expect(controller.getState().kind).toBe("cracking");
    expect(phases.length).toBe(beforePhases);
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(beforeEvents);
  });
});

describe("goldenEggModule runtime skin binding and lifecycle", () => {
  it("binds CSS skin vars on mount and applySkin, updates DOM visuals, defers reveal on pause, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-golden-egg",
      engineId: "golden-egg",
      title: "幸运砸金蛋",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#DC2626",
        accentColor: "#FBBF24",
        themeBgTop: "#7F1D1D",
        themeBgBottom: "#2A0708",
        eggImage: "/assets/nano-banana/egg-golden-intact.png",
        hammerImage: "/assets/nano-banana/hammer-gold.png",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "幸运砸金蛋",
        description: "说明",
        imageUrl: "/assets/saas/cover-golden-egg.jpg",
      },
      prizes: [
        {
          prizeId: "prize-1",
          kind: "redeem_code",
          name: "智能家电礼盒",
          imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
          weight: 100,
          totalStock: 10,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
      engineParams: { eggCount: 3, crackDurationMs: 800 },
    });

    const runtime = await goldenEggModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const stage = container.children[0]!;
    expect(stage.style["--h5-theme-primary"]).toBe("#DC2626");
    expect(stage.style["--h5-accent-color"]).toBe("#FBBF24");
    expect(stage.style["--h5-theme-bg-top"]).toBe("#7F1D1D");
    expect(stage.style["--h5-theme-bg-bottom"]).toBe("#2A0708");
    expect(stage.getAttribute("data-skin-primary")).toBe("#DC2626");
    expect(stage.getAttribute("data-skin-accent")).toBe("#FBBF24");

    runtime.applySkin({
      themePrimary: "#D97706",
      accentColor: "#FEF08A",
      themeBgTop: "#92400E",
      themeBgBottom: "#1C1917",
      eggImage: "/assets/nano-banana/egg-golden-intact-v2.png",
      hammerImage: "/assets/nano-banana/hammer-gold-v2.png",
    });
    expect(stage.style["--h5-theme-primary"]).toBe("#D97706");
    expect(stage.style["--h5-accent-color"]).toBe("#FEF08A");
    expect(stage.getAttribute("data-skin-primary")).toBe("#D97706");
    expect(stage.getAttribute("data-skin-accent")).toBe("#FEF08A");
    expect(stage.style["background"]).toBe(
      "linear-gradient(180deg, #92400E 0%, #1C1917 100%)",
    );
    const firstEggImg = findAll((el) => el.className === "ge-egg-img")[0]!;
    expect(firstEggImg.src).toBe("/assets/nano-banana/egg-golden-intact-v2.png");

    runtime.start();
    runtime.start();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    const prizeId = parsePrizeId("prize-1");
    runtime.dispatch({ kind: "reveal_draw", prizeId, outcome: makeWinOutcome() });
    runtime.pause();
    vi.advanceTimersByTime(800);
    expect(events).toHaveLength(1);
    runtime.resume();
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    runtime.start();
    runtime.dispatch({ kind: "reveal_draw", prizeId, outcome: makeWinOutcome() });
    expect(vi.getTimerCount()).toBe(1);
    runtime.destroy();
    expect(vi.getTimerCount()).toBe(0);
    expect(container.children).toHaveLength(0);
    runtime.reset();
    vi.advanceTimersByTime(2000);
    expect(events).toHaveLength(3);
  });
});

describe("createGoldenEggView broken image resilience", () => {
  it("hides failed egg, hammer, and prize images and reveals the fallback egg cleanly", () => {
    const { container, findAll } = createFakeDom();
    const view = createGoldenEggView({
      container: container as unknown as HTMLElement,
      eggCount: 3,
      initialSkin: resolveGoldenEggSkin({
        eggImage: "/broken-egg.png",
        hammerImage: "/broken-hammer.png",
      }),
      initialState: {
        kind: "revealed",
        eggCount: 3,
        selectedEggIndex: 0,
        prizeId: parsePrizeId("prize-1"),
        outcome: makeWinOutcome(),
      },
      onSelectEgg: () => {},
    });

    const eggImgs = findAll((el) => el.className === "ge-egg-img");
    const fallbacks = findAll((el) => el.className === "ge-egg-fallback");
    const hammers = findAll((el) => el.className === "ge-hammer");
    const prizeThumbs = findAll((el) => el.className === "ge-prize-float-thumb");

    eggImgs[0]!.dispatch("error");
    expect(eggImgs[0]!.style["display"]).toBe("none");
    expect(fallbacks[0]!.style["display"]).toBe("block");

    hammers[0]!.dispatch("error");
    expect(hammers[0]!.style["display"]).toBe("none");

    prizeThumbs[0]!.dispatch("error");
    expect(prizeThumbs[0]!.style["display"]).toBe("none");

    view.destroy();
  });
});
