import { describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  lanternRiddleEngineParamsSchema,
  lanternRiddleManifest,
  resolveLanternRiddleSkin,
} from "../src/manifest.js";
import {
  LANTERN_FEEDBACK_TEXT,
  LanternRiddleController,
  resolveLanternRiddlePrizeIndex,
} from "../src/controller.js";
import { lanternRiddleModule } from "../src/index.js";

interface FakeEl {
  id: string;
  tagName: string;
  type: string;
  alt: string;
  src: string;
  draggable: boolean;
  className: string;
  textContent: string;
  offsetWidth: number;
  parentElement: FakeEl | null;
  children: FakeEl[];
  attrs: Map<string, string>;
  cssProps: Map<string, string>;
  classes: Set<string>;
  listeners: Map<string, Set<() => void>>;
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
  addEventListener: (ev: string, fn: () => void) => void;
  removeEventListener: (ev: string, fn: () => void) => void;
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
      const listeners = new Map<string, Set<() => void>>();
      const el: FakeEl = {
        id: "",
        tagName: tag.toUpperCase(),
        type: "",
        alt: "",
        src: "",
        draggable: false,
        className: "",
        textContent: "",
        offsetWidth: 0,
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
          for (const fn of listeners.get("click") ?? []) fn();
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
    prizeId: "lr-1",
    kind: "lead_capture",
    name: "一等奖 宫灯茶礼",
    imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
    weight: 10,
    totalStock: 5,
    requiredFields: ["name", "phone"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "lr-2",
    kind: "redeem_code",
    name: "二等奖 暖冬奶茶券",
    imageUrl: "/assets/nano-banana/prize-milktea.jpg",
    weight: 30,
    totalStock: 50,
    instructions: "到店核销",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "lr-miss",
    kind: "none",
    name: "猜谜助兴 · 下次必中",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

describe("@h5-games/game-lantern-riddle", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(
      lanternRiddleEngineParamsSchema.safeParse({ revealDurationMs: 1100 })
        .success,
    ).toBe(true);
    expect(
      lanternRiddleEngineParamsSchema.safeParse({ revealDurationMs: 400 })
        .success,
    ).toBe(false);
    expect(
      lanternRiddleEngineParamsSchema.safeParse({
        revealDurationMs: 1100,
        extra: 1,
      }).success,
    ).toBe(false);

    const keys = lanternRiddleManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "lanternImage",
        "glowColor",
      ]),
    );
    expect(resolveLanternRiddleSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveLanternRiddleSkin({}).centerButtonText).toBe("点灯揭晓好礼");
    expect(resolveLanternRiddleSkin({}).glowColor).toBe("#FDE047");
  });

  it("blocks duplicate taps and paused clicks, emits feedback on reveal, and supports direct re-draw", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new LanternRiddleController({
        prizes: PRIZES,
        revealDurationMs: 1100,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestReveal(0)).toBe(false);
      controller.setPaused(false);

      expect(controller.requestReveal(1)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestReveal(2)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-1",
          activityId: "act-lantern-riddle",
          participantId: "p-1",
          prizeId: "lr-2",
          prizeName: "二等奖 暖冬奶茶券",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-milktea.jpg",
          status: "issued",
          redeemCode: "LR-CODE",
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(resolveLanternRiddlePrizeIndex(PRIZES, winOutcome)).toBe(1);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lr-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      expect(controller.getState().kind).toBe("animating");
      expect(controller.requestReveal(0)).toBe(false);

      vi.advanceTimersByTime(1100);
      const revealed = controller.getState();
      expect(revealed.kind).toBe("revealed");
      if (revealed.kind === "revealed") {
        expect(revealed.feedbackText).toBe(LANTERN_FEEDBACK_TEXT);
      }
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("lr-2"),
      });

      // Direct re-draw from revealed advances riddle
      expect(controller.requestReveal(0)).toBe(true);
      const req2 = controller.getState();
      expect(req2.kind).toBe("requesting");
      expect(req2.riddleIndex).toBe(1);

      // Reset clears pending timer
      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "lr-miss",
        prizeName: "猜谜助兴 · 下次必中",
        message: "再猜一题",
      });
      expect(resolveLanternRiddlePrizeIndex(PRIZES, missOutcome)).toBe(2);
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("lr-miss"),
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
      const states: string[] = [];
      const controller = new LanternRiddleController({
        prizes: PRIZES,
        revealDurationMs: 1000,
        onEmit: (ev) => emitted.push(ev),
        onStateChange: (s) => states.push(s.kind),
      });

      expect(controller.requestReveal(2)).toBe(true);
      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-pause-1",
          activityId: "act-lantern-riddle",
          participantId: "p-1",
          prizeId: "lr-2",
          prizeName: "二等奖 暖冬奶茶券",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-milktea.jpg",
          status: "issued",
          redeemCode: "LR-PAUSE",
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lr-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);

      // Overlapping reveal_draw during animating must be ignored
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lr-1"),
          outcome: winOutcome,
        }),
      ).toBe(false);

      // Pause before timer finishes -> reveal must be deferred until resume
      controller.setPaused(true);
      vi.advanceTimersByTime(1500);
      expect(controller.getState().kind).toBe("animating");
      expect(emitted).toHaveLength(1);

      // Resume -> deferred reveal completes immediately
      controller.setPaused(false);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted).toEqual([
        { kind: "draw_request", source: "wheel_spin" },
        { kind: "reveal_complete", prizeId: parsePrizeId("lr-2") },
      ]);

      // Destroy cancels timers and makes reset() a no-op
      expect(controller.requestReveal(0)).toBe(true);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lr-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      const stateCountBeforeDestroy = states.length;
      controller.destroy();
      controller.reset();
      vi.advanceTimersByTime(2000);
      expect(states.length).toBe(stateCountBeforeDestroy);
      expect(controller.getState().kind).toBe("animating");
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
        activityId: "act-lantern-riddle",
        engineId: "lantern-riddle",
        title: "元宵猜灯谜",
        status: "active",
        startsAt: "2026-01-01T00:00:00+08:00",
        endsAt: "2028-12-31T23:59:59+08:00",
        skin: {
          themePrimary: "#DC2626",
          accentColor: "#FACC15",
          themeBgTop: "#7F1D1D",
          themeBgBottom: "#2A0A0A",
          glowColor: "#FDE047",
          lanternImage: "/assets/lantern-v1.png",
        },
        rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
        share: {
          title: "元宵猜灯谜",
          description: "猜谜赢好礼",
          imageUrl: "/assets/cover.jpg",
        },
        prizes: PRIZES,
        engineParams: { revealDurationMs: 900 },
      });

      const runtime = await lanternRiddleModule.mount({
        container,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (e) => events.push(e),
      });

      const rootEl = findAll((el) => el.className === "h5g-lr-root")[0]!;
      const lanternImg = findAll((el) => el.className === "h5g-lr-lantern-img")[0]!;
      const plaques = findAll((el) => el.className === "h5g-lr-plaque");

      expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#DC2626");
      expect(rootEl.cssProps.get("--lr-primary")).toBe("#DC2626");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#DC2626");
      expect(lanternImg.src).toBe("/assets/lantern-v1.png");

      runtime.applySkin({
        themePrimary: "#9333EA",
        accentColor: "#38BDF8",
        glowColor: "#E879F9",
        lanternImage: "/assets/lantern-v2.png",
      });
      expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#9333EA");
      expect(rootEl.cssProps.get("--h5-accent-color")).toBe("#38BDF8");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#9333EA");
      expect(rootEl.attrs.get("data-skin-accent")).toBe("#38BDF8");
      expect(rootEl.cssProps.get("--lr-primary")).toBe("#9333EA");
      expect(rootEl.cssProps.get("--lr-glow")).toBe("#E879F9");
      expect(lanternImg.src).toBe("/assets/lantern-v2.png");

      // Duplicate plaque clicks debounced
      plaques[0]!.click();
      plaques[1]!.click();
      expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      runtime.destroy();
      expect(rootContainer.children).toHaveLength(0);
      expect(plaques[0]!.listeners.get("click")?.size ?? 0).toBe(0);
      runtime.reset();
      runtime.start();
      expect(events).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
