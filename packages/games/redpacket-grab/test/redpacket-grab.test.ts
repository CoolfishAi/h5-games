import { describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  redpacketGrabEngineParamsSchema,
  redpacketGrabManifest,
  resolveRedpacketGrabSkin,
} from "../src/manifest.js";
import {
  ENVELOPE_COUNT,
  RedpacketGrabController,
  resolveRedpacketTargetIndex,
} from "../src/controller.js";
import { redpacketGrabModule } from "../src/index.js";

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
    prizeId: "rg-1",
    kind: "lead_capture",
    name: "一等奖 开年定制礼盒",
    imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
    weight: 10,
    totalStock: 6,
    requiredFields: ["name", "phone", "address"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "rg-2",
    kind: "redeem_code",
    name: "二等奖 50元现金代金券",
    imageUrl: "/assets/nano-banana/prize-voucher.jpg",
    weight: 30,
    totalStock: 60,
    instructions: "结账立减",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "rg-miss",
    kind: "none",
    name: "新春福气 · 再接再厉",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

describe("@h5-games/game-redpacket-grab", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(
      redpacketGrabEngineParamsSchema.safeParse({ tearDurationMs: 1100 })
        .success,
    ).toBe(true);
    expect(
      redpacketGrabEngineParamsSchema.safeParse({ tearDurationMs: 300 })
        .success,
    ).toBe(false);
    expect(
      redpacketGrabEngineParamsSchema.safeParse({ tearDurationMs: 3000 })
        .success,
    ).toBe(false);
    expect(
      redpacketGrabEngineParamsSchema.safeParse({
        tearDurationMs: 1100,
        extra: true,
      }).success,
    ).toBe(false);

    const keys = redpacketGrabManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "envelopeImage",
        "sealColor",
      ]),
    );
    expect(resolveRedpacketGrabSkin({ sealColor: "#FDE047" }).sealColor).toBe(
      "#FDE047",
    );
    expect(ENVELOPE_COUNT).toBe(6);
  });

  it("guards double clicks and paused taps, converges to server prize, and allows direct re-draw", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new RedpacketGrabController({
        prizes: PRIZES,
        tearDurationMs: 1100,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestGrab(2)).toBe(false);
      controller.setPaused(false);

      expect(controller.requestGrab(2)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestGrab(4)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-rg-1",
          activityId: "act-redpacket-grab",
          participantId: "p-1",
          prizeId: "rg-2",
          prizeName: "二等奖 50元现金代金券",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
          status: "issued",
          redeemCode: "RG2026",
          instructions: "结账立减",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(resolveRedpacketTargetIndex(PRIZES, 2, winOutcome)).toBe(1);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("rg-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      expect(controller.getState().kind).toBe("animating");
      expect(controller.requestGrab(0)).toBe(false);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("rg-1"),
          outcome: winOutcome,
        }),
      ).toBe(false);

      vi.advanceTimersByTime(1100);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("rg-2"),
      });

      // Direct re-draw from revealed
      expect(controller.requestGrab(3)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");

      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "rg-miss",
        prizeName: "新春福气 · 再接再厉",
        message: "新春福气",
      });
      expect(resolveRedpacketTargetIndex(PRIZES, 3, missOutcome)).toBe(2);
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("rg-miss"),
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

  it("defers reveal completion while paused and makes reset a no-op after destroy", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const states: string[] = [];
      const controller = new RedpacketGrabController({
        prizes: PRIZES,
        tearDurationMs: 1000,
        onEmit: (ev) => emitted.push(ev),
        onStateChange: (s) => states.push(s.kind),
      });

      expect(controller.requestGrab(1)).toBe(true);
      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-rg-pause",
          activityId: "act-redpacket-grab",
          participantId: "p-1",
          prizeId: "rg-2",
          prizeName: "二等奖 50元现金代金券",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
          status: "issued",
          redeemCode: "RG-PAUSE",
          instructions: "结账立减",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("rg-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);

      // Pause defers reveal completion until resumed
      controller.setPaused(true);
      vi.advanceTimersByTime(1500);
      expect(controller.getState().kind).toBe("animating");
      expect(emitted).toHaveLength(1);

      controller.setPaused(false);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted).toEqual([
        { kind: "draw_request", source: "wheel_spin" },
        { kind: "reveal_complete", prizeId: parsePrizeId("rg-2") },
      ]);

      // Destroy cancels timers and makes reset() a no-op
      expect(controller.requestGrab(0)).toBe(true);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("rg-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      const stateCount = states.length;
      controller.destroy();
      controller.reset();
      vi.advanceTimersByTime(2000);
      expect(states.length).toBe(stateCount);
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
        activityId: "act-redpacket-grab",
        engineId: "redpacket-grab",
        title: "开年拆红包",
        status: "active",
        startsAt: "2026-01-01T00:00:00+08:00",
        endsAt: "2028-12-31T23:59:59+08:00",
        skin: {
          themePrimary: "#DC2626",
          accentColor: "#FACC15",
          themeBgTop: "#991B1B",
          themeBgBottom: "#450A0A",
          sealColor: "#FACC15",
          envelopeImage: "/assets/env-v1.png",
        },
        rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
        share: {
          title: "开年拆红包",
          description: "拆出好礼",
          imageUrl: "/assets/cover.jpg",
        },
        prizes: PRIZES,
        engineParams: { tearDurationMs: 900 },
      });

      const runtime = await redpacketGrabModule.mount({
        container,
        snapshot,
        hostEnv: "browser",
        muted: true,
        emit: (e) => events.push(e),
      });

      const rootEl = findAll((el) => el.className === "h5g-rg-root")[0]!;
      const envelopes = findAll((el) => el.className === "h5g-rg-env");
      const envImgs = findAll((el) => el.className === "h5g-rg-env-img");
      expect(envelopes).toHaveLength(ENVELOPE_COUNT);

      expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#DC2626");
      expect(rootEl.cssProps.get("--rg-seal")).toBe("#FACC15");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#DC2626");
      expect(envImgs[0]!.src).toBe("/assets/env-v1.png");

      runtime.applySkin({
        themePrimary: "#EA580C",
        accentColor: "#FEF08A",
        sealColor: "#FB923C",
        envelopeImage: "/assets/env-v2.png",
      });
      expect(rootEl.cssProps.get("--h5-theme-primary")).toBe("#EA580C");
      expect(rootEl.cssProps.get("--h5-accent-color")).toBe("#FEF08A");
      expect(rootEl.attrs.get("data-skin-primary")).toBe("#EA580C");
      expect(rootEl.attrs.get("data-skin-accent")).toBe("#FEF08A");
      expect(rootEl.cssProps.get("--rg-primary")).toBe("#EA580C");
      expect(rootEl.cssProps.get("--rg-seal")).toBe("#FB923C");
      expect(envImgs[0]!.src).toBe("/assets/env-v2.png");

      // Duplicate clicks debounced
      envelopes[0]!.click();
      envelopes[2]!.click();
      expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      runtime.destroy();
      expect(rootContainer.children).toHaveLength(0);
      expect(envelopes[0]!.listeners.get("click")?.size ?? 0).toBe(0);
      runtime.reset();
      runtime.start();
      expect(events).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
