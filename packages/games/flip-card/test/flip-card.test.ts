import { afterEach, describe, expect, it, vi } from "vitest";
import {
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
  DEFAULT_FLIP_CARD_SKIN,
  FlipCardController,
  flipCardEngineParamsSchema,
  flipCardManifest,
  resolveFlipCardSkin,
} from "../src/index.js";

function makeWinOutcome(prizeId = "prize-1", prizeName = "轻奢香薰礼盒"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-flip-card"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-aroma.jpg",
      wonAt: "2026-05-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("FLIP-2026-9999"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("flip-card manifest and strict engine params", () => {
  it("conforms to GameEngineManifestSchema and validates cardCount 6 or 9 strictly", () => {
    expect(GameEngineManifestSchema.safeParse(flipCardManifest).success).toBe(true);
    expect(flipCardManifest.engineId).toBe("flip-card");
    expect(flipCardManifest.mode).toBe("lottery");
    expect(flipCardManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "cardFrontBg",
      "centerButtonText",
      "bgImage",
      "cardBackImage",
    ]);

    expect(
      flipCardEngineParamsSchema.safeParse({ cardCount: 6, flipDurationMs: 950 })
        .success,
    ).toBe(true);
    expect(
      flipCardEngineParamsSchema.safeParse({ cardCount: 9 }).success,
    ).toBe(true);
    expect(
      flipCardEngineParamsSchema.safeParse({ cardCount: 5 }).success,
    ).toBe(false);
    expect(
      flipCardEngineParamsSchema.safeParse({ extraField: 1 }).success,
    ).toBe(false);

    const skin = resolveFlipCardSkin({
      cardBackImage: "/assets/nano-banana/flip-card-back.jpg",
    });
    expect(skin.cardBackImage).toBe("/assets/nano-banana/flip-card-back.jpg");
    expect(skin.cardFrontBg).toBe(DEFAULT_FLIP_CARD_SKIN.cardFrontBg);
  });
});

describe("FlipCardController lifecycle and double-click guard", () => {
  it("flips chosen card, ignores rapid taps while busy, allows redraw from revealed, and resets cleanly", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new FlipCardController({
      cardCount: 6,
      flipDurationMs: 800,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.getState()).toEqual({ kind: "idle", cardCount: 6 });

    expect(controller.selectCard(2)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      cardCount: 6,
      selectedCardIndex: 2,
    });
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid tap on another card ignored while requesting
    expect(controller.selectCard(4)).toBe(false);
    expect(events).toHaveLength(1);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("flipping");

    // Rapid tap ignored during flip animation
    expect(controller.selectCard(0)).toBe(false);

    vi.advanceTimersByTime(799);
    expect(controller.getState().kind).toBe("flipping");

    vi.advanceTimersByTime(1);
    expect(controller.getState()).toEqual({
      kind: "revealed",
      cardCount: 6,
      selectedCardIndex: 2,
      prizeId,
      outcome,
    });
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Redraw directly from revealed
    expect(controller.selectCard(5)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      cardCount: 6,
      selectedCardIndex: 5,
    });

    controller.reset();
    expect(controller.getState()).toEqual({ kind: "idle", cardCount: 6 });
  });
});
