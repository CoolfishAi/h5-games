import { afterEach, describe, expect, it, vi } from "vitest";
import {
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
  listeners: Map<string, Set<() => void>>;
  ownerDocument: { createElement: (tag: string) => FakeEl };
  append: (...nodes: FakeEl[]) => void;
  appendChild: (node: FakeEl) => FakeEl;
  removeChild: (node: FakeEl) => FakeEl;
  setAttribute: (k: string, v: string) => void;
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
  it("flips chosen card, ignores rapid taps while busy, allows redraw from revealed, and resets cleanly", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new FlipCardController({
      cardCount: 6,
      flipDurationMs: 800,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.getState()).toEqual({ kind: "idle", cardCount: 6 });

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

    // Rapid tap ignored during flip animation
    expect(controller.selectCard(0)).toBe(false);

    vi.advanceTimersByTime(799);
    expect(controller.getState().kind).toBe("flipping");

    vi.advanceTimersByTime(1);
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
