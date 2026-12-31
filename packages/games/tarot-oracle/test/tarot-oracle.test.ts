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
  TarotOracleController,
  tarotOracleManifest,
  tarotOracleModule,
  resolveTarotOracleSkin,
} from "../src/index.js";

const PRIZES: readonly PrizeConfig[] = [
  { kind: "none", prizeId: parsePrizeId("miss-1"), name: "谢谢参与", imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg", weight: 50 },
  { kind: "redeem_code", prizeId: parsePrizeId("win-1"), name: "50元代金券", imageUrl: "/assets/nano-banana/prize-voucher.jpg", weight: 50, totalStock: 10, instructions: "核销", expiresAt: "2028-12-31T23:59:59+08:00" },
];

const WIN: DrawOutcome = {
  kind: "win",
  record: {
    recordId: parsePrizeRecordId("rec-1"),
    activityId: parseActivityId("act-tarot-oracle"),
    participantId: parseParticipantId("guest-1"),
    prizeId: parsePrizeId("win-1"),
    prizeName: "50元代金券",
    prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z",
    status: "issued",
    kind: "redeem_code",
    redeemCode: parseRedeemCode("CF-2026-TEST"),
    instructions: "核销",
    expiresAt: "2028-12-31T23:59:59.000Z",
  },
};

interface FakeEl {
  tagName: string;
  type: string;
  alt: string;
  src: string;
  textContent: string;
  parentElement: FakeEl | null;
  children: FakeEl[];
  attrs: Map<string, string>;
  cssVars: Map<string, string>;
  style: Record<string, string> & { setProperty(k: string, v: string): void };
  onerror: (() => void) | null;
  listeners: Map<string, Set<() => void>>;
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
  appendChild(child: FakeEl): FakeEl;
  removeChild(child: FakeEl): FakeEl;
  click(): void;
}

function createFakeDom() {
  const makeEl = (tag: string): FakeEl => {
    const attrs = new Map<string, string>();
    const cssVars = new Map<string, string>();
    const styleMap: Record<string, string> = {};
    const style = Object.assign(styleMap, {
      setProperty(k: string, v: string) {
        cssVars.set(k, v);
        styleMap[k] = v;
      },
    });
    const el: FakeEl = {
      tagName: tag.toUpperCase(),
      type: "",
      alt: "",
      src: "",
      textContent: "",
      parentElement: null,
      children: [],
      attrs,
      cssVars,
      style,
      onerror: null,
      listeners: new Map(),
      setAttribute(k: string, v: string) {
        attrs.set(k, v);
      },
      getAttribute(k: string) {
        if (k === "src") return el.src || null;
        return attrs.get(k) ?? null;
      },
      addEventListener(type: string, fn: () => void) {
        let set = el.listeners.get(type);
        if (!set) {
          set = new Set();
          el.listeners.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener(type: string, fn: () => void) {
        el.listeners.get(type)?.delete(fn);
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
        for (const fn of el.listeners.get("click") ?? []) fn();
      },
    };
    return el;
  };
  const container = makeEl("div");
  Object.assign(container, { ownerDocument: { createElement: makeEl } });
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

afterEach(() => vi.useRealTimers());

describe("tarot-oracle engine", () => {
  it("declares canonical lottery manifest and resolves skins", () => {
    expect(tarotOracleManifest.engineId).toBe("tarot-oracle");
    expect(tarotOracleManifest.mode).toBe("lottery");
    const resolved = resolveTarotOracleSkin({ themePrimary: "#112233", centerButtonText: "立即开启" });
    expect(resolved.themePrimary).toBe("#112233");
    expect(resolved.centerButtonText).toBe("立即开启");
  });

  it("guards double clicks, respects pause, and converges on reveal_complete", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new TarotOracleController({ prizes: PRIZES, durationMs: 900, onEmit: (e) => events.push(e) });
    ctrl.setPaused(true);
    expect(ctrl.requestDraw()).toBe(false);
    ctrl.setPaused(false);
    expect(ctrl.requestDraw()).toBe(true);
    expect(ctrl.requestDraw()).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    expect(ctrl.getState().kind).toBe("animating");
    vi.advanceTimersByTime(900);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("win-1") });
    ctrl.reset();
    expect(ctrl.getState().kind).toBe("idle");
    ctrl.destroy();
  });

  it("defers reveal completion while paused, rejects overlapping reveal_draw, and cleans up on destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new TarotOracleController({ prizes: PRIZES, durationMs: 800, onEmit: (e) => events.push(e) });

    expect(ctrl.requestDraw(1)).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    // Overlapping reveal_draw during animating is ignored
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("miss-1"), outcome: WIN })).toBe(false);

    ctrl.setPaused(true);
    vi.advanceTimersByTime(1500);
    expect(ctrl.getState().kind).toBe("animating");
    expect(events).toHaveLength(1);

    ctrl.setPaused(false);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("win-1") });

    // Start another draw and destroy mid-animation
    expect(ctrl.requestDraw(0)).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    ctrl.destroy();
    vi.advanceTimersByTime(5000);
    expect(events).toHaveLength(3);
    expect(ctrl.requestDraw(0)).toBe(false);
  });

  it("binds skin CSS vars on mount/applySkin, debounces duplicate card clicks, and detaches on destroy", async () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-tarot-oracle",
      engineId: "tarot-oracle",
      title: "星运塔罗占卜",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#7C3AED",
        accentColor: "#FACC15",
        themeBgTop: "#2E1065",
        themeBgBottom: "#0B061D",
        foilColor: "#FACC15",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "星运塔罗占卜",
        description: "说明",
        imageUrl: "/assets/saas/cover-tarot-oracle.jpg",
      },
      prizes: [...PRIZES],
      engineParams: { flipDurationMs: 800 },
    });

    const runtime = await tarotOracleModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const rootEl = container.children[0]!;
    expect(rootEl.cssVars.get("--h5-theme-primary")).toBe("#7C3AED");
    expect(rootEl.attrs.get("data-skin-primary")).toBe("#7C3AED");
    expect(rootEl.attrs.get("data-skin-accent")).toBe("#FACC15");

    runtime.applySkin({
      themePrimary: "#0EA5E9",
      accentColor: "#38BDF8",
      themeBgTop: "#0C4A6E",
      themeBgBottom: "#082F49",
      foilColor: "#7DD3FC",
    });
    expect(rootEl.cssVars.get("--h5-theme-primary")).toBe("#0EA5E9");
    expect(rootEl.cssVars.get("--h5-accent-color")).toBe("#38BDF8");
    expect(rootEl.cssVars.get("--h5-foil-color")).toBe("#7DD3FC");
    expect(rootEl.attrs.get("data-skin-primary")).toBe("#0EA5E9");

    const buttons = findAll((el) => el.tagName === "BUTTON");
    expect(buttons).toHaveLength(5);
    expect(buttons[0]!.style["borderColor"]).toBe("#7DD3FC");

    // Duplicate click debounce
    buttons[1]!.click();
    buttons[2]!.click();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Pause-deferred reveal through runtime
    runtime.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN });
    runtime.pause();
    vi.advanceTimersByTime(1000);
    expect(events).toHaveLength(1);
    runtime.resume();
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId: parsePrizeId("win-1") },
    ]);

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(buttons[0]!.listeners.get("click")?.size ?? 0).toBe(0);
    runtime.start();
    expect(events).toHaveLength(2);
  });
});
