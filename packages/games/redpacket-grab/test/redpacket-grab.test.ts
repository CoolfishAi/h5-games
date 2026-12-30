import { describe, expect, it, vi } from "vitest";
import {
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
});
