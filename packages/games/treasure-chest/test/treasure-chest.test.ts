import { describe, expect, it, vi } from "vitest";
import {
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  resolveTreasureChestSkin,
  treasureChestEngineParamsSchema,
  treasureChestManifest,
} from "../src/manifest.js";
import {
  CHEST_COUNT,
  resolveTreasureChestTargetIndex,
  TreasureChestController,
} from "../src/controller.js";

const PRIZES = [
  PrizeConfigSchema.parse({
    prizeId: "tc-1",
    kind: "lead_capture",
    name: "一等奖 无线降噪耳机",
    imageUrl: "/assets/nano-banana/prize-earbuds.jpg",
    weight: 10,
    totalStock: 6,
    requiredFields: ["name", "phone", "address"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "tc-2",
    kind: "redeem_code",
    name: "二等奖 电影通兑票",
    imageUrl: "/assets/nano-banana/prize-cinema.jpg",
    weight: 30,
    totalStock: 40,
    instructions: "线上兑换",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "tc-miss",
    kind: "none",
    name: "深海幸运 · 再试一次",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

describe("@h5-games/game-treasure-chest", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(
      treasureChestEngineParamsSchema.safeParse({ openDurationMs: 1250 })
        .success,
    ).toBe(true);
    expect(
      treasureChestEngineParamsSchema.safeParse({ openDurationMs: 500 })
        .success,
    ).toBe(false);
    expect(
      treasureChestEngineParamsSchema.safeParse({ openDurationMs: 3000 })
        .success,
    ).toBe(false);
    expect(
      treasureChestEngineParamsSchema.safeParse({
        openDurationMs: 1250,
        extra: 1,
      }).success,
    ).toBe(false);

    const keys = treasureChestManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "chestClosedImage",
        "chestOpenImage",
        "keyImage",
      ]),
    );
    expect(resolveTreasureChestSkin({ bgImage: "" }).bgImage).toBe("");
    expect(CHEST_COUNT).toBe(3);
  });

  it("guards double clicks and pause, opens target chest, and supports reset and direct re-open", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new TreasureChestController({
        prizes: PRIZES,
        openDurationMs: 1250,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestOpen(0)).toBe(false);
      controller.setPaused(false);

      expect(controller.requestOpen(0)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestOpen(2)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-tc-1",
          activityId: "act-treasure-chest",
          participantId: "p-1",
          prizeId: "tc-2",
          prizeName: "二等奖 电影通兑票",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-cinema.jpg",
          status: "issued",
          redeemCode: "TC2026",
          instructions: "线上兑换",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(resolveTreasureChestTargetIndex(PRIZES, 0, winOutcome)).toBe(1);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("tc-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      expect(controller.getState().kind).toBe("animating");
      expect(controller.requestOpen(1)).toBe(false);

      vi.advanceTimersByTime(1250);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("tc-2"),
      });

      // Re-open directly from revealed
      expect(controller.requestOpen(2)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");

      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "tc-miss",
        prizeName: "深海幸运 · 再试一次",
        message: "下次必中",
      });
      expect(resolveTreasureChestTargetIndex(PRIZES, 2, missOutcome)).toBe(2);
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("tc-miss"),
        outcome: missOutcome,
      });
      controller.reset();
      expect(controller.getState().kind).toBe("idle");
      vi.advanceTimersByTime(2500);
      expect(emitted).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
