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
} from "@h5-games/contract";
import {
  DEFAULT_GASHAPON_SKIN,
  GashaponController,
  gashaponEngineParamsSchema,
  gashaponManifest,
  gashaponModule,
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
  it("cranks, dispenses, guards rapid cranks, overlapping reveals, and pause-deferred completion, allows redraw, and cleans up on destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const phases: string[] = [];
    const controller = new GashaponController({
      shakeDurationMs: 1200,
      onEmit: (ev) => events.push(ev),
      onStateChange: (s) => phases.push(s.kind),
    });

    expect(controller.getState()).toEqual({ kind: "idle", spinCount: 0 });

    controller.setPaused(true);
    expect(controller.turnCrank()).toBe(false);
    controller.setPaused(false);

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

    // Ignored during dispensing: rapid crank and overlapping reveal_draw
    expect(controller.turnCrank()).toBe(false);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("prize-overlap"),
        outcome: makeWinOutcome("prize-overlap", "覆盖手办"),
      }),
    ).toBe(false);

    // Pause defers reveal completion until resume
    controller.setPaused(true);
    vi.advanceTimersByTime(1200);
    expect(controller.getState().kind).toBe("dispensing");
    expect(events).toHaveLength(1);

    controller.setPaused(false);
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

    // Destroy clears pending timers and turns subsequent reset into a no-op
    expect(controller.turnCrank()).toBe(true);
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    const beforeEvents = events.length;
    const beforePhases = phases.length;
    controller.destroy();
    expect(vi.getTimerCount()).toBe(0);
    controller.reset();
    expect(controller.getState().kind).toBe("dispensing");
    expect(phases.length).toBe(beforePhases);
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(beforeEvents);
  });
});

describe("gashaponModule runtime skin binding and lifecycle", () => {
  it("binds CSS skin vars on mount and applySkin, updates DOM visuals, defers reveal on pause, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-gashapon",
      engineId: "gashapon",
      title: "幸运扭蛋机",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#FB7185",
        accentColor: "#FBBF24",
        themeBgTop: "#BAE6FD",
        themeBgBottom: "#FBCFE8",
        capsuleImage: "/assets/nano-banana/gashapon-capsule.png",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "幸运扭蛋机",
        description: "说明",
        imageUrl: "/assets/saas/cover-gashapon.jpg",
      },
      prizes: [
        {
          prizeId: "prize-1",
          kind: "redeem_code",
          name: "限定盲盒手办套装",
          imageUrl: "/assets/nano-banana/prize-figure.jpg",
          weight: 100,
          totalStock: 10,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
      engineParams: { shakeDurationMs: 900 },
    });

    const runtime = await gashaponModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const stage = container.children[0]!;
    expect(stage.style["--h5-theme-primary"]).toBe("#FB7185");
    expect(stage.style["--h5-accent-color"]).toBe("#FBBF24");
    expect(stage.style["--h5-theme-bg-top"]).toBe("#BAE6FD");
    expect(stage.style["--h5-theme-bg-bottom"]).toBe("#FBCFE8");
    expect(stage.getAttribute("data-skin-primary")).toBe("#FB7185");
    expect(stage.getAttribute("data-skin-accent")).toBe("#FBBF24");

    runtime.applySkin({
      themePrimary: "#8B5CF6",
      accentColor: "#34D399",
      themeBgTop: "#DDD6FE",
      themeBgBottom: "#A7F3D0",
      capsuleImage: "/assets/nano-banana/gashapon-capsule-v2.png",
    });
    expect(stage.style["--h5-theme-primary"]).toBe("#8B5CF6");
    expect(stage.style["--h5-accent-color"]).toBe("#34D399");
    expect(stage.style["--gsh-primary"]).toBe("#8B5CF6");
    expect(stage.style["--gsh-accent"]).toBe("#34D399");
    expect(stage.getAttribute("data-skin-primary")).toBe("#8B5CF6");
    expect(stage.getAttribute("data-skin-accent")).toBe("#34D399");
    const firstBall = findAll((el) => el.className === "gp-gsh-ball")[0]!;
    expect(firstBall.src).toBe("/assets/nano-banana/gashapon-capsule-v2.png");

    runtime.start();
    runtime.start();
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    const prizeId = parsePrizeId("prize-1");
    runtime.dispatch({ kind: "reveal_draw", prizeId, outcome: makeWinOutcome() });
    runtime.pause();
    vi.advanceTimersByTime(900);
    expect(events).toHaveLength(1);
    runtime.resume();
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    runtime.start();
    runtime.dispatch({ kind: "reveal_draw", prizeId, outcome: makeWinOutcome() });
    expect(vi.getTimerCount()).toBe(1);
    runtime.destroy();
    expect(vi.getTimerCount()).toBe(0);
    expect(container.children).toHaveLength(0);
    runtime.reset();
    vi.advanceTimersByTime(2000);
    expect(events).toHaveLength(3);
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
