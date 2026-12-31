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
  LuckyEnvelopeWallController,
  luckyEnvelopeWallManifest,
  luckyEnvelopeWallModule,
  resolveLuckyEnvelopeWallSkin,
} from "../src/index.js";

interface FakeEl {
  tagName: string;
  type: string;
  textContent: string;
  parentElement: FakeEl | null;
  children: FakeEl[];
  attrs: Map<string, string>;
  cssProps: Map<string, string>;
  listeners: Map<string, Set<() => void>>;
  style: {
    cssText: string;
    borderColor: string;
    background: string;
    transform: string;
    boxShadow: string;
    setProperty: (k: string, v: string) => void;
  };
  ownerDocument: { createElement: (tag: string) => FakeEl };
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  addEventListener: (ev: string, fn: () => void) => void;
  removeEventListener: (ev: string, fn: () => void) => void;
  appendChild: (child: FakeEl) => FakeEl;
  removeChild: (child: FakeEl) => FakeEl;
  click: () => void;
}

function createFakeDom(): {
  container: HTMLElement;
  rootContainer: FakeEl;
  findAll: (pred: (el: FakeEl) => boolean) => FakeEl[];
} {
  const doc = {
    createElement(tag: string): FakeEl {
      const attrs = new Map<string, string>();
      const cssProps = new Map<string, string>();
      const listeners = new Map<string, Set<() => void>>();
      const el: FakeEl = {
        tagName: tag.toUpperCase(),
        type: "",
        textContent: "",
        parentElement: null,
        children: [],
        attrs,
        cssProps,
        listeners,
        style: {
          cssText: "",
          borderColor: "",
          background: "",
          transform: "",
          boxShadow: "",
          setProperty(k: string, v: string) {
            cssProps.set(k, v);
          },
        },
        ownerDocument: doc,
        setAttribute(k: string, v: string) {
          attrs.set(k, v);
        },
        getAttribute(k: string) {
          return attrs.get(k) ?? null;
        },
        addEventListener(ev: string, fn: () => void) {
          let set = listeners.get(ev);
          if (!set) {
            set = new Set();
            listeners.set(ev, set);
          }
          set.add(fn);
        },
        removeEventListener(ev: string, fn: () => void) {
          listeners.get(ev)?.delete(fn);
        },
        appendChild(child: FakeEl) {
          child.parentElement = el;
          el.children.push(child);
          return child;
        },
        removeChild(child: FakeEl) {
          child.parentElement = null;
          el.children = el.children.filter((c) => c !== child);
          return child;
        },
        click() {
          for (const fn of listeners.get("click") ?? []) fn();
        },
      };
      return el;
    },
  };
  const rootContainer = doc.createElement("div");
  const findAll = (pred: (el: FakeEl) => boolean): FakeEl[] => {
    const out: FakeEl[] = [];
    const walk = (node: FakeEl) => {
      if (pred(node)) out.push(node);
      for (const ch of node.children) walk(ch);
    };
    walk(rootContainer);
    return out;
  };
  return {
    container: rootContainer as unknown as HTMLElement,
    rootContainer,
    findAll,
  };
}

const PRIZES: readonly PrizeConfig[] = [
  { kind: "none", prizeId: parsePrizeId("miss-1"), name: "谢谢参与", imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg", weight: 50 },
  { kind: "redeem_code", prizeId: parsePrizeId("win-1"), name: "50元代金券", imageUrl: "/assets/nano-banana/prize-voucher.jpg", weight: 50, totalStock: 10, instructions: "核销", expiresAt: "2028-12-31T23:59:59+08:00" },
];
const WIN: DrawOutcome = {
  kind: "win",
  record: {
    recordId: parsePrizeRecordId("rec-1"), activityId: parseActivityId("act-lucky-envelope-wall"), participantId: parseParticipantId("guest-1"),
    prizeId: parsePrizeId("win-1"), prizeName: "50元代金券", prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z", status: "issued", kind: "redeem_code", redeemCode: parseRedeemCode("CF-2026-W800"),
    instructions: "核销", expiresAt: "2028-12-31T23:59:59.000Z",
  },
};
afterEach(() => vi.useRealTimers());

describe("lucky-envelope-wall engine", () => {
  it("declares lottery manifest and resolves skins", () => {
    expect(luckyEnvelopeWallManifest.engineId).toBe("lucky-envelope-wall");
    expect(luckyEnvelopeWallManifest.mode).toBe("lottery");
    expect(resolveLuckyEnvelopeWallSkin({ themePrimary: "#123456" }).themePrimary).toBe("#123456");
  });

  it("guards double click, pause, and emits reveal_complete", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new LuckyEnvelopeWallController({ prizes: PRIZES, durationMs: 800, onEmit: (e) => events.push(e) });
    ctrl.setPaused(true);
    expect(ctrl.requestDraw()).toBe(false);
    ctrl.setPaused(false);
    expect(ctrl.requestDraw(3)).toBe(true);
    expect(ctrl.requestDraw(1)).toBe(false);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    vi.advanceTimersByTime(800);
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("win-1") });
    ctrl.destroy();
  });

  it("defers reveal completion while paused, guards overlapping reveal_draw, and ignores reset after destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const states: string[] = [];
    const ctrl = new LuckyEnvelopeWallController({
      prizes: PRIZES,
      durationMs: 900,
      onEmit: (e) => events.push(e),
      onStateChange: (s) => states.push(s.kind),
    });

    expect(ctrl.requestDraw(5)).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    // Overlapping reveal_draw must be ignored
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("miss-1"), outcome: WIN })).toBe(false);

    ctrl.setPaused(true);
    vi.advanceTimersByTime(1200);
    expect(ctrl.getState().kind).toBe("animating");
    expect(events).toHaveLength(1);

    ctrl.setPaused(false);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId: parsePrizeId("win-1") },
    ]);

    expect(ctrl.requestDraw(2)).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    const stateCount = states.length;
    ctrl.destroy();
    ctrl.reset();
    vi.advanceTimersByTime(2000);
    expect(states.length).toBe(stateCount);
    expect(ctrl.getState().kind).toBe("animating");
    expect(events).toHaveLength(3);
  });

  it("mounts runtime with bindSkinCssVars, updates envelope visuals on applySkin, debounces clicks, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    const { container, rootContainer, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-lucky-envelope-wall",
      engineId: "lucky-envelope-wall",
      title: "锦鲤红包墙",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#DC2626",
        accentColor: "#FACC15",
        themeBgTop: "#991B1B",
        themeBgBottom: "#3B0708",
        sealColor: "#FACC15",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "锦鲤红包墙",
        description: "拆封锦鲤包",
        imageUrl: "/assets/cover.jpg",
      },
      prizes: PRIZES,
      engineParams: { openDurationMs: 800 },
    });

    const runtime = await luckyEnvelopeWallModule.mount({
      container,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const rootEl = rootContainer.children[0]!;
    const gridEl = rootEl.children[0]!;
    const buttons = findAll((el) => el.tagName === "BUTTON");
    expect(buttons).toHaveLength(12);
    expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#DC2626");
    expect(rootEl.attrs.get("data-skin-primary")).toBe("#DC2626");
    expect(gridEl.style.borderColor).toBe("#FACC15");

    runtime.applySkin({
      themePrimary: "#B91C1C",
      accentColor: "#38BDF8",
      themeBgTop: "#450A0A",
      themeBgBottom: "#1E1B4B",
      sealColor: "#F97316",
    });
    expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#B91C1C");
    expect(rootEl.cssProps.get("--h5-accent-color")).toBe("#38BDF8");
    expect(rootEl.attrs.get("data-skin-primary")).toBe("#B91C1C");
    expect(rootEl.attrs.get("data-skin-accent")).toBe("#38BDF8");
    expect(gridEl.style.borderColor).toBe("#38BDF8");
    expect(buttons[0]!.children[0]!.style.background).toBe("#F97316");

    // Duplicate click debounce
    buttons[3]!.click();
    buttons[4]!.click();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    runtime.destroy();
    expect(rootContainer.children).toHaveLength(0);
    expect(buttons[3]!.listeners.get("click")?.size ?? 0).toBe(0);
    runtime.reset();
    runtime.start();
    expect(events).toHaveLength(1);
  });
});
