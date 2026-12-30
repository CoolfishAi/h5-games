import { afterEach, describe, expect, it, vi } from "vitest";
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
  CapsuleVendingController,
  DEFAULT_CAPSULE_VENDING_SKIN,
  VENDING_CHANNELS,
  capsuleVendingManifest,
  engineParamsSchema,
  resolveCapsuleVendingSkin,
} from "../src/index.js";

const PRIZES: readonly PrizeConfig[] = [
  {
    kind: "none",
    prizeId: parsePrizeId("cv-miss-1"),
    name: "补货彩蛋 · 再抽一盒",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 50,
  },
  {
    kind: "redeem_code",
    prizeId: parsePrizeId("cv-win-1"),
    name: "50元代金券",
    imageUrl: "/assets/nano-banana/prize-voucher.jpg",
    weight: 50,
    totalStock: 10,
    instructions: "结算页输入券码立减",
    expiresAt: "2028-12-31T23:59:59+08:00",
  },
];

const WIN: DrawOutcome = {
  kind: "win",
  record: {
    recordId: parsePrizeRecordId("rec-cv-1"),
    activityId: parseActivityId("act-capsule-vending"),
    participantId: parseParticipantId("guest-cv-1"),
    prizeId: parsePrizeId("cv-win-1"),
    prizeName: "50元代金券",
    prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z",
    status: "issued",
    kind: "redeem_code",
    redeemCode: parseRedeemCode("CF-2026-CV01"),
    instructions: "结算页输入券码立减",
    expiresAt: "2028-12-31T23:59:59.000Z",
  },
};

afterEach(() => vi.useRealTimers());

describe("capsule-vending engine", () => {
  it("declares canonical lottery manifest, strict params schema, and resolves skins", () => {
    expect(capsuleVendingManifest.engineId).toBe("capsule-vending");
    expect(capsuleVendingManifest.mode).toBe("lottery");
    expect(VENDING_CHANNELS).toEqual(["A1", "A2", "A3", "B1", "B2", "B3"]);
    expect(engineParamsSchema.safeParse({ drawDurationMs: 1400 }).success).toBe(true);
    expect(engineParamsSchema.safeParse({ drawDurationMs: 4000 }).success).toBe(false);
    expect(engineParamsSchema.safeParse({ unknown: true }).success).toBe(false);

    const resolved = resolveCapsuleVendingSkin({
      themePrimary: "#DB2777",
      accentColor: "#06B6D4",
      centerButtonText: "拆限定盲盒",
    });
    expect(resolved.themePrimary).toBe("#DB2777");
    expect(resolved.accentColor).toBe("#06B6D4");
    expect(resolved.centerButtonText).toBe("拆限定盲盒");
    expect(resolved.machineImage).toBe(DEFAULT_CAPSULE_VENDING_SKIN.machineImage);
  });

  it("supports channel selection, guards double clicks and pause, and converges on reveal_complete", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new CapsuleVendingController({
      prizes: PRIZES,
      durationMs: 1000,
      onEmit: (e) => events.push(e),
    });

    expect(ctrl.selectChannel(4)).toBe(true);
    expect(ctrl.getState().selectedIndex).toBe(4);

    ctrl.setPaused(true);
    expect(ctrl.requestDraw(2)).toBe(false);
    ctrl.setPaused(false);

    expect(ctrl.requestDraw(3)).toBe(true);
    expect(ctrl.getState()).toEqual({ kind: "requesting", selectedIndex: 3 });
    expect(ctrl.requestDraw(1)).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("cv-win-1"), outcome: WIN })).toBe(true);
    expect(ctrl.getState().kind).toBe("animating");

    vi.advanceTimersByTime(1000);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("cv-win-1") });

    ctrl.reset();
    expect(ctrl.getState()).toEqual({ kind: "idle", selectedIndex: 0 });

    expect(ctrl.requestDraw()).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("cv-win-1"), outcome: WIN })).toBe(true);
    ctrl.destroy();
    const before = events.length;
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(before);
  });
});
