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
  DEFAULT_SHAKE_GIFT_SKIN,
  ShakeGiftController,
  isShakeAccelerationExceeded,
  resolveShakeGiftSkin,
  shakeGiftEngineParamsSchema,
  shakeGiftManifest,
} from "../src/index.js";
import { createShakeGiftView } from "../src/view.js";

function makeWinOutcome(): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId("rec-shake-1"),
      activityId: parseActivityId("act-shake-gift"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId("prize-1"),
      prizeName: "惊喜礼盒大奖",
      prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
      wonAt: "2026-06-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("SHK-2026-1234"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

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

describe("shake-gift manifest, params, and accelerometer threshold", () => {
  it("conforms to GameEngineManifestSchema and detects real shakes over gentle tilt", () => {
    expect(GameEngineManifestSchema.safeParse(shakeGiftManifest).success).toBe(true);
    expect(shakeGiftManifest.engineId).toBe("shake-gift");
    expect(shakeGiftManifest.mode).toBe("lottery");
    expect(shakeGiftManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "giftBoxImage",
    ]);

    expect(shakeGiftEngineParamsSchema.safeParse({ shakeDurationMs: 1100 }).success).toBe(true);
    expect(shakeGiftEngineParamsSchema.safeParse({ shakeDurationMs: 200 }).success).toBe(false);
    expect(shakeGiftEngineParamsSchema.safeParse({ unknownField: true }).success).toBe(false);

    const skin = resolveShakeGiftSkin({ giftBoxImage: "/assets/nano-banana/prop-shake-giftbox.png" });
    expect(skin.giftBoxImage).toBe("/assets/nano-banana/prop-shake-giftbox.png");
    expect(skin.centerButtonText).toBe(DEFAULT_SHAKE_GIFT_SKIN.centerButtonText);

    expect(isShakeAccelerationExceeded(0, 9.8, 0)).toBe(false);
    expect(isShakeAccelerationExceeded(4, 10, 3)).toBe(false);
    expect(isShakeAccelerationExceeded(16, 12, 5)).toBe(true);
  });
});

describe("ShakeGiftController lifecycle, modal pause guard, and redraw", () => {
  it("ignores shakes while paused or busy, resolves reveal, allows direct redraw when resumed, and resets cleanly", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new ShakeGiftController({
      shakeDurationMs: 1000,
      onEmit: (ev) => events.push(ev),
    });

    // Modal open -> paused -> devicemotion/click shake ignored
    controller.setPaused(true);
    expect(controller.triggerShake()).toBe(false);
    expect(events).toHaveLength(0);

    controller.setPaused(false);
    expect(controller.triggerShake()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid second shake ignored while requesting
    expect(controller.triggerShake()).toBe(false);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("shaking");

    vi.advanceTimersByTime(1000);
    expect(controller.getState().kind).toBe("revealed");
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // While PrizeResultModal is open (paused), shake cannot lock runtime
    controller.setPaused(true);
    expect(controller.triggerShake()).toBe(false);
    expect(controller.getState().kind).toBe("revealed");

    // Resume after closing modal -> direct re-shake works
    controller.setPaused(false);
    expect(controller.triggerShake()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");

    controller.reset();
    expect(controller.getState().kind).toBe("idle");
  });
});

describe("createShakeGiftView broken image resilience", () => {
  it("hides failed gift box and revealed prize images and reveals fallbacks cleanly", () => {
    const { container, findAll } = createFakeDom();
    const view = createShakeGiftView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveShakeGiftSkin({ giftBoxImage: "/broken-gift.png" }),
      initialState: {
        kind: "revealed",
        shakeCount: 1,
        prizeId: parsePrizeId("prize-1"),
        outcome: makeWinOutcome(),
      },
      onShakeClick: () => {},
      canRequestMotionPermission: false,
      onRequestMotionPermission: async () => {},
    });

    const giftImg = findAll((el) => el.className === "sg-gift-img")[0]!;
    const giftFallback = findAll((el) => el.className === "sg-gift-fallback")[0]!;
    const prizeThumb = findAll((el) => el.className === "sg-prize-thumb")[0]!;
    const prizeFallback = findAll((el) => el.className === "sg-prize-fallback")[0]!;

    giftImg.dispatch("error");
    expect(giftImg.style["display"]).toBe("none");
    expect(giftFallback.style["display"]).toBe("flex");

    prizeThumb.dispatch("error");
    expect(prizeThumb.style["display"]).toBe("none");
    expect(prizeFallback.style["display"]).toBe("inline-flex");

    // Re-applying skin after prize image failed must NOT re-expose broken <img>
    view.applySkin(resolveShakeGiftSkin({ themePrimary: "#7C3AED" }));
    expect(prizeThumb.style["display"]).toBe("none");
    expect(prizeFallback.style["display"]).toBe("inline-flex");

    view.destroy();
  });
});
