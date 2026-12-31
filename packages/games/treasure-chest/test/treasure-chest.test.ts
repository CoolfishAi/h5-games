import { describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  resolveTreasureChestSkin,
  treasureChestEngineParamsSchema,
  treasureChestManifest,
} from "../src/manifest.js";
import {
  CHEST_COUNT,
  resolveTreasureChestTargetIndex,
  TreasureChestController,
} from "../src/controller.js";
import { treasureChestModule } from "../src/index.js";

interface FakeEl {
  id: string;
  tagName: string;
  className: string;
  type: string;
  alt: string;
  src: string;
  draggable: boolean;
  textContent: string;
  offsetWidth: number;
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
      offsetWidth: 100,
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
    prizeId: "tc-1",
    kind: "lead_capture",
    name: "一等奖 无线降噪耳机",
    imageUrl: "/assets/nano-banana/prize-earbuds.jpg",
    weight: 10,
    totalStock: 6,
    requiredFields: ["name", "phone", "address"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "tc-2",
    kind: "redeem_code",
    name: "二等奖 电影通兑票",
    imageUrl: "/assets/nano-banana/prize-cinema.jpg",
    weight: 30,
    totalStock: 40,
    instructions: "线上兑换",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "tc-miss",
    kind: "none",
    name: "深海幸运 · 再试一次",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

describe("@h5-games/game-treasure-chest", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(
      treasureChestEngineParamsSchema.safeParse({ openDurationMs: 1250 })
        .success,
    ).toBe(true);
    expect(
      treasureChestEngineParamsSchema.safeParse({ openDurationMs: 500 })
        .success,
    ).toBe(false);
    expect(
      treasureChestEngineParamsSchema.safeParse({ openDurationMs: 3000 })
        .success,
    ).toBe(false);
    expect(
      treasureChestEngineParamsSchema.safeParse({
        openDurationMs: 1250,
        extra: 1,
      }).success,
    ).toBe(false);

    const keys = treasureChestManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "chestClosedImage",
        "chestOpenImage",
        "keyImage",
      ]),
    );
    expect(resolveTreasureChestSkin({ bgImage: "" }).bgImage).toBe("");
    expect(CHEST_COUNT).toBe(3);
  });

  it("guards double clicks and pause, opens target chest, and supports reset and direct re-open", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new TreasureChestController({
        prizes: PRIZES,
        openDurationMs: 1250,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestOpen(0)).toBe(false);
      controller.setPaused(false);

      expect(controller.requestOpen(0)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestOpen(2)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-tc-1",
          activityId: "act-treasure-chest",
          participantId: "p-1",
          prizeId: "tc-2",
          prizeName: "二等奖 电影通兑票",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-cinema.jpg",
          status: "issued",
          redeemCode: "TC2026",
          instructions: "线上兑换",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(resolveTreasureChestTargetIndex(PRIZES, 0, winOutcome)).toBe(1);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("tc-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      expect(controller.getState().kind).toBe("animating");
      expect(controller.requestOpen(1)).toBe(false);

      vi.advanceTimersByTime(1250);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("tc-2"),
      });

      // Re-open directly from revealed
      expect(controller.requestOpen(2)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");

      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "tc-miss",
        prizeName: "深海幸运 · 再试一次",
        message: "下次必中",
      });
      expect(resolveTreasureChestTargetIndex(PRIZES, 2, missOutcome)).toBe(2);
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("tc-miss"),
        outcome: missOutcome,
      });
      controller.reset();
      expect(controller.getState().kind).toBe("idle");
      vi.advanceTimersByTime(2500);
      expect(emitted).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("defers reveal completion while paused, binds skin CSS vars via applySkin, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    try {
      const { container, findAll } = createFakeDom();
      const emitted: GameEvent[] = [];
      const snapshot = ActivitySnapshotSchema.parse({
        activityId: "act-treasure-chest",
        engineId: "treasure-chest",
        title: "深海开宝箱",
        status: "active",
        startsAt: "2026-01-01T00:00:00+08:00",
        endsAt: "2028-12-31T23:59:59+08:00",
        skin: {
          themePrimary: "#0EA5E9",
          accentColor: "#FACC15",
          themeBgTop: "#0C4A6E",
          themeBgBottom: "#082F49",
        },
        rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
        share: {
          title: "深海开宝箱",
          description: "说明",
          imageUrl: "/assets/saas/cover-treasure-chest.jpg",
        },
        prizes: PRIZES,
        engineParams: { openDurationMs: 1000 },
      });

      const runtime = await treasureChestModule.mount({
        container: container as unknown as HTMLElement,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (ev) => emitted.push(ev),
      });

      const rootEl = container.children[0]!;
      expect(rootEl.cssVars.get("--h5-theme-primary")).toBe("#0EA5E9");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#0EA5E9");
      expect(rootEl.attrs.get("data-skin-accent")).toBe("#FACC15");

      runtime.applySkin({
        themePrimary: "#14B8A6",
        accentColor: "#FDE047",
        themeBgTop: "#134E4A",
        themeBgBottom: "#042F2E",
      });
      expect(rootEl.cssVars.get("--h5-theme-primary")).toBe("#14B8A6");
      expect(rootEl.cssVars.get("--h5-accent-color")).toBe("#FDE047");
      expect(rootEl.cssVars.get("--tc-primary")).toBe("#14B8A6");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#14B8A6");

      // Duplicate click debounce across chest buttons
      const chestBtns = findAll((el) => el.className === "h5g-tc-chest");
      expect(chestBtns).toHaveLength(CHEST_COUNT);
      chestBtns[0]!.click();
      chestBtns[2]!.click();
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-tc-pause",
          activityId: "act-treasure-chest",
          participantId: "p-1",
          prizeId: "tc-2",
          prizeName: "二等奖 电影通兑票",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-cinema.jpg",
          status: "issued",
          redeemCode: "TC2026",
          instructions: "线上兑换",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("tc-2"),
        outcome: winOutcome,
      });

      // Pause before timer finishes -> reveal must defer until resume
      runtime.pause();
      vi.advanceTimersByTime(1500);
      expect(emitted).toHaveLength(1);

      runtime.resume();
      expect(emitted).toEqual([
        { kind: "draw_request", source: "wheel_spin" },
        { kind: "reveal_complete", prizeId: parsePrizeId("tc-2") },
      ]);

      // Reset while paused must keep paused state intact until explicit resume
      runtime.pause();
      runtime.reset();
      chestBtns[1]!.click();
      runtime.start();
      expect(emitted).toHaveLength(2);
      runtime.resume();

      // Start a second draw, destroy mid-animation -> no late emit, DOM detached, listeners cleared
      runtime.start();
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("tc-2"),
        outcome: winOutcome,
      });
      runtime.destroy();
      expect(container.children).toHaveLength(0);
      expect(chestBtns[0]!.listeners.get("click")?.size ?? 0).toBe(0);
      vi.advanceTimersByTime(5000);
      expect(emitted).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
