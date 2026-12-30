import { describe, expect, it, vi } from "vitest";
import {
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  ringTossEngineParamsSchema,
  ringTossManifest,
  resolveRingTossSkin,
} from "../src/manifest.js";
import {
  RingTossController,
  resolveRingTossTargetIndex,
} from "../src/controller.js";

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

describe("@h5-games/game-ring-toss", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(ringTossEngineParamsSchema.safeParse({ tossDurationMs: 1300 }).success).toBe(
      true,
    );
    expect(ringTossEngineParamsSchema.safeParse({ tossDurationMs: 400 }).success).toBe(
      false,
    );
    expect(
      ringTossEngineParamsSchema.safeParse({ tossDurationMs: 1300, extra: 1 }).success,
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

  it("supports >6 prizes without silently truncating prize index to 0", () => {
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
});
