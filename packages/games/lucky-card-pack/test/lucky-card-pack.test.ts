import { describe, expect, it, vi } from "vitest";
import {
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  luckyCardPackEngineParamsSchema,
  luckyCardPackManifest,
  resolveLuckyCardPackSkin,
} from "../src/manifest.js";
import {
  LuckyCardPackController,
  resolveCardRarity,
} from "../src/controller.js";

const PRIZES = [
  PrizeConfigSchema.parse({
    prizeId: "lcp-1",
    kind: "lead_capture",
    name: "一等奖 限定潮玩手办",
    imageUrl: "/assets/nano-banana/prize-figure.jpg",
    weight: 10,
    totalStock: 5,
    requiredFields: ["name", "phone"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "lcp-2",
    kind: "redeem_code",
    name: "二等奖 VIP月卡",
    imageUrl: "/assets/nano-banana/prize-vip.jpg",
    weight: 30,
    totalStock: 40,
    instructions: "兑换码激活",
    expiresAt: "2028-12-31T23:59:59+08:00",
  }),
  PrizeConfigSchema.parse({
    prizeId: "lcp-miss",
    kind: "none",
    name: "星耀能量纪念卡",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 60,
  }),
];

describe("@h5-games/game-lucky-card-pack", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(luckyCardPackEngineParamsSchema.safeParse({ ripDurationMs: 1200 }).success).toBe(true);
    expect(luckyCardPackEngineParamsSchema.safeParse({ ripDurationMs: 500 }).success).toBe(false);
    expect(luckyCardPackEngineParamsSchema.safeParse({ ripDurationMs: 1200, extra: true }).success).toBe(false);

    const keys = luckyCardPackManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "packImage",
        "foilAccent",
      ]),
    );
    expect(resolveLuckyCardPackSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveLuckyCardPackSkin({}).foilAccent).toBe("#38BDF8");
    expect(resolveLuckyCardPackSkin({}).centerButtonText).toBe("撕开星耀卡包");
  });

  it("handles idle->requesting->ripping->revealed, rarity mapping, pause guard, and re-rip", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new LuckyCardPackController({
        prizes: PRIZES,
        ripDurationMs: 1200,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestRip()).toBe(false);
      controller.setPaused(false);

      expect(controller.requestRip()).toBe(true);
      expect(controller.requestRip()).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const ssrWin = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-lcp-1",
          activityId: "act-lucky-card-pack",
          participantId: "p-1",
          prizeId: "lcp-1",
          prizeName: "一等奖 限定潮玩手办",
          kind: "lead_capture",
          prizeImageUrl: "/assets/nano-banana/prize-figure.jpg",
          status: "pending_lead",
          requiredFields: ["name", "phone"],
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });
      expect(resolveCardRarity(PRIZES, ssrWin)).toBe("SSR");

      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("lcp-1"),
        outcome: ssrWin,
      });
      const ripping = controller.getState();
      expect(ripping.kind).toBe("ripping");
      if (ripping.kind === "ripping") {
        expect(ripping.rarity).toBe("SSR");
        expect(ripping.prizeLabel).toBe("一等奖 限定潮玩手办");
      }
      expect(controller.requestRip()).toBe(false);

      vi.advanceTimersByTime(1200);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("lcp-1"),
      });

      // Re-rip directly from revealed
      expect(controller.requestRip()).toBe(true);
      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "lcp-miss",
        prizeName: "星耀能量纪念卡",
        message: "再来一包",
      });
      expect(resolveCardRarity(PRIZES, missOutcome)).toBe("N");
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("lcp-miss"),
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
