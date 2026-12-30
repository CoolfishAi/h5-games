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
} from "@h5-games/contract";
import {
  DEFAULT_GASHAPON_SKIN,
  GashaponController,
  gashaponEngineParamsSchema,
  gashaponManifest,
  resolveGashaponSkin,
} from "../src/index.js";
import { createGashaponView } from "../src/view.js";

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

function makeWinOutcome(prizeId = "prize-1", prizeName = "限定盲盒手办套装"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-gashapon"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-figure.jpg",
      wonAt: "2026-05-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("GASH-2026-7777"),
      instructions: "凭码兑换",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("gashapon manifest and strict engine params", () => {
  it("conforms to GameEngineManifestSchema with machine and capsule slots", () => {
    expect(GameEngineManifestSchema.safeParse(gashaponManifest).success).toBe(true);
    expect(gashaponManifest.engineId).toBe("gashapon");
    expect(gashaponManifest.mode).toBe("lottery");
    expect(gashaponManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "machineImage",
      "capsuleImage",
    ]);

    expect(
      gashaponEngineParamsSchema.safeParse({ shakeDurationMs: 1500 }).success,
    ).toBe(true);
    expect(
      gashaponEngineParamsSchema.safeParse({ shakeDurationMs: 200 }).success,
    ).toBe(false);
    expect(
      gashaponEngineParamsSchema.safeParse({ bogus: "x" }).success,
    ).toBe(false);

    const skin = resolveGashaponSkin({
      capsuleImage: "/assets/nano-banana/gashapon-capsule.png",
    });
    expect(skin.capsuleImage).toBe("/assets/nano-banana/gashapon-capsule.png");
    expect(skin.centerButtonText).toBe(DEFAULT_GASHAPON_SKIN.centerButtonText);
  });
});

describe("GashaponController lifecycle and double-crank guard", () => {
  it("cranks, dispenses, reveals, ignores rapid cranks while busy, allows redraw from revealed, and resets", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new GashaponController({
      shakeDurationMs: 1200,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.getState()).toEqual({ kind: "idle", spinCount: 0 });

    expect(controller.turnCrank()).toBe(true);
    expect(controller.getState()).toEqual({ kind: "requesting", spinCount: 1 });
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid second crank ignored
    expect(controller.turnCrank()).toBe(false);
    expect(events).toHaveLength(1);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("dispensing");

    // Ignored during dispensing
    expect(controller.turnCrank()).toBe(false);

    vi.advanceTimersByTime(1199);
    expect(controller.getState().kind).toBe("dispensing");

    vi.advanceTimersByTime(1);
    expect(controller.getState()).toEqual({
      kind: "revealed",
      spinCount: 1,
      prizeId,
      outcome,
    });
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Direct redraw after reveal
    expect(controller.turnCrank()).toBe(true);
    expect(controller.getState()).toEqual({ kind: "requesting", spinCount: 2 });

    controller.reset();
    expect(controller.getState()).toEqual({ kind: "idle", spinCount: 2 });
  });
});

describe("createGashaponView broken image resilience", () => {
  it("hides failed prize and capsule images and shows a fallback badge cleanly", () => {
    const { container, findAll } = createFakeDom();
    const view = createGashaponView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveGashaponSkin({ capsuleImage: "/broken-capsule.png" }),
      initialState: {
        kind: "revealed",
        spinCount: 1,
        prizeId: parsePrizeId("prize-1"),
        outcome: makeWinOutcome(),
      },
      onTurnCrank: () => {},
    });

    const thumb = findAll((el) => el.className === "gp-gsh-revealed-thumb")[0]!;
    const badge = findAll((el) => el.className === "gp-gsh-revealed-badge")[0];
    const ball = findAll((el) => el.className === "gp-gsh-ball")[0]!;

    expect(badge).toBeDefined();
    thumb.dispatch("error");
    expect(thumb.style["display"]).toBe("none");
    expect(badge!.style["display"]).toBe("inline-flex");

    ball.dispatch("error");
    expect(ball.style["display"]).toBe("none");

    view.destroy();
  });
});
