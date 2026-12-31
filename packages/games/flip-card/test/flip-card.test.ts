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
  DEFAULT_FLIP_CARD_SKIN,
  FlipCardController,
  flipCardEngineParamsSchema,
  flipCardManifest,
  flipCardModule,
  resolveFlipCardSkin,
} from "../src/index.js";
import { createFlipCardView } from "../src/view.js";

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

function makeWinOutcome(prizeId = "prize-1", prizeName = "轻奢香薰礼盒"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-flip-card"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-aroma.jpg",
      wonAt: "2026-05-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("FLIP-2026-9999"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("flip-card manifest and strict engine params", () => {
  it("conforms to GameEngineManifestSchema and validates cardCount 6 or 9 strictly", () => {
    expect(GameEngineManifestSchema.safeParse(flipCardManifest).success).toBe(true);
    expect(flipCardManifest.engineId).toBe("flip-card");
    expect(flipCardManifest.mode).toBe("lottery");
    expect(flipCardManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "cardFrontBg",
      "centerButtonText",
      "bgImage",
      "cardBackImage",
    ]);

    expect(
      flipCardEngineParamsSchema.safeParse({ cardCount: 6, flipDurationMs: 950 })
        .success,
    ).toBe(true);
    expect(
      flipCardEngineParamsSchema.safeParse({ cardCount: 9 }).success,
    ).toBe(true);
    expect(
      flipCardEngineParamsSchema.safeParse({ cardCount: 5 }).success,
    ).toBe(false);
    expect(
      flipCardEngineParamsSchema.safeParse({ extraField: 1 }).success,
    ).toBe(false);

    const skin = resolveFlipCardSkin({
      cardBackImage: "/assets/nano-banana/flip-card-back.jpg",
    });
    expect(skin.cardBackImage).toBe("/assets/nano-banana/flip-card-back.jpg");
    expect(skin.cardFrontBg).toBe(DEFAULT_FLIP_CARD_SKIN.cardFrontBg);
  });
});

describe("FlipCardController lifecycle and double-click guard", () => {
  it("flips chosen card, guards rapid taps, overlapping reveals, and pause-deferred completion, allows redraw, and cleans up on destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const phases: string[] = [];
    const controller = new FlipCardController({
      cardCount: 6,
      flipDurationMs: 800,
      onEmit: (ev) => events.push(ev),
      onStateChange: (s) => phases.push(s.kind),
    });

    expect(controller.getState()).toEqual({ kind: "idle", cardCount: 6 });

    controller.setPaused(true);
    expect(controller.selectCard(1)).toBe(false);
    controller.setPaused(false);

    expect(controller.selectCard(2)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      cardCount: 6,
      selectedCardIndex: 2,
    });
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid tap on another card ignored while requesting
    expect(controller.selectCard(4)).toBe(false);
    expect(events).toHaveLength(1);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("flipping");

    // Rapid tap and overlapping reveal_draw ignored during flip animation
    expect(controller.selectCard(0)).toBe(false);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("prize-overlap"),
        outcome: makeWinOutcome("prize-overlap", "覆盖奖"),
      }),
    ).toBe(false);

    // Pause defers reveal completion until resume
    controller.setPaused(true);
    vi.advanceTimersByTime(800);
    expect(controller.getState().kind).toBe("flipping");
    expect(events).toHaveLength(1);

    controller.setPaused(false);
    expect(controller.getState()).toEqual({
      kind: "revealed",
      cardCount: 6,
      selectedCardIndex: 2,
      prizeId,
      outcome,
    });
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Redraw directly from revealed
    expect(controller.selectCard(5)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      cardCount: 6,
      selectedCardIndex: 5,
    });

    controller.reset();
    expect(controller.getState()).toEqual({ kind: "idle", cardCount: 6 });

    // Destroy clears pending timers and turns subsequent reset into a no-op
    expect(controller.selectCard(3)).toBe(true);
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    const beforeEvents = events.length;
    const beforePhases = phases.length;
    controller.destroy();
    expect(vi.getTimerCount()).toBe(0);
    controller.reset();
    expect(controller.getState().kind).toBe("flipping");
    expect(phases.length).toBe(beforePhases);
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(beforeEvents);
  });
});

describe("flipCardModule runtime skin binding and lifecycle", () => {
  it("binds CSS skin vars on mount and applySkin, updates DOM visuals, defers reveal on pause, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-flip-card",
      engineId: "flip-card",
      title: "好运翻牌",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#0D9488",
        accentColor: "#F59E0B",
        themeBgTop: "#0F3D3E",
        themeBgBottom: "#091A22",
        cardFrontBg: "#FFFBEB",
        cardBackImage: "/assets/nano-banana/flip-card-back.jpg",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "好运翻牌",
        description: "说明",
        imageUrl: "/assets/saas/cover-flip-card.jpg",
      },
      prizes: [
        {
          prizeId: "prize-1",
          kind: "redeem_code",
          name: "轻奢香薰礼盒",
          imageUrl: "/assets/nano-banana/prize-aroma.jpg",
          weight: 100,
          totalStock: 10,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
      engineParams: { cardCount: 6, flipDurationMs: 700 },
    });

    const runtime = await flipCardModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const stage = container.children[0]!;
    expect(stage.style["--h5-theme-primary"]).toBe("#0D9488");
    expect(stage.style["--h5-accent-color"]).toBe("#F59E0B");
    expect(stage.style["--h5-theme-bg-top"]).toBe("#0F3D3E");
    expect(stage.style["--h5-theme-bg-bottom"]).toBe("#091A22");
    expect(stage.getAttribute("data-skin-primary")).toBe("#0D9488");
    expect(stage.getAttribute("data-skin-accent")).toBe("#F59E0B");

    runtime.applySkin({
      themePrimary: "#E11D48",
      accentColor: "#FDE047",
      themeBgTop: "#881337",
      themeBgBottom: "#1F0712",
      cardFrontBg: "#FEF2F2",
      cardBackImage: "/assets/nano-banana/flip-card-back-v2.jpg",
    });
    expect(stage.style["--h5-theme-primary"]).toBe("#E11D48");
    expect(stage.style["--h5-accent-color"]).toBe("#FDE047");
    expect(stage.style["--fc-primary"]).toBe("#E11D48");
    expect(stage.style["--fc-accent"]).toBe("#FDE047");
    expect(stage.style["--fc-front-bg"]).toBe("#FEF2F2");
    expect(stage.getAttribute("data-skin-primary")).toBe("#E11D48");
    expect(stage.getAttribute("data-skin-accent")).toBe("#FDE047");
    const firstBack = findAll((el) => el.className === "fc-face fc-back")[0]!;
    expect(firstBack.style["backgroundImage"]).toBe(
      'url("/assets/nano-banana/flip-card-back-v2.jpg")',
    );

    runtime.start();
    runtime.start();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    const prizeId = parsePrizeId("prize-1");
    runtime.dispatch({ kind: "reveal_draw", prizeId, outcome: makeWinOutcome() });
    runtime.pause();
    vi.advanceTimersByTime(700);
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

describe("createFlipCardView broken image resilience", () => {
  it("hides failed revealed prize thumbnail and falls back to the card emblem", () => {
    const { container, findAll } = createFakeDom();
    const view = createFlipCardView({
      container: container as unknown as HTMLElement,
      cardCount: 6,
      initialSkin: resolveFlipCardSkin({}),
      initialState: {
        kind: "revealed",
        cardCount: 6,
        selectedCardIndex: 1,
        prizeId: parsePrizeId("prize-1"),
        outcome: makeWinOutcome(),
      },
      onSelectCard: () => {},
    });

    const thumbs = findAll((el) => el.className === "fc-front-thumb");
    const emblems = findAll((el) => el.className === "fc-front-emblem");
    expect(thumbs[1]!.style["display"]).toBe("block");
    expect(emblems[1]!.style["display"]).toBe("none");

    thumbs[1]!.dispatch("error");
    expect(thumbs[1]!.style["display"]).toBe("none");
    expect(emblems[1]!.style["display"]).toBe("inline-flex");

    view.destroy();
  });
});
