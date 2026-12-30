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
  DEFAULT_FORTUNE_COOKIE_SKIN,
  FortuneCookieController,
  engineParamsSchema,
  fortuneCookieManifest,
  resolveFortuneCookieSkin,
} from "../src/index.js";

const PRIZES: readonly PrizeConfig[] = [
  {
    kind: "none",
    prizeId: parsePrizeId("fc-miss-1"),
    name: "福气满满 · 再试一次",
    imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
    weight: 50,
  },
  {
    kind: "redeem_code",
    prizeId: parsePrizeId("fc-win-1"),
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
    recordId: parsePrizeRecordId("rec-fc-1"),
    activityId: parseActivityId("act-fortune-cookie"),
    participantId: parseParticipantId("guest-fc-1"),
    prizeId: parsePrizeId("fc-win-1"),
    prizeName: "50元代金券",
    prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z",
    status: "issued",
    kind: "redeem_code",
    redeemCode: parseRedeemCode("CF-2026-FC01"),
    instructions: "结算页输入券码立减",
    expiresAt: "2028-12-31T23:59:59.000Z",
  },
};

afterEach(() => vi.useRealTimers());

describe("fortune-cookie engine", () => {
  it("declares canonical lottery manifest, strict params schema, and resolves skins", () => {
    expect(fortuneCookieManifest.engineId).toBe("fortune-cookie");
    expect(fortuneCookieManifest.mode).toBe("lottery");
    expect(engineParamsSchema.safeParse({ drawDurationMs: 1350 }).success).toBe(true);
    expect(engineParamsSchema.safeParse({ drawDurationMs: 500 }).success).toBe(false);
    expect(engineParamsSchema.safeParse({ extraField: 1 }).success).toBe(false);

    const resolved = resolveFortuneCookieSkin({
      themePrimary: "#B45309",
      centerButtonText: "立即掰签",
      cookieImage: "",
    });
    expect(resolved.themePrimary).toBe("#B45309");
    expect(resolved.accentColor).toBe(DEFAULT_FORTUNE_COOKIE_SKIN.accentColor);
    expect(resolved.centerButtonText).toBe("立即掰签");
    expect(resolved.cookieImage).toBe("");
  });

  it("guards double clicks, respects pause, converges on reveal_complete, and cleans up on reset/destroy", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new FortuneCookieController({
      prizes: PRIZES,
      durationMs: 1100,
      onEmit: (e) => events.push(e),
    });

    ctrl.setPaused(true);
    expect(ctrl.requestDraw()).toBe(false);
    ctrl.setPaused(false);

    expect(ctrl.requestDraw()).toBe(true);
    expect(ctrl.requestDraw()).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("fc-win-1"), outcome: WIN })).toBe(true);
    expect(ctrl.getState().kind).toBe("animating");
    expect(ctrl.requestDraw()).toBe(false);

    vi.advanceTimersByTime(1099);
    expect(ctrl.getState().kind).toBe("animating");
    vi.advanceTimersByTime(1);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("fc-win-1") });

    ctrl.reset();
    expect(ctrl.getState().kind).toBe("idle");

    expect(ctrl.requestDraw()).toBe(true);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("fc-win-1"), outcome: WIN })).toBe(true);
    ctrl.destroy();
    const countAfterDestroy = events.length;
    vi.advanceTimersByTime(2000);
    expect(events.length).toBe(countAfterDestroy);
  });
});
