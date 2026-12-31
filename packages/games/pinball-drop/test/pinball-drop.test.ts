import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  type GameEvent,
} from "@h5-games/contract";
import {
  pinballDropEngineParamsSchema,
  pinballDropManifest,
  resolvePinballDropSkin,
} from "../src/manifest.js";
import {
  createPinballDropSimulation,
  type PinballPrizeSlot,
} from "../src/simulation.js";
import {
  pinballDropModule,
  resolvePinballBackdropMode,
  shouldAcceptPinballLaunchTrigger,
  shouldAssignPinballRelativePosition,
} from "../src/index.js";

const SAMPLE_PRIZES: readonly PinballPrizeSlot[] = [
  { prizeId: "p-top", label: "一等奖 蓝牙耳机", isMiss: false },
  { prizeId: "p-coffee", label: "二等奖 咖啡券", isMiss: false },
  { prizeId: "p-voucher", label: "三等奖 代金券", isMiss: false },
  { prizeId: "p-miss-1", label: "谢谢参与", isMiss: true },
  { prizeId: "p-vip", label: "四等奖 VIP卡", isMiss: false },
  { prizeId: "p-miss-2", label: "下次好运", isMiss: true },
];

describe("@h5-games/game-pinball-drop", () => {
  it("validates strict engine params and canonical skin slots", () => {
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 2200,
        pegRows: 6,
      }).success,
    ).toBe(true);
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 500,
        pegRows: 6,
      }).success,
    ).toBe(false);
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 2200,
        pegRows: 10,
      }).success,
    ).toBe(false);
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 2200,
        pegRows: 6,
        extraKey: true,
      }).success,
    ).toBe(false);

    expect(pinballDropManifest.tier).toBe("heavy");
    const slotKeys = pinballDropManifest.skinSlots.map((s) => s.key);
    expect(slotKeys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "ballImage",
        "pegColor",
      ]),
    );
    expect(resolvePinballBackdropMode(resolvePinballDropSkin({ bgImage: "" }))).toBe(
      "gradient",
    );
    expect(
      resolvePinballBackdropMode(
        resolvePinballDropSkin({ bgImage: "/assets/nano-banana/pinball-drop-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
  });

  it("guards double clicks, paused state, and editable targets while allowing direct re-launch from revealed", () => {
    const sim = createPinballDropSimulation({
      prizes: SAMPLE_PRIZES,
      dropDurationMs: 2000,
      pegRows: 6,
    });

    expect(sim.getSnapshot().phase).toBe("idle");
    sim.setPaused(true);
    expect(sim.requestLaunch()).toBe(false);
    expect(shouldAcceptPinballLaunchTrigger("idle", true)).toBe(false);
    expect(
      shouldAcceptPinballLaunchTrigger("idle", false, { tagName: "INPUT" }),
    ).toBe(false);
    expect(
      shouldAcceptPinballLaunchTrigger("idle", false, { isContentEditable: true }),
    ).toBe(false);
    expect(
      shouldAcceptPinballLaunchTrigger("idle", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptPinballLaunchTrigger("idle", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptPinballLaunchTrigger("idle", false, {
        tagName: "DIV",
        getAttribute: (name: string) => (name === "role" ? "button" : null),
      }),
    ).toBe(false);
    expect(shouldAssignPinballRelativePosition("static")).toBe(true);
    expect(shouldAssignPinballRelativePosition("absolute")).toBe(false);

    sim.setPaused(false);
    expect(sim.requestLaunch()).toBe(true);
    expect(sim.getSnapshot().phase).toBe("requesting");
    expect(sim.requestLaunch()).toBe(false);

    expect(sim.beginDrop("p-coffee", "win")).toBe(true);
    expect(sim.getSnapshot().phase).toBe("animating");
    expect(sim.requestLaunch()).toBe(false);

    const events = sim.step(2100);
    expect(events.filter((e) => e.kind === "peg_hit").length).toBeGreaterThanOrEqual(2);
    expect(events[events.length - 1]).toEqual({
      kind: "reveal_complete",
      prizeId: "p-coffee",
    });
    expect(sim.getSnapshot().phase).toBe("revealed");

    // Direct re-launch from revealed
    expect(sim.requestLaunch()).toBe(true);
    expect(sim.getSnapshot().phase).toBe("requesting");
    sim.destroy();
  });

  it("converges deterministically into exact target prize pocket for every prize and miss outcome", () => {
    for (const prize of SAMPLE_PRIZES) {
      const sim = createPinballDropSimulation({
        prizes: SAMPLE_PRIZES,
        dropDurationMs: 1800,
        pegRows: 6,
      });
      expect(sim.requestLaunch()).toBe(true);
      const outcome = prize.isMiss ? "miss" : "win";
      expect(sim.beginDrop(prize.prizeId, outcome)).toBe(true);

      const snapStart = sim.getSnapshot();
      expect(snapStart.waypoints.length).toBeGreaterThanOrEqual(8);
      const pocket = snapStart.pockets[snapStart.targetPocketIndex];
      expect(pocket).toBeDefined();
      expect(pocket?.prizeId).toBe(prize.prizeId);

      // Step in 50ms slices to simulate real animation
      let completedPrizeId: string | null = null;
      let pegHits = 0;
      for (let t = 0; t < 40; t += 1) {
        const evs = sim.step(50);
        for (const ev of evs) {
          if (ev.kind === "peg_hit") {
            pegHits += 1;
          } else if (ev.kind === "reveal_complete") {
            completedPrizeId = ev.prizeId;
          }
        }
      }
      expect(pegHits).toBeGreaterThanOrEqual(2);
      expect(completedPrizeId).toBe(prize.prizeId);
      const finalSnap = sim.getSnapshot();
      expect(finalSnap.phase).toBe("revealed");
      expect(finalSnap.ballX).toBeGreaterThanOrEqual(pocket!.x);
      expect(finalSnap.ballX).toBeLessThanOrEqual(pocket!.x + pocket!.width);
      sim.destroy();
    }
  });

  it("cancels active drop on reset and uses drawRoundedRectPath instead of ctx.roundRect", () => {
    const sim = createPinballDropSimulation({
      prizes: SAMPLE_PRIZES,
      dropDurationMs: 2200,
      pegRows: 6,
    });
    sim.requestLaunch();
    sim.beginDrop("p-top", "win");
    sim.step(500);
    sim.reset();
    expect(sim.getSnapshot().phase).toBe("idle");
    expect(sim.step(3000)).toEqual([]);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("emits draw_request when host page triggers runtime.start() (lottery-draw-btn)", async () => {
    const stubCanvas = {
      style: {} as Record<string, string>,
      width: 0,
      height: 0,
      parentElement: null as unknown,
      setAttribute: () => {},
      getContext: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const stubContainer = {
      style: { position: "relative" },
      textContent: "",
      ownerDocument: {
        defaultView: null,
        createElement: () => stubCanvas,
      },
      appendChild: (el: typeof stubCanvas) => {
        el.parentElement = stubContainer;
      },
      removeChild: (el: typeof stubCanvas) => {
        el.parentElement = null;
      },
      getBoundingClientRect: () => ({ width: 340, height: 450 }),
    };

    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-pinball-drop",
      engineId: "pinball-drop",
      title: "幸运弹珠台",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#7C3AED" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "弹珠台",
        description: "描述",
        imageUrl: "/assets/saas/cover-pinball-drop.jpg",
      },
      prizes: [
        {
          prizeId: "p-1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 100,
        },
      ],
      engineParams: { dropDurationMs: 2200, pegRows: 6 },
    });

    const runtime = await pinballDropModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });

    try {
      runtime.start();
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
    } finally {
      runtime.destroy();
    }
  });

  it("supports >6 prizes without silent truncation and ignores overlapping reveal_draw prizeId overwrite", async () => {
    const eightPrizes: PinballPrizeSlot[] = Array.from({ length: 8 }, (_, idx) => ({
      prizeId: `p-${idx + 1}`,
      label: `奖品 ${idx + 1}`,
      isMiss: idx === 7,
    }));
    const sim = createPinballDropSimulation({
      prizes: eightPrizes,
      dropDurationMs: 1800,
      pegRows: 6,
    });
    expect(sim.getSnapshot().pockets).toHaveLength(8);
    expect(sim.requestLaunch()).toBe(true);
    expect(sim.beginDrop("p-8", "miss")).toBe(true);
    expect(sim.getSnapshot().targetPocketIndex).toBe(7);

    // Runtime overlapping reveal_draw must NOT overwrite pendingPrizeId when beginDrop returns false
    vi.useFakeTimers();
    const stubCanvas = {
      style: {} as Record<string, string>,
      width: 0,
      height: 0,
      parentElement: null as unknown,
      setAttribute: () => {},
      getContext: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const stubContainer = {
      style: { position: "relative" },
      textContent: "",
      ownerDocument: {
        defaultView: null,
        createElement: () => stubCanvas,
      },
      appendChild: (el: typeof stubCanvas) => {
        el.parentElement = stubContainer;
      },
      removeChild: (el: typeof stubCanvas) => {
        el.parentElement = null;
      },
      getBoundingClientRect: () => ({ width: 340, height: 450 }),
    };
    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-pinball-drop",
      engineId: "pinball-drop",
      title: "幸运弹珠台",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#7C3AED" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "弹珠台",
        description: "描述",
        imageUrl: "/assets/saas/cover-pinball-drop.jpg",
      },
      prizes: [
        {
          prizeId: "p-1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 50,
        },
        {
          prizeId: "p-2",
          kind: "none",
          name: "再接再厉",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 50,
        },
      ],
      engineParams: { dropDurationMs: 1200, pegRows: 5 },
    });
    const runtime = await pinballDropModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });
    try {
      const outcome1 = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "p-1",
        prizeName: "谢谢参与",
        message: "未中奖",
      });
      const outcome2 = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "p-2",
        prizeName: "再接再厉",
        message: "未中奖",
      });
      runtime.start();
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("p-1"),
        outcome: outcome1,
      });
      // Overlapping duplicate reveal_draw while animating -> must be ignored
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("p-2"),
        outcome: outcome2,
      });
      vi.advanceTimersByTime(2000);
      const complete = emitted.find((e) => e.kind === "reveal_complete");
      expect(complete).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("p-1"),
      });
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }
  });

  it("preserves explicit pause across reveal_draw and overlapping commands until resume()", async () => {
    vi.useFakeTimers();
    const stubCanvas = {
      style: {} as Record<string, string>,
      width: 0,
      height: 0,
      parentElement: null as unknown,
      setAttribute: () => {},
      getContext: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const stubContainer = {
      style: { position: "relative" },
      textContent: "",
      ownerDocument: {
        defaultView: null,
        createElement: () => stubCanvas,
      },
      appendChild: (el: typeof stubCanvas) => {
        el.parentElement = stubContainer;
      },
      removeChild: (el: typeof stubCanvas) => {
        el.parentElement = null;
      },
      getBoundingClientRect: () => ({ width: 340, height: 450 }),
    };
    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-pinball-drop",
      engineId: "pinball-drop",
      title: "幸运弹珠台",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#7C3AED" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "弹珠台",
        description: "描述",
        imageUrl: "/assets/saas/cover-pinball-drop.jpg",
      },
      prizes: [
        {
          prizeId: "p-1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 50,
        },
        {
          prizeId: "p-2",
          kind: "none",
          name: "再接再厉",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 50,
        },
      ],
      engineParams: { dropDurationMs: 1200, pegRows: 5 },
    });
    const runtime = await pinballDropModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });
    try {
      const outcome1 = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "p-1",
        prizeName: "谢谢参与",
        message: "未中奖",
      });
      const outcome2 = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "p-2",
        prizeName: "再接再厉",
        message: "未中奖",
      });
      runtime.start();
      runtime.pause();
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("p-1"),
        outcome: outcome1,
      });
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("p-2"),
        outcome: outcome2,
      });
      vi.advanceTimersByTime(2500);
      expect(emitted.some((e) => e.kind === "reveal_complete")).toBe(false);

      runtime.resume();
      vi.advanceTimersByTime(2000);
      expect(emitted.find((e) => e.kind === "reveal_complete")).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("p-1"),
      });
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }
  });

  it("routes sold-out null-prizeId misses into a dedicated miss pocket and converges smoothly at 1200ms / 8 rows", () => {
    const winOnlyPrizes = SAMPLE_PRIZES.filter((p) => !p.isMiss);
    const soldOutSim = createPinballDropSimulation({
      prizes: winOnlyPrizes,
      dropDurationMs: 1200,
      pegRows: 8,
    });
    try {
      expect(soldOutSim.requestLaunch()).toBe(true);
      expect(soldOutSim.beginDrop(null, "miss")).toBe(true);
      const startSnap = soldOutSim.getSnapshot();
      const target = startSnap.pockets[startSnap.targetPocketIndex];
      expect(target).toBeDefined();
      expect(target?.isMiss).toBe(true);

      let prevX = startSnap.ballX;
      let prevY = startSnap.ballY;
      let maxStepJump = 0;
      for (let i = 0; i < 80; i += 1) {
        soldOutSim.step(1000 / 60);
        const snap = soldOutSim.getSnapshot();
        const jump = Math.hypot(snap.ballX - prevX, snap.ballY - prevY);
        if (jump > maxStepJump) maxStepJump = jump;
        prevX = snap.ballX;
        prevY = snap.ballY;
        if (snap.phase === "revealed") break;
      }
      const endSnap = soldOutSim.getSnapshot();
      expect(endSnap.phase).toBe("revealed");
      expect(maxStepJump).toBeLessThan(32);
      expect(endSnap.ballX).toBeGreaterThanOrEqual(target!.x);
      expect(endSnap.ballX).toBeLessThanOrEqual(target!.x + target!.width);
    } finally {
      soldOutSim.destroy();
    }

    // Even with 75 or 600 win-only prizes, pockets stay strictly inside [86, 664] with positive width
    for (const prizeCount of [75, 600]) {
      const manyPrizes: PinballPrizeSlot[] = Array.from(
        { length: prizeCount },
        (_, i) => ({
          prizeId: `many-${i}`,
          label: `奖${i}`,
          isMiss: false,
        }),
      );
      const manySim = createPinballDropSimulation({
        prizes: manyPrizes,
        dropDurationMs: 1200,
        pegRows: 6,
      });
      try {
        expect(manySim.requestLaunch()).toBe(true);
        expect(manySim.beginDrop(null, "miss")).toBe(true);
        manySim.step(1300);
        const snap = manySim.getSnapshot();
        const target = snap.pockets[snap.targetPocketIndex];
        expect(target?.isMiss).toBe(true);
        expect(target!.width).toBeGreaterThan(0);
        expect(target!.x + target!.width).toBeLessThanOrEqual(664.001);
        expect(snap.ballX).toBeGreaterThanOrEqual(target!.x);
        expect(snap.ballX).toBeLessThanOrEqual(target!.x + target!.width);
      } finally {
        manySim.destroy();
      }
    }
  });
});
