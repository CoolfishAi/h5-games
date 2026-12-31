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
  DEFAULT_SHAKE_GIFT_SKIN,
  ShakeGiftController,
  isShakeAccelerationExceeded,
  resolveShakeGiftSkin,
  shakeGiftEngineParamsSchema,
  shakeGiftManifest,
  shakeGiftModule,
} from "../src/index.js";
import { createShakeGiftView } from "../src/view.js";

function makeWinOutcome(): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId("rec-shake-1"),
      activityId: parseActivityId("act-shake-gift"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId("prize-1"),
      prizeName: "惊喜礼盒大奖",
      prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
      wonAt: "2026-06-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("SHK-2026-1234"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

interface FakeWindow {
  listeners: Map<string, Set<(event: unknown) => void>>;
  DeviceMotionEvent?: { requestPermission: () => Promise<"granted" | "denied"> };
  addEventListener: (ev: string, fn: (event: unknown) => void) => void;
  removeEventListener: (ev: string, fn: (event: unknown) => void) => void;
  dispatch: (ev: string, payload: unknown) => void;
}

interface FakeEl {
  tagName: string;
  className: string;
  dataset: Record<string, string>;
  attrs: Map<string, string>;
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
  ownerDocument: {
    createElement: (tag: string) => FakeEl;
    defaultView: FakeWindow;
  };
  append: (...nodes: FakeEl[]) => void;
  appendChild: (node: FakeEl) => FakeEl;
  removeChild: (node: FakeEl) => FakeEl;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  addEventListener: (ev: string, fn: () => void) => void;
  removeEventListener: (ev: string, fn: () => void) => void;
  dispatch: (ev: string) => void;
}

function createFakeDom(options?: {
  requestPermission?: () => Promise<"granted" | "denied">;
}): {
  container: FakeEl;
  win: FakeWindow;
  findAll: (pred: (el: FakeEl) => boolean) => FakeEl[];
} {
  const winListeners = new Map<string, Set<(event: unknown) => void>>();
  const win: FakeWindow = {
    listeners: winListeners,
    ...(options?.requestPermission
      ? { DeviceMotionEvent: { requestPermission: options.requestPermission } }
      : {}),
    addEventListener(ev: string, fn: (event: unknown) => void) {
      let set = winListeners.get(ev);
      if (!set) {
        set = new Set();
        winListeners.set(ev, set);
      }
      set.add(fn);
    },
    removeEventListener(ev: string, fn: (event: unknown) => void) {
      winListeners.get(ev)?.delete(fn);
    },
    dispatch(ev: string, payload: unknown) {
      for (const fn of winListeners.get(ev) ?? []) fn(payload);
    },
  };
  const doc = {
    defaultView: win,
    createElement(tag: string): FakeEl {
      const attrs = new Map<string, string>();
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
        attrs,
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
        setAttribute(k: string, v: string) {
          attrs.set(k, v);
        },
        getAttribute(k: string) {
          return k === "src" ? (this._src || null) : (attrs.get(k) ?? null);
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
  return { container, win, findAll };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("shake-gift manifest, params, and accelerometer threshold", () => {
  it("conforms to GameEngineManifestSchema and detects real shakes over gentle tilt", () => {
    expect(GameEngineManifestSchema.safeParse(shakeGiftManifest).success).toBe(true);
    expect(shakeGiftManifest.engineId).toBe("shake-gift");
    expect(shakeGiftManifest.mode).toBe("lottery");
    expect(shakeGiftManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "giftBoxImage",
    ]);

    expect(shakeGiftEngineParamsSchema.safeParse({ shakeDurationMs: 1100 }).success).toBe(true);
    expect(shakeGiftEngineParamsSchema.safeParse({ shakeDurationMs: 200 }).success).toBe(false);
    expect(shakeGiftEngineParamsSchema.safeParse({ unknownField: true }).success).toBe(false);

    const skin = resolveShakeGiftSkin({ giftBoxImage: "/assets/nano-banana/prop-shake-giftbox.png" });
    expect(skin.giftBoxImage).toBe("/assets/nano-banana/prop-shake-giftbox.png");
    expect(skin.centerButtonText).toBe(DEFAULT_SHAKE_GIFT_SKIN.centerButtonText);

    expect(isShakeAccelerationExceeded(0, 9.8, 0)).toBe(false);
    expect(isShakeAccelerationExceeded(4, 10, 3)).toBe(false);
    expect(isShakeAccelerationExceeded(16, 12, 5)).toBe(true);
  });
});

describe("ShakeGiftController lifecycle, modal pause guard, and redraw", () => {
  it("ignores shakes while paused or busy, resolves reveal, allows direct redraw when resumed, and resets cleanly", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new ShakeGiftController({
      shakeDurationMs: 1000,
      onEmit: (ev) => events.push(ev),
    });

    // Modal open -> paused -> devicemotion/click shake ignored
    controller.setPaused(true);
    expect(controller.triggerShake()).toBe(false);
    expect(events).toHaveLength(0);

    controller.setPaused(false);
    expect(controller.triggerShake()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid second shake ignored while requesting
    expect(controller.triggerShake()).toBe(false);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("shaking");

    vi.advanceTimersByTime(1000);
    expect(controller.getState().kind).toBe("revealed");
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // While PrizeResultModal is open (paused), shake cannot lock runtime
    controller.setPaused(true);
    expect(controller.triggerShake()).toBe(false);
    expect(controller.getState().kind).toBe("revealed");

    // Resume after closing modal -> direct re-shake works
    controller.setPaused(false);
    expect(controller.triggerShake()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");

    controller.reset();
    expect(controller.getState().kind).toBe("idle");
  });
});

describe("createShakeGiftView broken image resilience", () => {
  it("hides failed gift box and revealed prize images and reveals fallbacks cleanly", () => {
    const { container, findAll } = createFakeDom();
    const view = createShakeGiftView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveShakeGiftSkin({ giftBoxImage: "/broken-gift.png" }),
      initialState: {
        kind: "revealed",
        shakeCount: 1,
        prizeId: parsePrizeId("prize-1"),
        outcome: makeWinOutcome(),
      },
      onShakeClick: () => {},
      canRequestMotionPermission: false,
      onRequestMotionPermission: async () => {},
    });

    const giftImg = findAll((el) => el.className === "sg-gift-img")[0]!;
    const giftFallback = findAll((el) => el.className === "sg-gift-fallback")[0]!;
    const prizeThumb = findAll((el) => el.className === "sg-prize-thumb")[0]!;
    const prizeFallback = findAll((el) => el.className === "sg-prize-fallback")[0]!;

    giftImg.dispatch("error");
    expect(giftImg.style["display"]).toBe("none");
    expect(giftFallback.style["display"]).toBe("flex");

    prizeThumb.dispatch("error");
    expect(prizeThumb.style["display"]).toBe("none");
    expect(prizeFallback.style["display"]).toBe("inline-flex");

    // Re-applying skin after prize image failed must NOT re-expose broken <img>
    view.applySkin(resolveShakeGiftSkin({ themePrimary: "#7C3AED" }));
    expect(prizeThumb.style["display"]).toBe("none");
    expect(prizeFallback.style["display"]).toBe("inline-flex");

    view.destroy();
  });

  it("defers reveal completion while paused, guards overlapping reveal_draw, and ignores reset after destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const states: string[] = [];
    const controller = new ShakeGiftController({
      shakeDurationMs: 1000,
      onEmit: (ev) => events.push(ev),
      onStateChange: (s) => states.push(s.kind),
    });

    expect(controller.triggerShake()).toBe(true);
    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);

    // Overlapping reveal_draw during shaking must be ignored
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("prize-2"),
        outcome,
      }),
    ).toBe(false);

    // Pause defers reveal completion until resumed
    controller.setPaused(true);
    vi.advanceTimersByTime(1500);
    expect(controller.getState().kind).toBe("shaking");
    expect(events).toHaveLength(1);

    controller.setPaused(false);
    expect(controller.getState().kind).toBe("revealed");
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Destroy cancels timers and makes reset() a no-op
    expect(controller.triggerShake()).toBe(true);
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    const stateCount = states.length;
    controller.destroy();
    controller.reset();
    vi.advanceTimersByTime(2000);
    expect(states.length).toBe(stateCount);
    expect(controller.getState().kind).toBe("shaking");
    expect(events).toHaveLength(3);
  });

  it("mounts runtime with bindSkinCssVars, updates visuals on applySkin, triggers devicemotion, and cleans up all listeners on destroy", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T10:00:00.000Z"));
    let permissionRequested = 0;
    const { container, win, findAll } = createFakeDom({
      requestPermission: async () => {
        permissionRequested += 1;
        return "granted";
      },
    });
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-shake-gift",
      engineId: "shake-gift",
      title: "摇一摇送好礼",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#E11D48",
        accentColor: "#FDE047",
        themeBgTop: "#9D174D",
        themeBgBottom: "#3B0726",
        giftBoxImage: "/assets/gift-v1.png",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "摇一摇送好礼",
        description: "摇动开礼盒",
        imageUrl: "/assets/cover.jpg",
      },
      prizes: [
        {
          prizeId: "prize-1",
          kind: "redeem_code",
          name: "惊喜礼盒大奖",
          imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
          weight: 50,
          totalStock: 10,
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
      engineParams: { shakeDurationMs: 900 },
    });

    const runtime = await shakeGiftModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const stage = findAll((el) => el.dataset["role"] === "shake-gift-stage")[0]!;
    const trigger = findAll((el) => el.dataset["role"] === "shake-gift-trigger")[0]!;
    const giftImg = findAll((el) => el.className === "sg-gift-img")[0]!;
    const motionBtn = findAll((el) => el.className === "sg-motion-btn")[0]!;

    expect(stage.style["--h5-theme-primary"]).toBe("#E11D48");
    expect(stage.style["--sg-primary"]).toBe("#E11D48");
    expect(stage.attrs.get("data-skin-primary")).toBe("#E11D48");
    expect(giftImg.src).toBe("/assets/gift-v1.png");
    expect(win.listeners.get("devicemotion")?.size).toBe(1);

    motionBtn.dispatch("click");
    await Promise.resolve();
    expect(permissionRequested).toBe(1);

    runtime.applySkin({
      themePrimary: "#7C3AED",
      accentColor: "#38BDF8",
      themeBgTop: "#312E81",
      themeBgBottom: "#0F172A",
      giftBoxImage: "/assets/gift-v2.png",
    });
    expect(stage.style["--h5-theme-primary"]).toBe("#7C3AED");
    expect(stage.style["--h5-accent-color"]).toBe("#38BDF8");
    expect(stage.attrs.get("data-skin-primary")).toBe("#7C3AED");
    expect(stage.attrs.get("data-skin-accent")).toBe("#38BDF8");
    expect(stage.style["--sg-primary"]).toBe("#7C3AED");
    expect(giftImg.src).toBe("/assets/gift-v2.png");

    // Trigger via devicemotion and verify duplicate click debounce
    win.dispatch("devicemotion", {
      accelerationIncludingGravity: { x: 18, y: 10, z: 5 },
    });
    trigger.dispatch("click");
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Destroy removes devicemotion listener and DOM listeners
    runtime.destroy();
    expect(win.listeners.get("devicemotion")?.size ?? 0).toBe(0);
    expect(container.children).toHaveLength(0);
    expect(trigger.listeners.get("click")?.size ?? 0).toBe(0);

    vi.advanceTimersByTime(2000);
    win.dispatch("devicemotion", {
      accelerationIncludingGravity: { x: 25, y: 25, z: 25 },
    });
    runtime.reset();
    runtime.start();
    expect(events).toHaveLength(1);
  });
});
