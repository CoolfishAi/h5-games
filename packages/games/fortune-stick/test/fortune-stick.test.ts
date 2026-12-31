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
  DEFAULT_FORTUNE_STICK_SKIN,
  FortuneStickController,
  fortuneStickEngineParamsSchema,
  fortuneStickManifest,
  fortuneStickModule,
  resolveFortuneBlessing,
  resolveFortuneStickSkin,
} from "../src/index.js";
import { createFortuneStickView } from "../src/view.js";

function makeWinOutcome(): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId("rec-fs-1"),
      activityId: parseActivityId("act-fortune-stick"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId("prize-1"),
      prizeName: "国风香薰礼盒",
      prizeImageUrl: "/assets/nano-banana/prize-aroma.jpg",
      wonAt: "2026-06-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("SIGN-2026-8888"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

function makeMissOutcome(): DrawOutcome {
  return {
    kind: "miss",
    prizeId: parsePrizeId("prize-miss"),
    prizeName: "平安顺遂签",
    message: "岁岁平安，下次定中上上签",
  };
}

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

afterEach(() => {
  vi.useRealTimers();
});

describe("fortune-stick manifest, strict params, and blessing mapping", () => {
  it("conforms to GameEngineManifestSchema and maps win/miss to fortune stick tiers", () => {
    expect(GameEngineManifestSchema.safeParse(fortuneStickManifest).success).toBe(true);
    expect(fortuneStickManifest.engineId).toBe("fortune-stick");
    expect(fortuneStickManifest.mode).toBe("lottery");
    expect(fortuneStickManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "cylinderImage",
      "stickImage",
    ]);

    expect(fortuneStickEngineParamsSchema.safeParse({ shakeDurationMs: 1200 }).success).toBe(true);
    expect(fortuneStickEngineParamsSchema.safeParse({ shakeDurationMs: 300 }).success).toBe(false);
    expect(fortuneStickEngineParamsSchema.safeParse({ extra: "x" }).success).toBe(false);

    const skin = resolveFortuneStickSkin({ cylinderImage: "/assets/nano-banana/prop-fortune-cylinder.png" });
    expect(skin.cylinderImage).toBe("/assets/nano-banana/prop-fortune-cylinder.png");
    expect(skin.centerButtonText).toBe(DEFAULT_FORTUNE_STICK_SKIN.centerButtonText);

    expect(resolveFortuneBlessing(makeWinOutcome()).tier).toBe("上上签");
    expect(resolveFortuneBlessing(makeMissOutcome()).tier).toBe("平安签");
  });
});

describe("FortuneStickController lifecycle and double-click guard", () => {
  it("shakes, guards rapid taps, overlapping reveals, and pause-deferred completion, allows redraw, and cleans up on destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const phases: string[] = [];
    const controller = new FortuneStickController({
      shakeDurationMs: 1100,
      onEmit: (ev) => events.push(ev),
      onStateChange: (s) => phases.push(s.kind),
    });

    controller.setPaused(true);
    expect(controller.drawStick()).toBe(false);
    controller.setPaused(false);

    expect(controller.drawStick()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
    expect(controller.drawStick()).toBe(false);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("shaking");
    expect(controller.drawStick()).toBe(false);

    // Overlapping reveal_draw must be ignored while shaking
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("prize-miss"),
        outcome: makeMissOutcome(),
      }),
    ).toBe(false);

    // Pause defers reveal completion until resume
    controller.setPaused(true);
    vi.advanceTimersByTime(1100);
    expect(controller.getState().kind).toBe("shaking");
    expect(events).toHaveLength(1);

    controller.setPaused(false);
    expect(controller.getState().kind).toBe("revealed");
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    expect(controller.drawStick()).toBe(true);
    controller.reset();
    expect(controller.getState()).toEqual({ kind: "idle", drawCount: 2 });

    // Destroy clears pending timers and turns subsequent reset into a no-op
    expect(controller.drawStick()).toBe(true);
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    const beforeEvents = events.length;
    const beforePhases = phases.length;
    controller.destroy();
    expect(vi.getTimerCount()).toBe(0);
    controller.reset();
    expect(controller.getState().kind).toBe("shaking");
    expect(phases.length).toBe(beforePhases);
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(beforeEvents);
  });
});

describe("fortuneStickModule runtime skin binding and lifecycle", () => {
  it("binds CSS skin vars on mount and applySkin, updates DOM visuals, defers reveal on pause, and cleans up on destroy", async () => {
    vi.useFakeTimers();
    const { container, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-fortune-stick",
      engineId: "fortune-stick",
      title: "新春求签",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {
        themePrimary: "#DC2626",
        accentColor: "#FDE047",
        themeBgTop: "#B91C1C",
        themeBgBottom: "#450A0A",
        cylinderImage: "/assets/nano-banana/prop-fortune-cylinder.png",
      },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则1"] },
      share: {
        title: "新春求签",
        description: "说明",
        imageUrl: "/assets/saas/cover-fortune-stick.jpg",
      },
      prizes: [
        {
          prizeId: "prize-1",
          kind: "redeem_code",
          name: "国风香薰礼盒",
          imageUrl: "/assets/nano-banana/prize-aroma.jpg",
          weight: 100,
          totalStock: 10,
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      ],
      engineParams: { shakeDurationMs: 900 },
    });

    const runtime = await fortuneStickModule.mount({
      container: container as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (e) => events.push(e),
    });

    const stage = container.children[0]!;
    expect(stage.style["--h5-theme-primary"]).toBe("#DC2626");
    expect(stage.style["--h5-accent-color"]).toBe("#FDE047");
    expect(stage.style["--h5-theme-bg-top"]).toBe("#B91C1C");
    expect(stage.style["--h5-theme-bg-bottom"]).toBe("#450A0A");
    expect(stage.getAttribute("data-skin-primary")).toBe("#DC2626");
    expect(stage.getAttribute("data-skin-accent")).toBe("#FDE047");

    runtime.applySkin({
      themePrimary: "#B45309",
      accentColor: "#FCD34D",
      themeBgTop: "#78350F",
      themeBgBottom: "#1C1917",
      cylinderImage: "/assets/nano-banana/prop-fortune-cylinder-v2.png",
    });
    expect(stage.style["--h5-theme-primary"]).toBe("#B45309");
    expect(stage.style["--h5-accent-color"]).toBe("#FCD34D");
    expect(stage.style["--fs-primary"]).toBe("#B45309");
    expect(stage.style["--fs-accent"]).toBe("#FCD34D");
    expect(stage.getAttribute("data-skin-primary")).toBe("#B45309");
    expect(stage.getAttribute("data-skin-accent")).toBe("#FCD34D");
    const cylImg = findAll((el) => el.className === "fs-cylinder-img")[0]!;
    expect(cylImg.src).toBe("/assets/nano-banana/prop-fortune-cylinder-v2.png");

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

describe("createFortuneStickView broken image resilience", () => {
  it("hides failed cylinder and prize images and displays crisp CSS fallbacks", () => {
    const { container, findAll } = createFakeDom();
    const view = createFortuneStickView({
      container: container as unknown as HTMLElement,
      initialSkin: resolveFortuneStickSkin({ cylinderImage: "/broken-cyl.png" }),
      initialState: {
        kind: "revealed",
        drawCount: 1,
        prizeId: parsePrizeId("prize-1"),
        outcome: makeWinOutcome(),
      },
      onDrawStick: () => {},
    });

    const cylImg = findAll((el) => el.className === "fs-cylinder-img")[0]!;
    const cylFallback = findAll((el) => el.className === "fs-cylinder-fallback")[0]!;
    const prizeThumb = findAll((el) => el.className === "fs-prize-thumb")[0]!;

    cylImg.dispatch("error");
    expect(cylImg.style["display"]).toBe("none");
    expect(cylFallback.style["display"]).toBe("flex");

    prizeThumb.dispatch("error");
    expect(prizeThumb.style["display"]).toBe("none");

    // applySkin must not re-show broken prizeThumb and must wire stickImage cleanly
    view.applySkin(
      resolveFortuneStickSkin({
        cylinderImage: "/broken-cyl.png",
        stickImage: "/custom-stick.png",
      }),
    );
    expect(prizeThumb.style["display"]).toBe("none");
    const stickImg = findAll((el) => el.className === "fs-stick-img")[0];
    expect(stickImg).toBeDefined();
    expect(stickImg!.src).toBe("/custom-stick.png");
    stickImg!.dispatch("error");
    expect(stickImg!.style["display"]).toBe("none");

    view.destroy();
  });
});
