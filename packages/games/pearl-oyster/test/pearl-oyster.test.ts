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
  DEFAULT_PEARL_OYSTER_SKIN,
  PearlOysterController,
  engineParamsSchema,
  pearlOysterManifest,
  resolvePearlOysterSkin,
} from "../src/index.js";

const PRIZES: readonly PrizeConfig[] = [
  {
    kind: "none",
    prizeId: parsePrizeId("po-miss-1"),
    name: "海浪轻吟 · 再寻一次",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 50,
  },
  {
    kind: "redeem_code",
    prizeId: parsePrizeId("po-win-1"),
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
    recordId: parsePrizeRecordId("rec-po-1"),
    activityId: parseActivityId("act-pearl-oyster"),
    participantId: parseParticipantId("guest-po-1"),
    prizeId: parsePrizeId("po-win-1"),
    prizeName: "50元代金券",
    prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z",
    status: "issued",
    kind: "redeem_code",
    redeemCode: parseRedeemCode("CF-2026-PO01"),
    instructions: "结算页输入券码立减",
    expiresAt: "2028-12-31T23:59:59.000Z",
  },
};

afterEach(() => vi.useRealTimers());

describe("pearl-oyster engine", () => {
  it("declares canonical lottery manifest, strict params schema, and resolves skins", () => {
    expect(pearlOysterManifest.engineId).toBe("pearl-oyster");
    expect(pearlOysterManifest.mode).toBe("lottery");
    expect(engineParamsSchema.safeParse({ drawDurationMs: 1400 }).success).toBe(true);
    expect(engineParamsSchema.safeParse({ drawDurationMs: 650 }).success).toBe(false);
    expect(engineParamsSchema.safeParse({ badKey: "x" }).success).toBe(false);

    const resolved = resolvePearlOysterSkin({
      themePrimary: "#0284C7",
      centerButtonText: "开启夜明珠",
      bgImage: "",
    });
    expect(resolved.themePrimary).toBe("#0284C7");
    expect(resolved.accentColor).toBe(DEFAULT_PEARL_OYSTER_SKIN.accentColor);
    expect(resolved.centerButtonText).toBe("开启夜明珠");
    expect(resolved.bgImage).toBe("");
  });

  it("guards double clicks, respects pause, converges on reveal_complete, and cleans up on reset/destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new PearlOysterController({
      prizes: PRIZES,
      durationMs: 1200,
      onEmit: (e) => events.push(e),
    });

    ctrl.setPaused(true);
    expect(ctrl.requestDraw()).toBe(false);
    ctrl.setPaused(false);

    expect(ctrl.requestDraw()).toBe(true);
    expect(ctrl.requestDraw()).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("po-win-1"), outcome: WIN })).toBe(true);
    expect(ctrl.getState().kind).toBe("animating");
    expect(ctrl.requestDraw()).toBe(false);

    vi.advanceTimersByTime(1199);
    expect(ctrl.getState().kind).toBe("animating");
    vi.advanceTimersByTime(1);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("po-win-1") });

    ctrl.reset();
    expect(ctrl.getState().kind).toBe("idle");

    expect(ctrl.requestDraw()).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("po-win-1"), outcome: WIN })).toBe(true);
    ctrl.destroy();
    const countAfterDestroy = events.length;
    vi.advanceTimersByTime(2500);
    expect(events.length).toBe(countAfterDestroy);
  });
});
