import { afterEach, describe, expect, it, vi } from "vitest";
import { parseActivityId, parseParticipantId, parsePrizeId, parsePrizeRecordId, parseRedeemCode, type DrawOutcome, type GameEvent, type PrizeConfig } from "@h5-games/contract";
import { LuckyEnvelopeWallController, luckyEnvelopeWallManifest, resolveLuckyEnvelopeWallSkin } from "../src/index.js";

const PRIZES: readonly PrizeConfig[] = [
  { kind: "none", prizeId: parsePrizeId("miss-1"), name: "谢谢参与", imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg", weight: 50 },
  { kind: "redeem_code", prizeId: parsePrizeId("win-1"), name: "50元代金券", imageUrl: "/assets/nano-banana/prize-voucher.jpg", weight: 50, totalStock: 10, instructions: "核销", expiresAt: "2028-12-31T23:59:59+08:00" },
];
const WIN: DrawOutcome = {
  kind: "win",
  record: {
    recordId: parsePrizeRecordId("rec-1"), activityId: parseActivityId("act-lucky-envelope-wall"), participantId: parseParticipantId("guest-1"),
    prizeId: parsePrizeId("win-1"), prizeName: "50元代金券", prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z", status: "issued", kind: "redeem_code", redeemCode: parseRedeemCode("CF-2026-W800"),
    instructions: "核销", expiresAt: "2028-12-31T23:59:59.000Z",
  },
};
afterEach(() => vi.useRealTimers());

describe("lucky-envelope-wall engine", () => {
  it("declares lottery manifest and resolves skins", () => {
    expect(luckyEnvelopeWallManifest.engineId).toBe("lucky-envelope-wall");
    expect(luckyEnvelopeWallManifest.mode).toBe("lottery");
    expect(resolveLuckyEnvelopeWallSkin({ themePrimary: "#123456" }).themePrimary).toBe("#123456");
  });
  it("guards double click, pause, and emits reveal_complete", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new LuckyEnvelopeWallController({ prizes: PRIZES, durationMs: 800, onEmit: (e) => events.push(e) });
    ctrl.setPaused(true);
    expect(ctrl.requestDraw()).toBe(false);
    ctrl.setPaused(false);
    expect(ctrl.requestDraw(3)).toBe(true);
    expect(ctrl.requestDraw(1)).toBe(false);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    vi.advanceTimersByTime(800);
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("win-1") });
    ctrl.destroy();
  });
});
