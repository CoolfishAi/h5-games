import { describe, expect, it, vi } from "vitest";
import {
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  lanternRiddleEngineParamsSchema,
  lanternRiddleManifest,
  resolveLanternRiddleSkin,
} from "../src/manifest.js";
import {
  LANTERN_FEEDBACK_TEXT,
  LanternRiddleController,
  resolveLanternRiddlePrizeIndex,
} from "../src/controller.js";

const PRIZES = [
  PrizeConfigSchema.parse({
    prizeId: "lr-1",
    kind: "lead_capture",
    name: "一等奖 宫灯茶礼",
    imageUrl: "/assets/nano-banana/prize-giftbox.jpg",
    weight: 10,
    totalStock: 5,
    requiredFields: ["name", "phone"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "lr-2",
    kind: "redeem_code",
    name: "二等奖 暖冬奶茶券",
    imageUrl: "/assets/nano-banana/prize-milktea.jpg",
    weight: 30,
    totalStock: 50,
    instructions: "到店核销",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "lr-miss",
    kind: "none",
    name: "猜谜助兴 · 下次必中",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

describe("@h5-games/game-lantern-riddle", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(
      lanternRiddleEngineParamsSchema.safeParse({ revealDurationMs: 1100 })
        .success,
    ).toBe(true);
    expect(
      lanternRiddleEngineParamsSchema.safeParse({ revealDurationMs: 400 })
        .success,
    ).toBe(false);
    expect(
      lanternRiddleEngineParamsSchema.safeParse({
        revealDurationMs: 1100,
        extra: 1,
      }).success,
    ).toBe(false);

    const keys = lanternRiddleManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "lanternImage",
        "glowColor",
      ]),
    );
    expect(resolveLanternRiddleSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveLanternRiddleSkin({}).centerButtonText).toBe("点灯揭晓好礼");
    expect(resolveLanternRiddleSkin({}).glowColor).toBe("#FDE047");
  });

  it("blocks duplicate taps and paused clicks, emits feedback on reveal, and supports direct re-draw", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new LanternRiddleController({
        prizes: PRIZES,
        revealDurationMs: 1100,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestReveal(0)).toBe(false);
      controller.setPaused(false);

      expect(controller.requestReveal(1)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestReveal(2)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-1",
          activityId: "act-lantern-riddle",
          participantId: "p-1",
          prizeId: "lr-2",
          prizeName: "二等奖 暖冬奶茶券",
          kind: "redeem_code",
          prizeImageUrl: "/assets/nano-banana/prize-milktea.jpg",
          status: "issued",
          redeemCode: "LR-CODE",
          instructions: "到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(resolveLanternRiddlePrizeIndex(PRIZES, winOutcome)).toBe(1);
      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("lr-2"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      expect(controller.getState().kind).toBe("animating");
      expect(controller.requestReveal(0)).toBe(false);

      vi.advanceTimersByTime(1100);
      const revealed = controller.getState();
      expect(revealed.kind).toBe("revealed");
      if (revealed.kind === "revealed") {
        expect(revealed.feedbackText).toBe(LANTERN_FEEDBACK_TEXT);
      }
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("lr-2"),
      });

      // Direct re-draw from revealed advances riddle
      expect(controller.requestReveal(0)).toBe(true);
      const req2 = controller.getState();
      expect(req2.kind).toBe("requesting");
      expect(req2.riddleIndex).toBe(1);

      // Reset clears pending timer
      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "lr-miss",
        prizeName: "猜谜助兴 · 下次必中",
        message: "再猜一题",
      });
      expect(resolveLanternRiddlePrizeIndex(PRIZES, missOutcome)).toBe(2);
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("lr-miss"),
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
