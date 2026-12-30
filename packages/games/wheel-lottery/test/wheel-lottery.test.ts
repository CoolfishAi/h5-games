import { describe, expect, it } from "vitest";
import {
  parseActivityId,
  parseParticipantId,
  parsePrizeId,
  parsePrizeRecordId,
  parseRedeemCode,
  type DrawOutcome,
  type GameEvent,
  type PrizeConfig,
} from "@h5-games/contract";
import {
  TWO_PI,
  WheelLotteryController,
  computeTargetWheelAngle,
  findPrizeSectorIndex,
  getSectorIndexAtPointer,
  resolveWheelSkin,
  wheelLotteryManifest,
} from "../src/index.js";

const SAMPLE_PRIZES: readonly PrizeConfig[] = [
  {
    kind: "none",
    prizeId: parsePrizeId("prize-thanks"),
    name: "谢谢参与",
    imageUrl: "/assets/thanks.png",
    weight: 40,
  },
  {
    kind: "redeem_code",
    prizeId: parsePrizeId("prize-coffee"),
    name: "美式咖啡券",
    imageUrl: "/assets/coffee.png",
    weight: 30,
    totalStock: 50,
    instructions: "到店出示核销",
    expiresAt: "2026-12-31T23:59:59.000Z",
  },
  {
    kind: "lead_capture",
    prizeId: parsePrizeId("prize-gift"),
    name: "定制礼盒",
    imageUrl: "/assets/gift.png",
    weight: 10,
    totalStock: 5,
    requiredFields: ["name", "phone", "address"],
  },
  {
    kind: "redeem_code",
    prizeId: parsePrizeId("prize-voucher"),
    name: "50元满减券",
    imageUrl: "/assets/voucher.png",
    weight: 20,
    totalStock: 100,
    instructions: "线上线下通用",
    expiresAt: "2026-12-31T23:59:59.000Z",
  },
];

function makeWinOutcome(prizeId: string): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId("rec-1"),
      activityId: parseActivityId("act-spring-wheel"),
      participantId: parseParticipantId("guest-1001"),
      prizeId: parsePrizeId(prizeId),
      prizeName: "美式咖啡券",
      prizeImageUrl: "/assets/coffee.png",
      wonAt: "2026-05-01T10:00:00.000Z",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("CF-8899-ABCD"),
      instructions: "到店出示核销",
      expiresAt: "2026-12-31T23:59:59.000Z",
    },
  };
}

describe("wheel-lottery manifest and skin resolution", () => {
  it("declares expected engine manifest and all required skin slots", () => {
    expect(wheelLotteryManifest.engineId).toBe("wheel-lottery");
    expect(wheelLotteryManifest.mode).toBe("lottery");
    expect(wheelLotteryManifest.logicalWidth).toBe(750);
    expect(wheelLotteryManifest.logicalHeight).toBe(750);

    const slotKeys = wheelLotteryManifest.skinSlots.map((slot) => slot.key);
    expect(slotKeys).toEqual([
      "themePrimary",
      "accentColor",
      "themeBgTop",
      "themeBgBottom",
      "rimColor",
      "pointerColor",
      "centerButtonText",
      "bgImage",
    ]);

    const resolved = resolveWheelSkin({
      themePrimary: "#1D4ED8",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
      centerButtonText: "马上赢礼",
    });
    expect(resolved.themePrimary).toBe("#1D4ED8");
    expect(resolved.themeBgTop).toBe("#1E1B4B");
    expect(resolved.themeBgBottom).toBe("#090D1F");
    expect(resolved.centerButtonText).toBe("马上赢礼");
    expect(resolved.accentColor).toBe("#FFD166");

    // Legacy skin alias keys are no longer honored and fall back to defaults
    const ignoringLegacyAliases = resolveWheelSkin({
      primaryColor: "#111111",
      themeSecondary: "#222222",
      buttonLabel: "旧文案",
    });
    expect(ignoringLegacyAliases.themePrimary).toBe("#E63946");
    expect(ignoringLegacyAliases.accentColor).toBe("#FFD166");
    expect(ignoringLegacyAliases.centerButtonText).toBe("立即抽奖");
    expect(ignoringLegacyAliases.bgImage).toBe("");
  });
});

describe("computeTargetWheelAngle", () => {
  it("lands deterministically under the 12 o'clock pointer for every sector and arbitrary starting angles", () => {
    const startAngles = [0, 0.37, Math.PI, 4.91, 18.4, -2.15];

    for (const sectorCount of [4, 6, 8, 12]) {
      for (const currentAngleRad of startAngles) {
        for (let sectorIndex = 0; sectorIndex < sectorCount; sectorIndex += 1) {
          const extraFullTurns = 5;
          const target = computeTargetWheelAngle({
            currentAngleRad,
            sectorIndex,
            sectorCount,
            extraFullTurns,
          });

          expect(target).toBeGreaterThanOrEqual(
            currentAngleRad + extraFullTurns * TWO_PI,
          );
          expect(target).toBeLessThan(
            currentAngleRad + (extraFullTurns + 1) * TWO_PI,
          );
          expect(getSectorIndexAtPointer(target, sectorCount)).toBe(sectorIndex);
        }
      }
    }
  });

  it("rejects out-of-range sector indices and invalid counts", () => {
    expect(() =>
      computeTargetWheelAngle({
        currentAngleRad: 0,
        sectorIndex: 6,
        sectorCount: 6,
        extraFullTurns: 4,
      }),
    ).toThrow(RangeError);

    expect(() =>
      computeTargetWheelAngle({
        currentAngleRad: 0,
        sectorIndex: 0,
        sectorCount: 0,
        extraFullTurns: 4,
      }),
    ).toThrow(RangeError);
  });

  it("maps prizeId to matching sector and falls back to none sector on miss", () => {
    expect(findPrizeSectorIndex(SAMPLE_PRIZES, parsePrizeId("prize-gift"))).toBe(
      2,
    );
    expect(findPrizeSectorIndex(SAMPLE_PRIZES, null)).toBe(0);
    expect(
      findPrizeSectorIndex(SAMPLE_PRIZES, parsePrizeId("non-existent")),
    ).toBe(0);
  });
});

describe("WheelLotteryController state guards and reveal lifecycle", () => {
  it("blocks duplicate draw requests while awaiting draw or spinning, then lands on exact prize sector and emits reveal_complete", () => {
    const events: GameEvent[] = [];
    const playedSfx: string[] = [];

    const controller = new WheelLotteryController({
      prizes: SAMPLE_PRIZES,
      spinDurationSec: 3.2,
      extraFullTurns: 5,
      onEmit: (event) => events.push(event),
      onPlaySfx: (effect) => playedSfx.push(effect),
    });

    // First draw request succeeds and emits draw_request
    expect(controller.requestDraw()).toBe(true);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Double-click while awaiting server response is ignored
    expect(controller.requestDraw()).toBe(false);
    expect(events).toHaveLength(1);

    // Server resolves prize-voucher (index 3)
    const targetPrizeId = parsePrizeId("prize-voucher");
    const outcome = makeWinOutcome("prize-voucher");
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: targetPrizeId,
        outcome,
      }),
    ).toBe(true);
    expect(controller.getState().kind).toBe("spinning");

    // Double-click and duplicate reveal commands during spin are ignored
    expect(controller.requestDraw()).toBe(false);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("prize-coffee"),
        outcome,
      }),
    ).toBe(false);

    // Simulate 60fps steps over 3.2s
    for (let i = 0; i < 195; i += 1) {
      controller.step(1 / 60);
    }

    const finalState = controller.getState();
    expect(finalState.kind).toBe("idle");
    expect(getSectorIndexAtPointer(finalState.angleRad, SAMPLE_PRIZES.length)).toBe(
      3,
    );
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId: targetPrizeId },
    ]);
    expect(playedSfx.filter((s) => s === "tick").length).toBeGreaterThan(10);
    expect(playedSfx[playedSfx.length - 1]).toBe("win");
  });

  it("plays lose SFX on miss and supports reset() recovery from awaiting_draw", () => {
    const events: GameEvent[] = [];
    const playedSfx: string[] = [];

    const controller = new WheelLotteryController({
      prizes: SAMPLE_PRIZES,
      spinDurationSec: 1.0,
      extraFullTurns: 2,
      onEmit: (event) => events.push(event),
      onPlaySfx: (effect) => playedSfx.push(effect),
    });

    expect(controller.requestDraw()).toBe(true);
    expect(controller.getState().kind).toBe("awaiting_draw");

    // Reset recovers cleanly if API call fails
    controller.reset();
    expect(controller.getState().kind).toBe("idle");
    expect(controller.requestDraw()).toBe(true);

    controller.dispatch({
      kind: "reveal_draw",
      prizeId: null,
      outcome: {
        kind: "miss",
        prizeId: null,
        prizeName: "谢谢参与",
        message: "差一点点，下次一定中",
      },
    });

    for (let i = 0; i < 65; i += 1) {
      controller.step(1 / 60);
    }

    expect(controller.getState().kind).toBe("idle");
    expect(
      getSectorIndexAtPointer(
        controller.getState().angleRad,
        SAMPLE_PRIZES.length,
      ),
    ).toBe(0);
    expect(playedSfx[playedSfx.length - 1]).toBe("lose");
    expect(events[events.length - 1]).toEqual({
      kind: "reveal_complete",
      prizeId: null,
    });
  });
});
