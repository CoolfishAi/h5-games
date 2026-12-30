import { afterEach, describe, expect, it, vi } from "vitest";
import { parseActivityId, parseParticipantId, parsePrizeId, parsePrizeRecordId, parseRedeemCode, type DrawOutcome, type GameEvent, type PrizeConfig } from "@h5-games/contract";
import { FirecrackerPopController, firecrackerPopManifest, resolveFirecrackerPopSkin } from "../src/index.js";

const PRIZES: readonly PrizeConfig[] = [
  { kind: "none", prizeId: parsePrizeId("miss-1"), name: "谢谢参与", imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg", weight: 50 },
  { kind: "redeem_code", prizeId: parsePrizeId("win-1"), name: "50元代金券", imageUrl: "/assets/nano-banana/prize-voucher.jpg", weight: 50, totalStock: 10, instructions: "核销", expiresAt: "2028-12-31T23:59:59+08:00" },
];

const WIN: DrawOutcome = {
  kind: "win",
  record: {
    recordId: parsePrizeRecordId("rec-1"),
    activityId: parseActivityId("act-firecracker-pop"),
    participantId: parseParticipantId("guest-1"),
    prizeId: parsePrizeId("win-1"),
    prizeName: "50元代金券",
    prizeImageUrl: "/assets/nano-banana/prize-voucher.jpg",
    wonAt: "2026-06-01T10:00:00.000Z",
    status: "issued",
    kind: "redeem_code",
    redeemCode: parseRedeemCode("CF-2026-TEST"),
    instructions: "核销",
    expiresAt: "2028-12-31T23:59:59.000Z",
  },
};

afterEach(() => vi.useRealTimers());

describe("firecracker-pop engine", () => {
  it("declares canonical lottery manifest and resolves skins", () => {
    expect(firecrackerPopManifest.engineId).toBe("firecracker-pop");
    expect(firecrackerPopManifest.mode).toBe("lottery");
    const resolved = resolveFirecrackerPopSkin({ themePrimary: "#112233", centerButtonText: "立即开启" });
    expect(resolved.themePrimary).toBe("#112233");
    expect(resolved.centerButtonText).toBe("立即开启");
  });

  it("guards double clicks, respects pause, and converges on reveal_complete", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const ctrl = new FirecrackerPopController({ prizes: PRIZES, durationMs: 900, onEmit: (e) => events.push(e) });
    ctrl.setPaused(true);
    expect(ctrl.requestDraw()).toBe(false);
    ctrl.setPaused(false);
    expect(ctrl.requestDraw()).toBe(true);
    expect(ctrl.requestDraw()).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
    expect(ctrl.dispatch({ kind: "reveal_draw", prizeId: parsePrizeId("win-1"), outcome: WIN })).toBe(true);
    expect(ctrl.getState().kind).toBe("animating");
    vi.advanceTimersByTime(900);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[events.length - 1]).toEqual({ kind: "reveal_complete", prizeId: parsePrizeId("win-1") });
    ctrl.reset();
    expect(ctrl.getState().kind).toBe("idle");
    ctrl.destroy();
  });
});
