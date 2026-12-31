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
  type PrizeConfig,
} from "@h5-games/contract";
import {
  DEFAULT_DICE_BOBING_SKIN,
  DiceBobingController,
  diceBobingEngineParamsSchema,
  diceBobingManifest,
  diceBobingModule,
  resolveBobingRollForOutcome,
  resolveDiceBobingSkin,
} from "../src/index.js";
import { createDiceBobingView } from "../src/view.js";

const SAMPLE_PRIZES: readonly PrizeConfig[] = [
  {
    prizeId: parsePrizeId("p-zhuangyuan"),
    kind: "lead_capture",
    name: "状元大奖",
    imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
    weight: 5,
    totalStock: 3,
    requiredFields: ["name", "phone"],
  },
  {
    prizeId: parsePrizeId("p-duitang"),
    kind: "lead_capture",
    name: "对堂好礼",
    imageUrl: "/assets/nano-banana/prize-mooncake-box.jpg",
    weight: 15,
    totalStock: 8,
    requiredFields: ["name", "phone"],
  },
  {
    prizeId: parsePrizeId("p-sanhong"),
    kind: "redeem_code",
    name: "三红咖啡券",
    imageUrl: "/assets/nano-banana/prize-coffee.jpg",
    weight: 25,
    totalStock: 30,
    instructions: "到店核销",
    expiresAt: "2028-12-31T23:59:59+08:00",
  },
  {
    prizeId: parsePrizeId("p-yixiu"),
    kind: "redeem_code",
    name: "一秀代金券",
    imageUrl: "/assets/nano-banana/prize-voucher.jpg",
    weight: 35,
    totalStock: 50,
    instructions: "满减核销",
    expiresAt: "2028-12-31T23:59:59+08:00",
  },
  {
    prizeId: parsePrizeId("p-miss"),
    kind: "none",
    name: "再接再厉",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 20,
  },
];

function makeWinOutcome(prizeId: string, prizeName: string): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-dice-bobing"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
      wonAt: "2026-06-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("BOB-2026-6666"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

function makeMissOutcome(): DrawOutcome {
  return {
    kind: "miss",
    prizeId: parsePrizeId("p-miss"),
    prizeName: "再接再厉",
    message: "差一点中红四，再博一次！",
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

afterEach(() => {
  vi.useRealTimers();
});

describe("dice-bobing manifest, params, and server-authoritative BoBing combo mapping", () => {
  it("maps prize tiers to authentic 6-dice BoBing ranks deterministically", () => {
    expect(GameEngineManifestSchema.safeParse(diceBobingManifest).success).toBe(true);
    expect(diceBobingManifest.engineId).toBe("dice-bobing");
    expect(diceBobingManifest.mode).toBe("lottery");
    expect(diceBobingManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "bowlImage",
    ]);

    expect(diceBobingEngineParamsSchema.safeParse({ rollDurationMs: 1350 }).success).toBe(true);
    expect(diceBobingEngineParamsSchema.safeParse({ rollDurationMs: 300 }).success).toBe(false);
    expect(diceBobingEngineParamsSchema.safeParse({ bogus: 1 }).success).toBe(false);

    const skin = resolveDiceBobingSkin({ bowlImage: "/assets/nano-banana/prop-bobing-bowl.png" });
    expect(skin.bowlImage).toBe("/assets/nano-banana/prop-bobing-bowl.png");
    expect(skin.centerButtonText).toBe(DEFAULT_DICE_BOBING_SKIN.centerButtonText);

    const zy = resolveBobingRollForOutcome(SAMPLE_PRIZES, makeWinOutcome("p-zhuangyuan", "状元大奖"));
    expect(zy.rankLabel).toBe("状元");
    expect(zy.dice.filter((d) => d === 4).length).toBeGreaterThanOrEqual(4);

    const dt = resolveBobingRollForOutcome(SAMPLE_PRIZES, makeWinOutcome("p-duitang", "对堂好礼"));
    expect(dt.rankLabel).toBe("对堂");
    expect([...dt.dice].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);

    const sh = resolveBobingRollForOutcome(SAMPLE_PRIZES, makeWinOutcome("p-sanhong", "三红咖啡券"));
    expect(sh.rankLabel).toBe("三红");
    expect(sh.dice.filter((d) => d === 4).length).toBe(3);

    const yx = resolveBobingRollForOutcome(SAMPLE_PRIZES, makeWinOutcome("p-yixiu", "一秀代金券"));
    expect(yx.rankLabel).toBe("一秀");
    expect(yx.dice.filter((d) => d === 4).length).toBe(1);

    const miss = resolveBobingRollForOutcome(SAMPLE_PRIZES, makeMissOutcome());
    expect(miss.rankLabel).toBe("再接再厉");
    expect(miss.dice.filter((d) => d === 4).length).toBe(0);
  });
});

describe("DiceBobingController lifecycle and double-tap guard", () => {
  it("rolls dice, guards rapid taps, overlapping reveals, and pause-deferred completion, allows direct reroll, and cleans up on destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const phases: string[] = [];
    const controller = new DiceBobingController({
      prizes: SAMPLE_PRIZES,
      rollDurationMs: 1200,
      onEmit: (ev) => events.push(ev),
      onStateChange: (s) => phases.push(s.kind),
    });

    controller.setPaused(true);
    expect(controller.rollDice()).toBe(false);
    controller.setPaused(false);

    expect(controller.rollDice()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
    expect(controller.rollDice()).toBe(false);

    const outcome = makeWinOutcome("p-zhuangyuan", "状元大奖");
    const prizeId = parsePrizeId("p-zhuangyuan");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("rolling");
    expect(controller.rollDice()).toBe(false);

    // Overlapping reveal_draw must be ignored while rolling
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("p-miss"),
        outcome: makeMissOutcome(),
      }),
    ).toBe(false);

    // Pause before timer finishes: reveal defers until resume
    controller.setPaused(true);
    vi.advanceTimersByTime(1200);
    expect(controller.getState().kind).toBe("rolling");
    expect(events).toHaveLength(1);

    controller.setPaused(false);
    const revealed = controller.getState();
    expect(revealed.kind).toBe("revealed");
    if (revealed.kind === "revealed") {
      expect(revealed.rankLabel).toBe("状元");
    }
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    expect(controller.rollDice()).toBe(true);
    controller.reset();
    expect(controller.getState().kind).toBe("idle");

    // Destroy clears pending timers and turns subsequent reset into a no-op
    expect(controller.rollDice()).toBe(true);
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    const beforeEvents = events.length;
    const beforePhases = phases.length;
    controller.destroy();
    expect(vi.getTimerCount()).toBe(0);
    controller.reset();
    expect(controller.getState().kind).toBe("rolling");
    expect(phases.length).toBe(beforePhases);
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(beforeEvents);
  });
});

describe("diceBobingModule runtime skin binding and lifecycle", () => {
  it("binds CSS skin vars on mount and applySkin, updates DOM visuals, defers reveal on pause, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-dice-bobing",
      engineId: "dice-bobing",
      title: "中秋博饼",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#C81E1E",
        accentColor: "#FACC15",
        themeBgTop: "#7F1D1D",
        themeBgBottom: "#240707",
        bowlImage: "/assets/nano-banana/prop-bobing-bowl.png",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "中秋博饼",
        description: "说明",
        imageUrl: "/assets/saas/cover-dice-bobing.jpg",
      },
      prizes: [
        {
          prizeId: "p-zhuangyuan",
          kind: "redeem_code",
          name: "状元大奖",
          imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
          weight: 50,
          totalStock: 5,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
        {
          prizeId: "p-miss",
          kind: "none",
          name: "再接再厉",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 50,
        },
      ],
      engineParams: { rollDurationMs: 1000 },
    });

    const runtime = await diceBobingModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const stage = container.children[0]!;
    expect(stage.style["--h5-theme-primary"]).toBe("#C81E1E");
    expect(stage.style["--h5-accent-color"]).toBe("#FACC15");
    expect(stage.style["--h5-theme-bg-top"]).toBe("#7F1D1D");
    expect(stage.style["--h5-theme-bg-bottom"]).toBe("#240707");
    expect(stage.getAttribute("data-skin-primary")).toBe("#C81E1E");
    expect(stage.getAttribute("data-skin-accent")).toBe("#FACC15");

    runtime.applySkin({
      themePrimary: "#9333EA",
      accentColor: "#38BDF8",
      themeBgTop: "#3B0764",
      themeBgBottom: "#090617",
      bowlImage: "/assets/nano-banana/prop-bobing-bowl-v2.png",
    });
    expect(stage.style["--h5-theme-primary"]).toBe("#9333EA");
    expect(stage.style["--h5-accent-color"]).toBe("#38BDF8");
    expect(stage.style["--db-primary"]).toBe("#9333EA");
    expect(stage.style["--db-accent"]).toBe("#38BDF8");
    expect(stage.getAttribute("data-skin-primary")).toBe("#9333EA");
    expect(stage.getAttribute("data-skin-accent")).toBe("#38BDF8");
    const bowlImg = findAll((el) => el.className === "db-bowl-img")[0]!;
    expect(bowlImg.src).toBe("/assets/nano-banana/prop-bobing-bowl-v2.png");

    runtime.start();
    runtime.start();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    const prizeId = parsePrizeId("p-zhuangyuan");
    runtime.dispatch({
      kind: "reveal_draw",
      prizeId,
      outcome: makeWinOutcome("p-zhuangyuan", "状元大奖"),
    });
    runtime.pause();
    vi.advanceTimersByTime(1000);
    expect(events).toHaveLength(1);
    runtime.resume();
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    runtime.start();
    runtime.dispatch({
      kind: "reveal_draw",
      prizeId,
      outcome: makeWinOutcome("p-zhuangyuan", "状元大奖"),
    });
    expect(vi.getTimerCount()).toBe(1);
    runtime.destroy();
    expect(vi.getTimerCount()).toBe(0);
    expect(container.children).toHaveLength(0);
    runtime.reset();
    vi.advanceTimersByTime(2000);
    expect(events).toHaveLength(3);
  });
});

describe("createDiceBobingView broken image resilience", () => {
  it("hides failed bowl and prize images cleanly while keeping CSS ceramic bowl visible", () => {
    const { container, findAll } = createFakeDom();
    const view = createDiceBobingView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveDiceBobingSkin({ bowlImage: "/broken-bowl.png" }),
      initialState: {
        kind: "revealed",
        dice: [4, 4, 4, 4, 1, 1],
        rankLabel: "状元",
        prizeId: parsePrizeId("p-zhuangyuan"),
        outcome: makeWinOutcome("p-zhuangyuan", "状元大奖"),
      },
      onRollDice: () => {},
    });

    const bowlImg = findAll((el) => el.className === "db-bowl-img")[0]!;
    const prizeThumb = findAll((el) => el.className === "db-prize-thumb")[0]!;

    bowlImg.dispatch("error");
    expect(bowlImg.style["display"]).toBe("none");

    prizeThumb.dispatch("error");
    expect(prizeThumb.style["display"]).toBe("none");

    view.applySkin(resolveDiceBobingSkin({ themePrimary: "#4338CA" }));
    expect(prizeThumb.style["display"]).toBe("none");

    view.destroy();
  });
});
