import { describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  luckyCardPackEngineParamsSchema,
  luckyCardPackManifest,
  resolveLuckyCardPackSkin,
} from "../src/manifest.js";
import {
  LuckyCardPackController,
  resolveCardRarity,
} from "../src/controller.js";
import { luckyCardPackModule } from "../src/index.js";

interface FakeEl {
  id: string;
  tagName: string;
  type: string;
  alt: string;
  src: string;
  draggable: boolean;
  tabIndex: number;
  className: string;
  textContent: string;
  parentElement: FakeEl | null;
  children: FakeEl[];
  attrs: Map<string, string>;
  cssProps: Map<string, string>;
  classes: Set<string>;
  listeners: Map<string, Set<(...args: unknown[]) => void>>;
  classList: {
    add: (...names: string[]) => void;
    remove: (...names: string[]) => void;
    toggle: (name: string, force?: boolean) => boolean;
    contains: (name: string) => boolean;
  };
  style: {
    setProperty: (k: string, v: string) => void;
  };
  ownerDocument: FakeDoc;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  removeAttribute: (k: string) => void;
  addEventListener: (ev: string, fn: (...args: unknown[]) => void) => void;
  removeEventListener: (ev: string, fn: (...args: unknown[]) => void) => void;
  appendChild: (child: FakeEl) => FakeEl;
  removeChild: (child: FakeEl) => FakeEl;
  click: () => void;
}

interface FakeDoc {
  head: FakeEl;
  getElementById: (id: string) => FakeEl | null;
  createElement: (tag: string) => FakeEl;
}

function createFakeDom(): {
  container: HTMLElement;
  rootContainer: FakeEl;
  findAll: (pred: (el: FakeEl) => boolean) => FakeEl[];
} {
  const byId = new Map<string, FakeEl>();
  const doc: FakeDoc = {
    head: null as unknown as FakeEl,
    getElementById: (id: string) => byId.get(id) ?? null,
    createElement(tag: string): FakeEl {
      const classes = new Set<string>();
      const attrs = new Map<string, string>();
      const cssProps = new Map<string, string>();
      const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
      const el: FakeEl = {
        id: "",
        tagName: tag.toUpperCase(),
        type: "",
        alt: "",
        src: "",
        draggable: false,
        tabIndex: 0,
        className: "",
        textContent: "",
        parentElement: null,
        children: [],
        attrs,
        cssProps,
        classes,
        listeners,
        classList: {
          add(...names: string[]) {
            for (const n of names) classes.add(n);
          },
          remove(...names: string[]) {
            for (const n of names) classes.delete(n);
          },
          toggle(name: string, force?: boolean) {
            const shouldAdd = force ?? !classes.has(name);
            if (shouldAdd) classes.add(name);
            else classes.delete(name);
            return shouldAdd;
          },
          contains(name: string) {
            return classes.has(name);
          },
        },
        style: {
          setProperty(k: string, v: string) {
            cssProps.set(k, v);
          },
        },
        ownerDocument: doc,
        setAttribute(k: string, v: string) {
          attrs.set(k, v);
        },
        getAttribute(k: string) {
          if (k === "src") return el.src || null;
          return attrs.get(k) ?? null;
        },
        removeAttribute(k: string) {
          if (k === "src") el.src = "";
          attrs.delete(k);
        },
        addEventListener(ev: string, fn: (...args: unknown[]) => void) {
          let set = listeners.get(ev);
          if (!set) {
            set = new Set();
            listeners.set(ev, set);
          }
          set.add(fn);
        },
        removeEventListener(ev: string, fn: (...args: unknown[]) => void) {
          listeners.get(ev)?.delete(fn);
        },
        appendChild(child: FakeEl) {
          child.parentElement = el;
          if (child.id) byId.set(child.id, child);
          el.children.push(child);
          return child;
        },
        removeChild(child: FakeEl) {
          child.parentElement = null;
          el.children = el.children.filter((c) => c !== child);
          return child;
        },
        click() {
          for (const fn of listeners.get("click") ?? []) {
            fn({ stopPropagation() {} });
          }
        },
      };
      return el;
    },
  };
  doc.head = doc.createElement("head");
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

const PRIZES = [
  PrizeConfigSchema.parse({
    prizeId: "lcp-1",
    kind: "lead_capture",
    name: "一等奖 限定潮玩手办",
    imageUrl: "/assets/nano-banana/prize-figure.jpg",
    weight: 10,
    totalStock: 5,
    requiredFields: ["name", "phone"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "lcp-2",
    kind: "redeem_code",
    name: "二等奖 VIP月卡",
    imageUrl: "/assets/nano-banana/prize-vip.jpg",
    weight: 30,
    totalStock: 40,
    instructions: "兑换码激活",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "lcp-miss",
    kind: "none",
    name: "星耀能量纪念卡",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

describe("@h5-games/game-lucky-card-pack", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(luckyCardPackEngineParamsSchema.safeParse({ ripDurationMs: 1200 }).success).toBe(true);
    expect(luckyCardPackEngineParamsSchema.safeParse({ ripDurationMs: 500 }).success).toBe(false);
    expect(luckyCardPackEngineParamsSchema.safeParse({ ripDurationMs: 1200, extra: true }).success).toBe(false);

    const keys = luckyCardPackManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "packImage",
        "foilAccent",
      ]),
    );
    expect(resolveLuckyCardPackSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveLuckyCardPackSkin({}).foilAccent).toBe("#38BDF8");
    expect(resolveLuckyCardPackSkin({}).centerButtonText).toBe("撕开星耀卡包");
  });

  it("handles idle->requesting->ripping->revealed, rarity mapping, pause guard, and re-rip", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new LuckyCardPackController({
        prizes: PRIZES,
        ripDurationMs: 1200,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestRip()).toBe(false);
      controller.setPaused(false);

      expect(controller.requestRip()).toBe(true);
      expect(controller.requestRip()).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const ssrWin = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-lcp-1",
          activityId: "act-lucky-card-pack",
          participantId: "p-1",
          prizeId: "lcp-1",
          prizeName: "一等奖 限定潮玩手办",
          kind: "lead_capture",
          prizeImageUrl: "/assets/nano-banana/prize-figure.jpg",
          status: "pending_lead",
          requiredFields: ["name", "phone"],
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });
      expect(resolveCardRarity(PRIZES, ssrWin)).toBe("SSR");

      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("lcp-1"),
        outcome: ssrWin,
      });
      const ripping = controller.getState();
      expect(ripping.kind).toBe("ripping");
      if (ripping.kind === "ripping") {
        expect(ripping.rarity).toBe("SSR");
        expect(ripping.prizeLabel).toBe("一等奖 限定潮玩手办");
      }
      expect(controller.requestRip()).toBe(false);

      vi.advanceTimersByTime(1200);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("lcp-1"),
      });

      // Re-rip directly from revealed
      expect(controller.requestRip()).toBe(true);
      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "lcp-miss",
        prizeName: "星耀能量纪念卡",
        message: "再来一包",
      });
      expect(resolveCardRarity(PRIZES, missOutcome)).toBe("N");
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("lcp-miss"),
        outcome: missOutcome,
      });
      controller.reset();
      expect(controller.getState().kind).toBe("idle");
      vi.advanceTimersByTime(2000);
      expect(emitted).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("defers reveal completion while paused, guards overlapping reveal_draw, and makes reset a no-op after destroy", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const phases: string[] = [];
      const controller = new LuckyCardPackController({
        prizes: PRIZES,
        ripDurationMs: 1000,
        onEmit: (ev) => emitted.push(ev),
        onStateChange: (s) => phases.push(s.kind),
      });

      expect(controller.requestRip()).toBe(true);
      const ssrWin = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-lcp-pause",
          activityId: "act-lucky-card-pack",
          participantId: "p-1",
          prizeId: "lcp-1",
          prizeName: "一等奖 限定潮玩手办",
          kind: "lead_capture",
          prizeImageUrl: "/assets/nano-banana/prize-figure.jpg",
          status: "pending_lead",
          requiredFields: ["name", "phone"],
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lcp-1"),
          outcome: ssrWin,
        }),
      ).toBe(true);

      // Overlapping reveal_draw ignored while ripping
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lcp-2"),
          outcome: ssrWin,
        }),
      ).toBe(false);

      // Pause defers reveal completion until resumed
      controller.setPaused(true);
      vi.advanceTimersByTime(1500);
      expect(controller.getState().kind).toBe("ripping");
      expect(emitted).toHaveLength(1);

      controller.setPaused(false);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted).toEqual([
        { kind: "draw_request", source: "wheel_spin" },
        { kind: "reveal_complete", prizeId: parsePrizeId("lcp-1") },
      ]);

      // Destroy cancels timers and makes reset() a no-op
      expect(controller.requestRip()).toBe(true);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lcp-1"),
          outcome: ssrWin,
        }),
      ).toBe(true);
      const phaseCount = phases.length;
      controller.destroy();
      controller.reset();
      vi.advanceTimersByTime(2000);
      expect(phases.length).toBe(phaseCount);
      expect(controller.getState().kind).toBe("ripping");
      expect(emitted).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("mounts runtime with bindSkinCssVars, updates visuals on applySkin, debounces clicks, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    try {
      const { container, rootContainer, findAll } = createFakeDom();
      const events: GameEvent[] = [];
      const snapshot = ActivitySnapshotSchema.parse({
        activityId: "act-lucky-card-pack",
        engineId: "lucky-card-pack",
        title: "拆星耀卡包",
        status: "active",
        startsAt: "2026-01-01T00:00:00+08:00",
        endsAt: "2028-12-31T23:59:59+08:00",
        skin: {
          themePrimary: "#0284C7",
          accentColor: "#FACC15",
          themeBgTop: "#0C4A6E",
          themeBgBottom: "#081B33",
          foilAccent: "#38BDF8",
          packImage: "/assets/pack-v1.png",
        },
        rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
        share: {
          title: "拆星耀卡包",
          description: "撕开卡包",
          imageUrl: "/assets/cover.jpg",
        },
        prizes: PRIZES,
        engineParams: { ripDurationMs: 1000 },
      });

      const runtime = await luckyCardPackModule.mount({
        container,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (e) => events.push(e),
      });

      const rootEl = findAll((el) => el.className === "h5g-lcp-root")[0]!;
      const packImg = findAll((el) => el.className === "h5g-lcp-pack-img")[0]!;
      const packWrap = findAll((el) => el.className === "h5g-lcp-pack-wrap")[0]!;
      const tearStrip = findAll((el) => el.className === "h5g-lcp-tear-strip")[0]!;

      expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#0284C7");
      expect(rootEl.cssProps.get("--lcp-foil")).toBe("#38BDF8");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#0284C7");
      expect(packImg.src).toBe("/assets/pack-v1.png");

      runtime.applySkin({
        themePrimary: "#7C3AED",
        accentColor: "#F472B6",
        foilAccent: "#A855F7",
        packImage: "/assets/pack-v2.png",
      });
      expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#7C3AED");
      expect(rootEl.cssProps.get("--h5-accent-color")).toBe("#F472B6");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#7C3AED");
      expect(rootEl.attrs.get("data-skin-accent")).toBe("#F472B6");
      expect(rootEl.cssProps.get("--lcp-primary")).toBe("#7C3AED");
      expect(rootEl.cssProps.get("--lcp-foil")).toBe("#A855F7");
      expect(packImg.src).toBe("/assets/pack-v2.png");

      // Duplicate clicks debounced
      packWrap.click();
      tearStrip.click();
      expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      runtime.destroy();
      expect(rootContainer.children).toHaveLength(0);
      expect(packWrap.listeners.get("click")?.size ?? 0).toBe(0);
      expect(tearStrip.listeners.get("click")?.size ?? 0).toBe(0);
      runtime.reset();
      runtime.start();
      expect(events).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
