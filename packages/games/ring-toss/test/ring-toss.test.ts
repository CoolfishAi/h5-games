import { describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  DEFAULT_RING_TOSS_SKIN,
  RingTossController,
  computeRingTossPedestals,
  createRingTossPhysicsStage,
  hitTestRingTossPedestal,
  resolveRingTossSkin,
  resolveRingTossTargetIndex,
  ringTossEngineParamsSchema,
  ringTossManifest,
  ringTossModule,
} from "../src/index.js";

const PRIZES = [
  PrizeConfigSchema.parse({
    prizeId: "rt-1",
    kind: "lead_capture",
    name: "一等奖 礼盒",
    imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
    weight: 10,
    totalStock: 5,
    requiredFields: ["name", "phone"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "rt-2",
    kind: "redeem_code",
    name: "二等奖 奶茶券",
    imageUrl: "/assets/nano-banana/prize-milktea.jpg",
    weight: 30,
    totalStock: 50,
    instructions: "到店核销",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "rt-miss",
    kind: "none",
    name: "谢谢参与",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

interface MockElement {
  tagName: string;
  className: string;
  id: string;
  textContent: string;
  type?: string;
  alt?: string;
  src?: string;
  width: number;
  height: number;
  clientWidth: number;
  clientHeight: number;
  parentElement: MockElement | null;
  children: MockElement[];
  style: {
    cssText: string;
    cursor: string;
    width: string;
    height: string;
    gridTemplateColumns: string;
    setProperty: (k: string, v: string) => void;
    getPropertyValue: (k: string) => string;
  };
  classList: {
    add: (...names: string[]) => void;
    remove: (...names: string[]) => void;
    toggle: (name: string, force?: boolean) => boolean;
    contains: (name: string) => boolean;
  };
  attributes: Map<string, string>;
  listeners: Map<string, Set<(...args: unknown[]) => void>>;
  ownerDocument: MockDocument;
  setAttribute: (k: string, v: string) => void;
  removeAttribute: (k: string) => void;
  appendChild: (child: MockElement) => MockElement;
  removeChild: (child: MockElement) => MockElement;
  addEventListener: (type: string, fn: (...args: unknown[]) => void) => void;
  removeEventListener: (type: string, fn: (...args: unknown[]) => void) => void;
  getBoundingClientRect: () => {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  getContext: (kind: string) => unknown;
}

interface MockDocument {
  head: MockElement;
  defaultView: {
    devicePixelRatio: number;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
  };
  getElementById: (id: string) => MockElement | null;
  createElement: (tag: string) => MockElement;
}

function createMockDomHost(options: { withCanvas2d: boolean }) {
  const strokeStyles: string[] = [];
  const ctx2d = {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    ellipse: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(() => {
      strokeStyles.push(String(ctx2d.strokeStyle));
    }),
    translate: vi.fn(),
    rotate: vi.fn(),
    setTransform: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
  };

  const elementsById = new Map<string, MockElement>();

  const makeEl = (tag: string): MockElement => {
    const props = new Map<string, string>();
    const classes = new Set<string>();
    const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
    const attributes = new Map<string, string>();
    const styleObj = {
      cssText: "",
      cursor: "",
      width: "",
      height: "",
      gridTemplateColumns: "",
      setProperty(k: string, v: string) {
        props.set(k, v);
      },
      getPropertyValue(k: string) {
        return props.get(k) ?? "";
      },
    } as MockElement["style"];

    const el: MockElement = {
      tagName: tag.toUpperCase(),
      className: "",
      id: "",
      textContent: "",
      width: 750,
      height: 1000,
      clientWidth: 375,
      clientHeight: 500,
      parentElement: null,
      children: [],
      style: styleObj,
      classList: {
        add: (...names: string[]) => names.forEach((n) => classes.add(n)),
        remove: (...names: string[]) => names.forEach((n) => classes.delete(n)),
        toggle: (name: string, force?: boolean) => {
          const next = force !== undefined ? force : !classes.has(name);
          if (next) classes.add(name);
          else classes.delete(name);
          return next;
        },
        contains: (name: string) => classes.has(name),
      },
      attributes,
      listeners,
      ownerDocument: doc,
      setAttribute: (k: string, v: string) => {
        attributes.set(k, v);
        if (k === "id") elementsById.set(v, el);
      },
      removeAttribute: (k: string) => {
        attributes.delete(k);
        if (k === "src") el.src = "";
      },
      appendChild: (child: MockElement) => {
        child.parentElement = el;
        el.children.push(child);
        if (child.id) elementsById.set(child.id, child);
        return child;
      },
      removeChild: (child: MockElement) => {
        child.parentElement = null;
        const idx = el.children.indexOf(child);
        if (idx >= 0) el.children.splice(idx, 1);
        return child;
      },
      addEventListener: (type: string, fn: (...args: unknown[]) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (...args: unknown[]) => void) => {
        listeners.get(type)?.delete(fn);
      },
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 375,
        height: 500,
      }),
      getContext: (kind: string) =>
        kind === "2d" && options.withCanvas2d ? ctx2d : null,
    };
    return el;
  };

  const doc: MockDocument = {
    head: null as unknown as MockElement,
    defaultView: {
      devicePixelRatio: 1,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
    getElementById: (id: string) => elementsById.get(id) ?? null,
    createElement: (tag: string) => makeEl(tag),
  };
  doc.head = makeEl("head");
  const container = makeEl("div");

  const snapshot = ActivitySnapshotSchema.parse({
    activityId: "act-ring-toss",
    engineId: "ring-toss",
    title: "庙会套圈圈",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { ...DEFAULT_RING_TOSS_SKIN },
    rules: {
      maxPlaysPerDay: 5,
      rulesText: ["规则"],
    },
    share: {
      title: "庙会套圈圈",
      description: "测试",
      imageUrl: "/assets/saas/cover-ring-toss.jpg",
    },
    prizes: PRIZES,
    engineParams: { tossDurationMs: 1200 },
  });

  return { container, snapshot, strokeStyles };
}

describe("@h5-games/game-ring-toss", () => {
  it("declares heavy lottery tier, validates strict engineParams, and preserves canonical skin slots", () => {
    expect(ringTossManifest.engineId).toBe("ring-toss");
    expect(ringTossManifest.mode).toBe("lottery");
    expect(ringTossManifest.tier).toBe("heavy");
    expect(
      ringTossEngineParamsSchema.safeParse({ tossDurationMs: 1300 }).success,
    ).toBe(true);
    expect(
      ringTossEngineParamsSchema.safeParse({ tossDurationMs: 400 }).success,
    ).toBe(false);
    expect(
      ringTossEngineParamsSchema.safeParse({ tossDurationMs: 1300, extra: 1 })
        .success,
    ).toBe(false);

    const keys = ringTossManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "ringImage",
        "boothAccent",
      ]),
    );
    expect(resolveRingTossSkin({ bgImage: "" }).bgImage).toBe("");
  });

  it("blocks duplicate tosses and paused taps, converges on target pedestal, and allows direct re-toss", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new RingTossController({
        prizes: PRIZES,
        tossDurationMs: 1200,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestToss()).toBe(false);
      controller.setPaused(false);

      expect(controller.requestToss(1)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestToss(0)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-1",
          activityId: "act-ring-toss",
          participantId: "p-1",
          prizeId: "rt-2",
          prizeName: "二等奖 奶茶券",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-milktea.jpg",
          status: "issued",
          redeemCode: "CODE123",
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("rt-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      expect(controller.getState().kind).toBe("tossing");
      expect(controller.requestToss()).toBe(false);

      vi.advanceTimersByTime(1200);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("rt-2"),
      });

      // Direct re-toss from revealed
      expect(controller.requestToss()).toBe(true);
      expect(controller.getState().kind).toBe("requesting");

      // Miss outcome resolves to miss pedestal
      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "rt-miss",
        prizeName: "谢谢参与",
        message: "差点套中",
      });
      expect(resolveRingTossTargetIndex(PRIZES, missOutcome)).toBe(2);
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("rt-miss"),
        outcome: missOutcome,
      });
      controller.reset();
      expect(controller.getState().kind).toBe("idle");
      vi.advanceTimersByTime(2000);
      expect(emitted).toHaveLength(3); // no stray reveal_complete after reset
    } finally {
      vi.useRealTimers();
    }
  });

  it("supports >6 prizes without truncating prize index or pedestal layout", () => {
    const eightPrizes = Array.from({ length: 8 }, (_, idx) =>
      PrizeConfigSchema.parse({
        prizeId: `rt-${idx + 1}`,
        kind: idx === 7 ? "none" : "redeem_code",
        name: `奖品 ${idx + 1}`,
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: idx === 0 ? 30 : 10,
        ...(idx < 7
          ? {
              totalStock: 10,
              instructions: "核销",
              expiresAt: "2028-12-31T23:59:59+08:00",
            }
          : {}),
      }),
    );

    const pedestals = computeRingTossPedestals(eightPrizes);
    expect(pedestals).toHaveLength(8);
    expect(pedestals[6]!.row).toBe(1);
    expect(
      hitTestRingTossPedestal(pedestals, pedestals[6]!.x, pedestals[6]!.y),
    ).toBe(6);

    const outcome7 = DrawOutcomeSchema.parse({
      kind: "win",
      record: {
        recordId: "rec-7",
        activityId: "act-ring-toss",
        participantId: "p-1",
        prizeId: "rt-7",
        prizeName: "奖品 7",
        kind: "redeem_code",
        prizeImageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        status: "issued",
        redeemCode: "CODE7",
        instructions: "核销",
        expiresAt: "2028-12-31T23:59:59+08:00",
        wonAt: "2026-06-01T10:00:00+08:00",
      },
    });
    expect(resolveRingTossTargetIndex(eightPrizes, outcome7)).toBe(6);
    const ctrl = new RingTossController({
      prizes: eightPrizes,
      tossDurationMs: 1000,
      onEmit: () => {},
    });
    ctrl.requestToss(6);
    ctrl.dispatch({
      kind: "reveal_draw",
      prizeId: parsePrizeId("rt-7"),
      outcome: outcome7,
    });
    const st = ctrl.getState();
    expect(st.kind).toBe("tossing");
    if (st.kind === "tossing") {
      expect(st.targetIndex).toBe(6);
    }
    ctrl.destroy();
  });

  it("simulates Matter.js ring trajectory, peg rim collision, win convergence, and miss ricochet", () => {
    const stage = createRingTossPhysicsStage({
      prizes: PRIZES,
      tossDurationMs: 1200,
    });
    try {
      const targetWin = stage.getPedestals()[1]!;
      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-win",
          activityId: "act-ring-toss",
          participantId: "p-1",
          prizeId: "rt-2",
          prizeName: "二等奖 奶茶券",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-milktea.jpg",
          status: "issued",
          redeemCode: "WIN1",
          instructions: "核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      stage.syncControllerState({
        kind: "tossing",
        targetIndex: 1,
        prizeId: parsePrizeId("rt-2"),
        outcome: winOutcome,
      });

      let sawWinPegHit = false;
      let sawSettledWin = false;
      for (let i = 0; i < 80; i += 1) {
        const evs = stage.step(1 / 60);
        if (evs.some((e) => e.kind === "pegHit" && e.outcomeKind === "win")) {
          sawWinPegHit = true;
        }
        if (evs.some((e) => e.kind === "settledWin")) {
          sawSettledWin = true;
          break;
        }
      }
      const winSnap = stage.getSnapshot();
      expect(sawWinPegHit).toBe(true);
      expect(sawSettledWin).toBe(true);
      expect(winSnap.settled).toBe(true);
      expect(winSnap.ringLoopBehindPeg).toBe(true);
      expect(Math.hypot(winSnap.ringX - targetWin.pegX, winSnap.ringY - (targetWin.pegY + 6))).toBeLessThan(8);

      // Miss toss physically strikes the peg collider and bounces away
      const targetMiss = stage.getPedestals()[2]!;
      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "rt-miss",
        prizeName: "谢谢参与",
        message: "差点套中",
      });
      stage.syncControllerState({
        kind: "tossing",
        targetIndex: 2,
        prizeId: parsePrizeId("rt-miss"),
        outcome: missOutcome,
      });

      let sawMissPegHit = false;
      let sawSettledMiss = false;
      for (let i = 0; i < 80; i += 1) {
        const evs = stage.step(1 / 60);
        if (evs.some((e) => e.kind === "pegHit" && e.outcomeKind === "miss")) {
          sawMissPegHit = true;
        }
        if (evs.some((e) => e.kind === "settledMiss")) {
          sawSettledMiss = true;
          break;
        }
      }
      const missSnap = stage.getSnapshot();
      expect(sawMissPegHit).toBe(true);
      expect(sawSettledMiss).toBe(true);
      expect(missSnap.settled).toBe(true);
      expect(missSnap.ringLoopBehindPeg).toBe(false);
      // Bounced off the peg rather than settling centered on it
      expect(Math.hypot(missSnap.ringX - targetMiss.pegX, missSnap.ringY - targetMiss.pegY)).toBeGreaterThan(22);
    } finally {
      stage.destroy();
      stage.destroy(); // idempotent
      expect(stage.step(0.05)).toEqual([]);
    }

    // Verify all 6 pedestals across both rows & min/max tossDurationMs (700ms and 3000ms)
    const sixPrizes = Array.from({ length: 6 }, (_, idx) =>
      PrizeConfigSchema.parse({
        prizeId: `rt6-${idx + 1}`,
        kind: idx === 5 ? "none" : "redeem_code",
        name: `礼盒 ${idx + 1}`,
        imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
        weight: 16,
        ...(idx < 5
          ? {
              totalStock: 10,
              instructions: "核销",
              expiresAt: "2028-12-31T23:59:59+08:00",
            }
          : {}),
      }),
    );
    for (const dur of [700, 1300, 3000]) {
      const s = createRingTossPhysicsStage({ prizes: sixPrizes, tossDurationMs: dur });
      try {
        for (let idx = 0; idx < sixPrizes.length; idx += 1) {
          const target = s.getPedestals()[idx]!;
          const winOut = DrawOutcomeSchema.parse({
            kind: "win",
            record: {
              recordId: `r-${dur}-${idx}`,
              activityId: "act-ring-toss",
              participantId: "p-1",
              prizeId: `rt6-${idx + 1}`,
              prizeName: `礼盒 ${idx + 1}`,
              kind: "redeem_code",
              prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
              status: "issued",
              redeemCode: "CODE66",
              instructions: "核销",
              expiresAt: "2028-12-31T23:59:59+08:00",
              wonAt: "2026-06-01T10:00:00+08:00",
            },
          });
          s.syncControllerState({
            kind: "tossing",
            targetIndex: idx,
            prizeId: parsePrizeId(`rt6-${idx + 1}`),
            outcome: winOut,
          });
          let settled = false;
          const maxSteps = Math.ceil((dur / 1000) * 65);
          for (let step = 0; step < maxSteps; step += 1) {
            const evs = s.step(1 / 60);
            if (evs.some((e) => e.kind === "settledWin")) {
              settled = true;
              break;
            }
          }
          expect(settled).toBe(true);
          expect(s.getSnapshot().pegHitCount).toBeGreaterThanOrEqual(1);
          expect(Math.hypot(s.getSnapshot().ringX - target.pegX, s.getSnapshot().ringY - (target.pegY + 6))).toBeLessThan(8);
        }
      } finally {
        s.destroy();
      }
    }
  });

  it("mounts, applies skin, mutes, and destroys cleanly both with Canvas 2D and with null 2D ctx (jsdom)", () => {
    // 1. jsdom / headless null-ctx safety
    const jsdomHost = createMockDomHost({ withCanvas2d: false });
    const jsdomEvents: GameEvent[] = [];
    const jsdomRuntime = ringTossModule.mount({
      container: jsdomHost.container as unknown as HTMLElement,
      snapshot: jsdomHost.snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => jsdomEvents.push(ev),
    }) as ReturnType<typeof ringTossModule.mount> & {
      start(): void;
      pause(): void;
      resume(): void;
      reset(): void;
      setMuted(m: boolean): void;
      applySkin(next: Readonly<Record<string, string>>): void;
      destroy(): void;
    };

    expect(() =>
      jsdomRuntime.applySkin({
        ...DEFAULT_RING_TOSS_SKIN,
        themePrimary: "#0F766E",
        boothAccent: "#38BDF8",
      }),
    ).not.toThrow();
    jsdomRuntime.setMuted(false);
    jsdomRuntime.setMuted(true);
    jsdomRuntime.start();
    expect(jsdomEvents).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
    jsdomRuntime.destroy();
    expect(jsdomHost.container.children).toHaveLength(0);

    // 2. Full Canvas 2D path updates stroke visuals on applySkin() and cleans up on destroy()
    const canvasHost = createMockDomHost({ withCanvas2d: true });
    const canvasRuntime = ringTossModule.mount({
      container: canvasHost.container as unknown as HTMLElement,
      snapshot: canvasHost.snapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    }) as ReturnType<typeof ringTossModule.mount> & {
      applySkin(next: Readonly<Record<string, string>>): void;
      destroy(): void;
    };

    canvasHost.strokeStyles.length = 0;
    canvasRuntime.applySkin({
      ...DEFAULT_RING_TOSS_SKIN,
      accentColor: "#22D3EE",
      boothAccent: "#F472B6",
    });
    expect(canvasHost.strokeStyles).toContain("#F472B6");
    expect(canvasHost.strokeStyles).toContain("#22D3EE");
    canvasRuntime.destroy();
  });
});
