import { describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  resolveWishTreeSkin,
  wishTreeEngineParamsSchema,
  wishTreeManifest,
} from "../src/manifest.js";
import {
  WISH_RIBBON_COUNT,
  WishTreeController,
  resolveWishPrizeDisplay,
} from "../src/controller.js";
import { wishTreeModule } from "../src/index.js";

interface FakeEl {
  id: string;
  tagName: string;
  className: string;
  type: string;
  alt: string;
  src: string;
  draggable: boolean;
  textContent: string;
  parentElement: FakeEl | null;
  children: FakeEl[];
  attrs: Map<string, string>;
  cssVars: Map<string, string>;
  classes: Set<string>;
  classList: {
    add(...names: string[]): void;
    remove(...names: string[]): void;
    toggle(name: string, force?: boolean): boolean;
    contains(name: string): boolean;
  };
  style: Record<string, string> & { setProperty(k: string, v: string): void };
  listeners: Map<string, Set<() => void>>;
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  removeAttribute(k: string): void;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
  appendChild(child: FakeEl): FakeEl;
  removeChild(child: FakeEl): FakeEl;
  click(): void;
}

function createFakeDom() {
  const byId = new Map<string, FakeEl>();
  const makeEl = (tag: string): FakeEl => {
    const attrs = new Map<string, string>();
    const cssVars = new Map<string, string>();
    const classes = new Set<string>();
    const styleMap: Record<string, string> = {};
    const style = Object.assign(styleMap, {
      setProperty(k: string, v: string) {
        cssVars.set(k, v);
        styleMap[k] = v;
      },
    });
    const el: FakeEl = {
      id: "",
      tagName: tag.toUpperCase(),
      className: "",
      type: "",
      alt: "",
      src: "",
      draggable: false,
      textContent: "",
      parentElement: null,
      children: [],
      attrs,
      cssVars,
      classes,
      classList: {
        add(...names: string[]) {
          for (const n of names) classes.add(n);
        },
        remove(...names: string[]) {
          for (const n of names) classes.delete(n);
        },
        toggle(name: string, force?: boolean) {
          const next = force ?? !classes.has(name);
          if (next) classes.add(name);
          else classes.delete(name);
          return next;
        },
        contains(name: string) {
          return classes.has(name);
        },
      },
      style,
      listeners: new Map(),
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
        if (child.id) byId.set(child.id, child);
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
  const head = makeEl("head");
  const container = makeEl("div");
  Object.assign(container, {
    ownerDocument: {
      head,
      createElement: makeEl,
      getElementById: (id: string) => byId.get(id) ?? null,
    },
  });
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

const PRIZES = [
  PrizeConfigSchema.parse({
    prizeId: "wt-1",
    kind: "lead_capture",
    name: "一等奖 樱花香薰礼盒",
    imageUrl: "/assets/nano-banana/prize-aroma.jpg",
    weight: 10,
    totalStock: 8,
    requiredFields: ["name", "phone"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "wt-miss",
    kind: "none",
    name: "平安福气签",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 90,
  }),
];

describe("@h5-games/game-wish-tree", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 1200 }).success).toBe(true);
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 500 }).success).toBe(false);
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 3000 }).success).toBe(false);
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 1200, extra: 1 }).success).toBe(false);

    expect(WISH_RIBBON_COUNT).toBe(8);
    const keys = wishTreeManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "ribbonImage",
        "petalColor",
      ]),
    );
    expect(resolveWishTreeSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveWishTreeSkin({}).centerButtonText).toBe("摇落祈福签");
    expect(resolveWishTreeSkin({}).petalColor).toBe("#F9A8D4");
  });

  it("enforces idle->requesting->unfurling->revealed, double-click guard, and exact prize reveal", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new WishTreeController({
        prizes: PRIZES,
        unfurlDurationMs: 1200,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestWish(2)).toBe(false);
      controller.setPaused(false);

      expect(controller.requestWish(5)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestWish(1)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-wt-1",
          activityId: "act-wish-tree",
          participantId: "p-1",
          prizeId: "wt-1",
          prizeName: "一等奖 樱花香薰礼盒",
          kind: "lead_capture",
          prizeImageUrl: "/assets/nano-banana/prize-aroma.jpg",
          status: "pending_lead",
          requiredFields: ["name", "phone"],
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("wt-1"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      const unfurling = controller.getState();
      expect(unfurling.kind).toBe("unfurling");
      if (unfurling.kind === "unfurling") {
        expect(unfurling.prizeLabel).toBe("一等奖 樱花香薰礼盒");
      }
      expect(controller.requestWish(0)).toBe(false);

      vi.advanceTimersByTime(1200);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("wt-1"),
      });

      // Direct re-draw from revealed
      expect(controller.requestWish(7)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");

      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "wt-miss",
        prizeName: "平安福气签",
        message: "福气积攒中",
      });
      expect(resolveWishPrizeDisplay(PRIZES, missOutcome).label).toBe("平安福气签");

      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("wt-miss"),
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

  it("defers reveal completion while paused, binds skin CSS vars via applySkin, debounces clicks, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    try {
      const { container, findAll } = createFakeDom();
      const emitted: GameEvent[] = [];
      const snapshot = ActivitySnapshotSchema.parse({
        activityId: "act-wish-tree",
        engineId: "wish-tree",
        title: "祈福许愿树",
        status: "active",
        startsAt: "2026-01-01T00:00:00+08:00",
        endsAt: "2028-12-31T23:59:59+08:00",
        skin: {
          themePrimary: "#DB2777",
          accentColor: "#FACC15",
          themeBgTop: "#831843",
          themeBgBottom: "#2E091A",
          petalColor: "#F9A8D4",
        },
        rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
        share: {
          title: "祈福许愿树",
          description: "说明",
          imageUrl: "/assets/saas/cover-wish-tree.jpg",
        },
        prizes: PRIZES,
        engineParams: { unfurlDurationMs: 1000 },
      });

      const runtime = await wishTreeModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => emitted.push(ev),
      });

      const rootEl = container.children[0]!;
      expect(rootEl.cssVars.get("--h5-theme-primary")).toBe("#DB2777");
      expect(rootEl.cssVars.get("--h5-petal-color")).toBe("#F9A8D4");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#DB2777");
      expect(rootEl.attrs.get("data-skin-accent")).toBe("#FACC15");

      runtime.applySkin({
        themePrimary: "#E11D48",
        accentColor: "#FDE047",
        themeBgTop: "#881337",
        themeBgBottom: "#4C0519",
        petalColor: "#FDA4AF",
      });
      expect(rootEl.cssVars.get("--h5-theme-primary")).toBe("#E11D48");
      expect(rootEl.cssVars.get("--h5-accent-color")).toBe("#FDE047");
      expect(rootEl.cssVars.get("--h5-petal-color")).toBe("#FDA4AF");
      expect(rootEl.cssVars.get("--wt-petal")).toBe("#FDA4AF");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#E11D48");

      const ribbons = findAll((el) => el.className === "h5g-wt-ribbon");
      expect(ribbons).toHaveLength(WISH_RIBBON_COUNT);
      // Duplicate click debounce
      ribbons[1]!.click();
      ribbons[4]!.click();
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-wt-pause",
          activityId: "act-wish-tree",
          participantId: "p-1",
          prizeId: "wt-1",
          prizeName: "一等奖 樱花香薰礼盒",
          kind: "lead_capture",
          prizeImageUrl: "/assets/nano-banana/prize-aroma.jpg",
          status: "pending_lead",
          requiredFields: ["name", "phone"],
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("wt-1"),
        outcome: winOutcome,
      });
      // Overlapping reveal_draw must be ignored
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("wt-miss"),
        outcome: winOutcome,
      });

      runtime.pause();
      vi.advanceTimersByTime(1500);
      expect(emitted).toHaveLength(1);

      runtime.resume();
      expect(emitted).toEqual([
        { kind: "draw_request", source: "wheel_spin" },
        { kind: "reveal_complete", prizeId: parsePrizeId("wt-1") },
      ]);

      // Destroy mid-animation cancels pending reveal and detaches DOM/listeners
      runtime.start();
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("wt-1"),
        outcome: winOutcome,
      });
      runtime.destroy();
      expect(container.children).toHaveLength(0);
      expect(ribbons[0]!.listeners.get("click")?.size ?? 0).toBe(0);
      vi.advanceTimersByTime(4000);
      expect(emitted).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
