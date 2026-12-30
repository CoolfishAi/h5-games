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
  DEFAULT_GASHAPON_SKIN,
  GashaponController,
  gashaponEngineParamsSchema,
  gashaponManifest,
  resolveGashaponSkin,
} from "../src/index.js";

function makeWinOutcome(prizeId = "prize-1", prizeName = "限定盲盒手办套装"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-gashapon"),
      participantId: parseParticipantId("guest-1"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/nano-banana/prize-figure.jpg",
      wonAt: "2026-05-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("GASH-2026-7777"),
      instructions: "凭码兑换",
      expiresAt: "2028-12-31T23:59:59+08:00",
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("gashapon manifest and strict engine params", () => {
  it("conforms to GameEngineManifestSchema with machine and capsule slots", () => {
    expect(GameEngineManifestSchema.safeParse(gashaponManifest).success).toBe(true);
    expect(gashaponManifest.engineId).toBe("gashapon");
    expect(gashaponManifest.mode).toBe("lottery");
    expect(gashaponManifest.skinSlots.map((s) => s.key)).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "centerButtonText",
      "bgImage",
      "machineImage",
      "capsuleImage",
    ]);

    expect(
      gashaponEngineParamsSchema.safeParse({ shakeDurationMs: 1500 }).success,
    ).toBe(true);
    expect(
      gashaponEngineParamsSchema.safeParse({ shakeDurationMs: 200 }).success,
    ).toBe(false);
    expect(
      gashaponEngineParamsSchema.safeParse({ bogus: "x" }).success,
    ).toBe(false);

    const skin = resolveGashaponSkin({
      capsuleImage: "/assets/nano-banana/gashapon-capsule.png",
    });
    expect(skin.capsuleImage).toBe("/assets/nano-banana/gashapon-capsule.png");
    expect(skin.centerButtonText).toBe(DEFAULT_GASHAPON_SKIN.centerButtonText);
  });
});

describe("GashaponController lifecycle and double-crank guard", () => {
  it("cranks, dispenses, reveals, ignores rapid cranks while busy, allows redraw from revealed, and resets", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new GashaponController({
      shakeDurationMs: 1200,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.getState()).toEqual({ kind: "idle", spinCount: 0 });

    expect(controller.turnCrank()).toBe(true);
    expect(controller.getState()).toEqual({ kind: "requesting", spinCount: 1 });
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Rapid second crank ignored
    expect(controller.turnCrank()).toBe(false);
    expect(events).toHaveLength(1);

    const outcome = makeWinOutcome();
    const prizeId = parsePrizeId("prize-1");
    expect(controller.dispatch({ kind: "reveal_draw", prizeId, outcome })).toBe(true);
    expect(controller.getState().kind).toBe("dispensing");

    // Ignored during dispensing
    expect(controller.turnCrank()).toBe(false);

    vi.advanceTimersByTime(1199);
    expect(controller.getState().kind).toBe("dispensing");

    vi.advanceTimersByTime(1);
    expect(controller.getState()).toEqual({
      kind: "revealed",
      spinCount: 1,
      prizeId,
      outcome,
    });
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);

    // Direct redraw after reveal
    expect(controller.turnCrank()).toBe(true);
    expect(controller.getState()).toEqual({ kind: "requesting", spinCount: 2 });

    controller.reset();
    expect(controller.getState()).toEqual({ kind: "idle", spinCount: 2 });
  });
});
