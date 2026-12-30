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
  type PrizeConfig,
} from "@h5-games/contract";
import {
  DEFAULT_SLOT_MACHINE_SKIN,
  SlotMachineController,
  resolveSlotMachineSkin,
  resolveSlotReelsForOutcome,
  slotMachineEngineParamsSchema,
  slotMachineManifest,
} from "../src/index.js";
import { createSlotMachineView } from "../src/view.js";

const SAMPLE_PRIZES: readonly PrizeConfig[] = [
  {
    prizeId: parsePrizeId("prize-1"),
    kind: "redeem_code",
    name: "特等奖 定制礼盒",
    imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
    weight: 10,
    totalStock: 5,
    instructions: "到店核销",
    expiresAt: "2028-12-31T23:59:59+08:00",
  },
  {
    prizeId: parsePrizeId("prize-2"),
    kind: "redeem_code",
    name: "现磨咖啡券",
    imageUrl: "/assets/nano-banana/prize-coffee.jpg",
    weight: 30,
    totalStock: 20,
    instructions: "到店核销",
    expiresAt: "2028-12-31T23:59:59+08:00",
  },
  {
    prizeId: parsePrizeId("prize-miss"),
    kind: "none",
    name: "再接再厉",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  },
];

function makeWinOutcome(prizeId = "prize-1", prizeName = "特等奖 定制礼盒"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-slot-machine"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
      wonAt: "2026-06-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("SLOT-2026-7777"),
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
    message: "差一点就三连啦，再摇一次吧",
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

describe("slot-machine manifest, strict params, and reel resolution", () => {
  it("conforms to GameEngineManifestSchema and maps win/miss outcomes to 3-reel alignments", () => {
    expect(GameEngineManifestSchema.safeParse(slotMachineManifest).success).toBe(true);
    expect(slotMachineManifest.engineId).toBe("slot-machine");
    expect(slotMachineManifest.mode).toBe("lottery");
    expect(slotMachineManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "cabinetAccent",
      "bgImage",
    ]);

    expect(slotMachineEngineParamsSchema.safeParse({ spinDurationMs: 2200 }).success).toBe(true);
    expect(slotMachineEngineParamsSchema.safeParse({ spinDurationMs: 800 }).success).toBe(false);
    expect(slotMachineEngineParamsSchema.safeParse({ bogus: 1 }).success).toBe(false);

    const skin = resolveSlotMachineSkin({ themePrimary: "#9333ea" });
    expect(skin.themePrimary).toBe("#9333ea");
    expect(skin.centerButtonText).toBe(DEFAULT_SLOT_MACHINE_SKIN.centerButtonText);

    const winReels = resolveSlotReelsForOutcome(SAMPLE_PRIZES, makeWinOutcome("prize-2", "现磨咖啡券"));
    expect(winReels).toEqual([1, 1, 1]);

    const missReels = resolveSlotReelsForOutcome(SAMPLE_PRIZES, makeMissOutcome());
    expect(new Set(missReels).size).toBeGreaterThan(1);
  });
});

describe("SlotMachineController lifecycle and double-click guard", () => {
  it("spins, reveals, guards rapid pulls & paused state, allows direct redraw, and resets", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new SlotMachineController({
      prizes: SAMPLE_PRIZES,
      spinDurationMs: 1800,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.getState().kind).toBe("idle");

    controller.setPaused(true);
    expect(controller.pullLever()).toBe(false);
    controller.setPaused(false);

    expect(controller.pullLever()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid second pull ignored while requesting
    expect(controller.pullLever()).toBe(false);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("spinning");

    // Ignored during spin
    expect(controller.pullLever()).toBe(false);

    vi.advanceTimersByTime(1799);
    expect(controller.getState().kind).toBe("spinning");

    vi.advanceTimersByTime(1);
    const revealed = controller.getState();
    expect(revealed.kind).toBe("revealed");
    if (revealed.kind === "revealed") {
      expect(revealed.reels).toEqual([0, 0, 0]);
    }
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Direct re-pull from revealed
    expect(controller.pullLever()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");

    controller.reset();
    expect(controller.getState().kind).toBe("idle");
  });
});

describe("createSlotMachineView broken image resilience", () => {
  it("hides failed reel prize images and shows fallback emblem cleanly", () => {
    const { container, findAll } = createFakeDom();
    const view = createSlotMachineView({
      container: container as unknown as HTMLElement,
      prizes: SAMPLE_PRIZES,
      initialSkin: resolveSlotMachineSkin({}),
      initialState: { kind: "idle", reels: [0, 1, 2] },
      onPullLever: () => {},
    });

    const imgs = findAll((el) => el.className === "sm-reel-img");
    const fallbacks = findAll((el) => el.className === "sm-reel-fallback");
    expect(imgs.length).toBeGreaterThanOrEqual(3);
    expect(fallbacks.length).toBeGreaterThanOrEqual(3);

    imgs[0]!.dispatch("error");
    expect(imgs[0]!.style["display"]).toBe("none");
    expect(fallbacks[0]!.style["display"]).toBe("inline-flex");

    view.destroy();
  });

  it("cycles reel symbols and locks reels sequentially during spin rather than revealing all 3 target reels immediately", () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const view = createSlotMachineView({
      container: container as unknown as HTMLElement,
      prizes: SAMPLE_PRIZES,
      spinDurationMs: 2000,
      initialSkin: resolveSlotMachineSkin({}),
      initialState: { kind: "idle", reels: [0, 1, 2] },
      onPullLever: () => {},
    });

    view.renderState({
      kind: "spinning",
      targetReels: [0, 0, 0],
      prizeId: parsePrizeId("prize-1"),
      outcome: makeWinOutcome("prize-1", "特等奖 定制礼盒"),
    });

    const labels = findAll((el) => el.className === "sm-reel-label");
    // On frame 0 of spinning, reels must NOT already all show the winning prize simultaneously
    const frame0Texts = labels.map((l) => l.textContent);
    expect(new Set(frame0Texts).size).toBeGreaterThan(1);

    // After reel 0 lock (~55% = 1100ms), reel 0 is locked to target while reel 2 still cycles
    vi.advanceTimersByTime(1150);
    expect(labels[0]!.textContent).toBe("特等奖 定制礼盒");

    view.destroy();
  });
});
