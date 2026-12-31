import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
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
  CapsuleVendingController,
  DEFAULT_CAPSULE_VENDING_SKIN,
  VENDING_CHANNELS,
  capsuleVendingManifest,
  capsuleVendingModule,
  engineParamsSchema,
  resolveCapsuleVendingSkin,
} from "../src/index.js";

interface FakeEl {
  tagName: string;
  className: string;
  dataset: Record<string, string>;
  style: Record<string, string> & { setProperty: (k: string, v: string) => void };
  children: FakeEl[];
  parentElement: FakeEl | null;
  textContent: string;
  type: string;
  alt: string;
  draggable: boolean;
  _src: string;
  src: string;
  onerror: (() => void) | null;
  attrs: Map<string, string>;
  listeners: Map<string, Set<() => void>>;
  ownerDocument: { createElement: (tag: string) => FakeEl };
  appendChild: (node: FakeEl) => FakeEl;
  removeChild: (node: FakeEl) => FakeEl;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  addEventListener: (ev: string, fn: () => void) => void;
  removeEventListener: (ev: string, fn: () => void) => void;
  dispatch: (ev: string) => void;
}

function createFakeDom(): {
  container: FakeEl;
  findAll: (pred: (el: FakeEl) => boolean) => FakeEl[];
} {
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
        alt: "",
        draggable: false,
        _src: "",
        get src() {
          return this._src;
        },
        set src(val: string) {
          this._src = val;
        },
        onerror: null,
        attrs,
        listeners: new Map(),
        ownerDocument: doc,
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

const PRIZES: readonly PrizeConfig[] = [
  {
    kind: "none",
    prizeId: parsePrizeId("cv-miss-1"),
    name: "补货彩蛋 · 再抽一盒",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 50,
  },
  {
    kind: "redeem_code",
    prizeId: parsePrizeId("cv-win-1"),
    name: "50元代金券",
    imageUrl: "/assets/nano-banana/prize-voucher.jpg",
    weight: 50,
    totalStock: 10,
    instructions: "结算页输入券码立减",
    expiresAt: "2028-12-31T23:59:59+08:00",
  },
];

const WIN: DrawOutcome = {
  kind: "win",
  record: {
    recordId: parsePrizeRecordId("rec-cv-1"),
    activityId: parseActivityId("act-capsule-vending"),
    participantId: parseParticipantId("guest-cv-1"),
    prizeId: parsePrizeId("cv-win-1"),
    prizeName: "50元代金券",
    prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z",
    status: "issued",
    kind: "redeem_code",
    redeemCode: parseRedeemCode("CF-2026-CV01"),
    instructions: "结算页输入券码立减",
    expiresAt: "2028-12-31T23:59:59.000Z",
  },
};

afterEach(() => vi.useRealTimers());

describe("capsule-vending engine", () => {
  it("declares canonical lottery manifest, strict params schema, and resolves skins", () => {
    expect(capsuleVendingManifest.engineId).toBe("capsule-vending");
    expect(capsuleVendingManifest.mode).toBe("lottery");
    expect(VENDING_CHANNELS).toEqual(["A1", "A2", "A3", "B1", "B2", "B3"]);
    expect(engineParamsSchema.safeParse({ drawDurationMs: 1400 }).success).toBe(true);
    expect(engineParamsSchema.safeParse({ drawDurationMs: 4000 }).success).toBe(false);
    expect(engineParamsSchema.safeParse({ unknown: true }).success).toBe(false);

    const resolved = resolveCapsuleVendingSkin({
      themePrimary: "#DB2777",
      accentColor: "#06B6D4",
      centerButtonText: "拆限定盲盒",
    });
    expect(resolved.themePrimary).toBe("#DB2777");
    expect(resolved.accentColor).toBe("#06B6D4");
    expect(resolved.centerButtonText).toBe("拆限定盲盒");
    expect(resolved.machineImage).toBe(DEFAULT_CAPSULE_VENDING_SKIN.machineImage);
  });

  it("supports channel selection, duplicate-click debounce, overlapping reveal guard, pause-deferred reveal, and destroy cleanup", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const stateChanges: string[] = [];
    const ctrl = new CapsuleVendingController({
      prizes: PRIZES,
      durationMs: 1000,
      onEmit: (e) => events.push(e),
      onStateChange: (s) => stateChanges.push(s.kind),
    });

    expect(ctrl.selectChannel(4)).toBe(true);
    expect(ctrl.getState().selectedIndex).toBe(4);

    ctrl.setPaused(true);
    expect(ctrl.requestDraw(2)).toBe(false);
    ctrl.setPaused(false);

    expect(ctrl.requestDraw(3)).toBe(true);
    expect(ctrl.getState()).toEqual({ kind: "requesting", selectedIndex: 3 });
    expect(ctrl.requestDraw(1)).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    const prizeId = parsePrizeId("cv-win-1");
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId, outcome: WIN })).toBe(true);
    expect(ctrl.getState().kind).toBe("animating");
    expect(ctrl.requestDraw(0)).toBe(false);

    // Overlapping reveal_draw during active animation must be ignored
    expect(
      ctrl.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("cv-miss-1"),
        outcome: {
          kind: "miss",
          prizeId: parsePrizeId("cv-miss-1"),
          prizeName: "补货彩蛋",
          message: "下次好运",
        },
      }),
    ).toBe(false);

    // Pause before timer finishes: reveal must defer until resume
    ctrl.setPaused(true);
    vi.advanceTimersByTime(1000);
    expect(ctrl.getState().kind).toBe("animating");
    expect(events).toHaveLength(1);

    ctrl.setPaused(false);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId });

    ctrl.reset();
    expect(ctrl.getState()).toEqual({ kind: "idle", selectedIndex: 0 });

    // Destroy clears pending timers and turns subsequent reset into a no-op
    expect(ctrl.requestDraw(2)).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId, outcome: WIN })).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    const beforeCount = events.length;
    const beforeChanges = stateChanges.length;
    ctrl.destroy();
    expect(vi.getTimerCount()).toBe(0);
    ctrl.reset();
    expect(ctrl.getState().kind).toBe("animating");
    expect(stateChanges.length).toBe(beforeChanges);
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(beforeCount);
  });

  it("mounts runtime with CSS skin vars, updates DOM visuals on applySkin, defers reveal on pause, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-capsule-vending",
      engineId: "capsule-vending",
      title: "潮流盲盒贩卖机",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#EC4899",
        accentColor: "#22D3EE",
        themeBgTop: "#31105E",
        themeBgBottom: "#0B0822",
        centerButtonText: "立即出货拆盒",
        machineImage: "/assets/nano-banana/prop-vending-machine.png",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "盲盒贩卖机",
        description: "说明",
        imageUrl: "/assets/saas/cover-capsule-vending.jpg",
      },
      prizes: [
        {
          prizeId: "cv-miss-1",
          kind: "none",
          name: "再抽一盒",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 50,
        },
        {
          prizeId: "cv-win-1",
          kind: "redeem_code",
          name: "50元代金券",
          imageUrl: "/assets/nano-banana/prize-voucher.jpg",
          weight: 50,
          totalStock: 10,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
      engineParams: { drawDurationMs: 900 },
    });

    const runtime = await capsuleVendingModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const rootEl = container.children[0]!;
    expect(rootEl.style["--h5-theme-primary"]).toBe("#EC4899");
    expect(rootEl.style["--h5-accent-color"]).toBe("#22D3EE");
    expect(rootEl.style["--h5-theme-bg-top"]).toBe("#31105E");
    expect(rootEl.style["--h5-theme-bg-bottom"]).toBe("#0B0822");
    expect(rootEl.getAttribute("data-skin-primary")).toBe("#EC4899");
    expect(rootEl.getAttribute("data-skin-accent")).toBe("#22D3EE");

    runtime.applySkin({
      themePrimary: "#7C3AED",
      accentColor: "#FACC15",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#09081A",
      machineImage: "/assets/nano-banana/custom-vending.png",
    });
    expect(rootEl.style["--h5-theme-primary"]).toBe("#7C3AED");
    expect(rootEl.style["--h5-accent-color"]).toBe("#FACC15");
    expect(rootEl.getAttribute("data-skin-primary")).toBe("#7C3AED");
    expect(rootEl.getAttribute("data-skin-accent")).toBe("#FACC15");
    const machineImg = findAll((el) => el.tagName === "IMG")[0]!;
    expect(machineImg.src).toBe("/assets/nano-banana/custom-vending.png");

    runtime.start();
    runtime.start();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    const prizeId = parsePrizeId("cv-win-1");
    runtime.dispatch({ kind: "reveal_draw", prizeId, outcome: WIN });
    runtime.pause();
    vi.advanceTimersByTime(900);
    expect(events).toHaveLength(1);
    runtime.resume();
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    runtime.start();
    runtime.dispatch({ kind: "reveal_draw", prizeId, outcome: WIN });
    expect(vi.getTimerCount()).toBe(1);
    runtime.destroy();
    expect(vi.getTimerCount()).toBe(0);
    expect(container.children).toHaveLength(0);
    runtime.reset();
    vi.advanceTimersByTime(2000);
    expect(events).toHaveLength(3);
  });
});
