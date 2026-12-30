import { describe, expect, it, vi } from "vitest";
import {
  DrawOutcomeSchema,
  parsePrizeId,
  PrizeConfigSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  resolveWishTreeSkin,
  wishTreeEngineParamsSchema,
  wishTreeManifest,
} from "../src/manifest.js";
import {
  WISH_RIBBON_COUNT,
  WishTreeController,
  resolveWishPrizeDisplay,
} from "../src/controller.js";

const PRIZES = [
  PrizeConfigSchema.parse({
    prizeId: "wt-1",
    kind: "lead_capture",
    name: "一等奖 樱花香薰礼盒",
    imageUrl: "/assets/nano-banana/prize-aroma.jpg",
    weight: 10,
    totalStock: 8,
    requiredFields: ["name", "phone"],
  }),
  PrizeConfigSchema.parse({
    prizeId: "wt-miss",
    kind: "none",
    name: "平安福气签",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 90,
  }),
];

describe("@h5-games/game-wish-tree", () => {
  it("validates strict engineParams and canonical skin slots", () => {
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 1200 }).success).toBe(true);
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 500 }).success).toBe(false);
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 3000 }).success).toBe(false);
    expect(wishTreeEngineParamsSchema.safeParse({ unfurlDurationMs: 1200, extra: 1 }).success).toBe(false);

    expect(WISH_RIBBON_COUNT).toBe(8);
    const keys = wishTreeManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "ribbonImage",
        "petalColor",
      ]),
    );
    expect(resolveWishTreeSkin({ bgImage: "" }).bgImage).toBe("");
    expect(resolveWishTreeSkin({}).centerButtonText).toBe("摇落祈福签");
    expect(resolveWishTreeSkin({}).petalColor).toBe("#F9A8D4");
  });

  it("enforces idle->requesting->unfurling->revealed, double-click guard, and exact prize reveal", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = new WishTreeController({
        prizes: PRIZES,
        unfurlDurationMs: 1200,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.setPaused(true);
      expect(controller.requestWish(2)).toBe(false);
      controller.setPaused(false);

      expect(controller.requestWish(5)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");
      expect(controller.requestWish(1)).toBe(false);
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          recordId: "rec-wt-1",
          activityId: "act-wish-tree",
          participantId: "p-1",
          prizeId: "wt-1",
          prizeName: "一等奖 樱花香薰礼盒",
          kind: "lead_capture",
          prizeImageUrl: "/assets/nano-banana/prize-aroma.jpg",
          status: "pending_lead",
          requiredFields: ["name", "phone"],
          wonAt: "2026-06-01T10:00:00+08:00",
        },
      });

      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: parsePrizeId("wt-1"),
          outcome: winOutcome,
        }),
      ).toBe(true);
      const unfurling = controller.getState();
      expect(unfurling.kind).toBe("unfurling");
      if (unfurling.kind === "unfurling") {
        expect(unfurling.prizeLabel).toBe("一等奖 樱花香薰礼盒");
      }
      expect(controller.requestWish(0)).toBe(false);

      vi.advanceTimersByTime(1200);
      expect(controller.getState().kind).toBe("revealed");
      expect(emitted[1]).toEqual({
        kind: "reveal_complete",
        prizeId: parsePrizeId("wt-1"),
      });

      // Direct re-draw from revealed
      expect(controller.requestWish(7)).toBe(true);
      expect(controller.getState().kind).toBe("requesting");

      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "wt-miss",
        prizeName: "平安福气签",
        message: "福气积攒中",
      });
      expect(resolveWishPrizeDisplay(PRIZES, missOutcome).label).toBe("平安福气签");

      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("wt-miss"),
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
