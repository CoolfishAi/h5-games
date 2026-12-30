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
  DEFAULT_GOLDEN_EGG_SKIN,
  GoldenEggController,
  goldenEggEngineParamsSchema,
  goldenEggManifest,
  resolveGoldenEggSkin,
} from "../src/index.js";

function makeWinOutcome(prizeId = "prize-1", prizeName = "智能家电礼盒"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-golden-egg"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-giftbox.jpg",
      wonAt: "2026-05-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("EGG-2026-8888"),
      instructions: "到店核销",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

function makeMissOutcome(): DrawOutcome {
  return {
    kind: "miss",
    prizeId: parsePrizeId("prize-miss"),
    prizeName: "再接再厉",
    message: "差一点点，下次一定中",
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("golden-egg manifest and strict engine params", () => {
  it("conforms to GameEngineManifestSchema with canonical and prop skin slots", () => {
    expect(GameEngineManifestSchema.safeParse(goldenEggManifest).success).toBe(true);
    expect(goldenEggManifest.engineId).toBe("golden-egg");
    expect(goldenEggManifest.mode).toBe("lottery");
    expect(goldenEggManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "eggImage",
      "eggCrackedImage",
      "hammerImage",
    ]);

    expect(
      goldenEggEngineParamsSchema.safeParse({ eggCount: 3, crackDurationMs: 1100 })
        .success,
    ).toBe(true);
    expect(
      goldenEggEngineParamsSchema.safeParse({ eggCount: 2 }).success,
    ).toBe(false);
    expect(
      goldenEggEngineParamsSchema.safeParse({ unknownKey: true }).success,
    ).toBe(false);

    const skin = resolveGoldenEggSkin({
      themePrimary: "#dc2626",
      eggImage: "/assets/nano-banana/egg-golden-intact.png",
    });
    expect(skin.themePrimary).toBe("#dc2626");
    expect(skin.eggImage).toBe("/assets/nano-banana/egg-golden-intact.png");
    expect(skin.centerButtonText).toBe(DEFAULT_GOLDEN_EGG_SKIN.centerButtonText);
  });
});

describe("GoldenEggController lifecycle and double-click guard", () => {
  it("swings, cracks, reveals, ignores rapid second clicks while busy, and allows redraw directly after reveal", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new GoldenEggController({
      eggCount: 3,
      crackDurationMs: 900,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.getState()).toEqual({ kind: "idle", eggCount: 3 });

    // Select egg 1
    expect(controller.smashEgg(1)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      eggCount: 3,
      selectedEggIndex: 1,
    });
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid second tap while requesting is ignored
    expect(controller.smashEgg(2)).toBe(false);
    expect(events).toHaveLength(1);

    // Server resolves draw -> enters cracking animation
    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("cracking");

    // Rapid click during cracking is ignored
    expect(controller.smashEgg(0)).toBe(false);

    vi.advanceTimersByTime(899);
    expect(controller.getState().kind).toBe("cracking");

    vi.advanceTimersByTime(1);
    expect(controller.getState()).toEqual({
      kind: "revealed",
      eggCount: 3,
      selectedEggIndex: 1,
      prizeId,
      outcome,
    });
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Redraw directly from revealed (post modal dismiss)
    expect(controller.smashEgg(2)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      eggCount: 3,
      selectedEggIndex: 2,
    });

    // Miss resolution & clean reset
    controller.dispatch({
      kind: "reveal_draw",
      prizeId: parsePrizeId("prize-miss"),
      outcome: makeMissOutcome(),
    });
    vi.runAllTimers();
    expect(controller.getState().kind).toBe("revealed");

    controller.reset();
    expect(controller.getState()).toEqual({ kind: "idle", eggCount: 3 });
  });
});
