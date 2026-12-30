import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  pinballDropEngineParamsSchema,
  pinballDropManifest,
  resolvePinballDropSkin,
} from "../src/manifest.js";
import {
  createPinballDropSimulation,
  type PinballPrizeSlot,
} from "../src/simulation.js";
import {
  resolvePinballBackdropMode,
  shouldAcceptPinballLaunchTrigger,
  shouldAssignPinballRelativePosition,
} from "../src/index.js";

const SAMPLE_PRIZES: readonly PinballPrizeSlot[] = [
  { prizeId: "p-top", label: "一等奖 蓝牙耳机", isMiss: false },
  { prizeId: "p-coffee", label: "二等奖 咖啡券", isMiss: false },
  { prizeId: "p-voucher", label: "三等奖 代金券", isMiss: false },
  { prizeId: "p-miss-1", label: "谢谢参与", isMiss: true },
  { prizeId: "p-vip", label: "四等奖 VIP卡", isMiss: false },
  { prizeId: "p-miss-2", label: "下次好运", isMiss: true },
];

describe("@h5-games/game-pinball-drop", () => {
  it("validates strict engine params and canonical skin slots", () => {
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 2200,
        pegRows: 6,
      }).success,
    ).toBe(true);
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 500,
        pegRows: 6,
      }).success,
    ).toBe(false);
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 2200,
        pegRows: 10,
      }).success,
    ).toBe(false);
    expect(
      pinballDropEngineParamsSchema.safeParse({
        dropDurationMs: 2200,
        pegRows: 6,
        extraKey: true,
      }).success,
    ).toBe(false);

    const slotKeys = pinballDropManifest.skinSlots.map((s) => s.key);
    expect(slotKeys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "ballImage",
        "pegColor",
      ]),
    );
    expect(resolvePinballBackdropMode(resolvePinballDropSkin({ bgImage: "" }))).toBe(
      "gradient",
    );
    expect(
      resolvePinballBackdropMode(
        resolvePinballDropSkin({ bgImage: "/assets/nano-banana/pinball-drop-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
  });

  it("guards double clicks, paused state, and editable targets while allowing direct re-launch from revealed", () => {
    const sim = createPinballDropSimulation({
      prizes: SAMPLE_PRIZES,
      dropDurationMs: 2000,
      pegRows: 6,
    });

    expect(sim.getSnapshot().phase).toBe("idle");
    sim.setPaused(true);
    expect(sim.requestLaunch()).toBe(false);
    expect(shouldAcceptPinballLaunchTrigger("idle", true)).toBe(false);
    expect(
      shouldAcceptPinballLaunchTrigger("idle", false, { tagName: "INPUT" }),
    ).toBe(false);
    expect(
      shouldAcceptPinballLaunchTrigger("idle", false, { isContentEditable: true }),
    ).toBe(false);
    expect(shouldAssignPinballRelativePosition("static")).toBe(true);
    expect(shouldAssignPinballRelativePosition("absolute")).toBe(false);

    sim.setPaused(false);
    expect(sim.requestLaunch()).toBe(true);
    expect(sim.getSnapshot().phase).toBe("requesting");
    expect(sim.requestLaunch()).toBe(false);

    expect(sim.beginDrop("p-coffee", "win")).toBe(true);
    expect(sim.getSnapshot().phase).toBe("animating");
    expect(sim.requestLaunch()).toBe(false);

    const events = sim.step(2100);
    expect(events.filter((e) => e.kind === "peg_hit")).toHaveLength(6);
    expect(events[events.length - 1]).toEqual({
      kind: "reveal_complete",
      prizeId: "p-coffee",
    });
    expect(sim.getSnapshot().phase).toBe("revealed");

    // Direct re-launch from revealed
    expect(sim.requestLaunch()).toBe(true);
    expect(sim.getSnapshot().phase).toBe("requesting");
  });

  it("converges deterministically into exact target prize pocket for every prize and miss outcome", () => {
    for (const prize of SAMPLE_PRIZES) {
      const sim = createPinballDropSimulation({
        prizes: SAMPLE_PRIZES,
        dropDurationMs: 1800,
        pegRows: 6,
      });
      expect(sim.requestLaunch()).toBe(true);
      const outcome = prize.isMiss ? "miss" : "win";
      expect(sim.beginDrop(prize.prizeId, outcome)).toBe(true);

      const snapStart = sim.getSnapshot();
      expect(snapStart.waypoints.length).toBeGreaterThanOrEqual(8);
      const pocket = snapStart.pockets[snapStart.targetPocketIndex];
      expect(pocket).toBeDefined();
      expect(pocket?.prizeId).toBe(prize.prizeId);

      // Step in 50ms slices to simulate real animation
      let completedPrizeId: string | null = null;
      for (let t = 0; t < 40; t += 1) {
        const evs = sim.step(50);
        for (const ev of evs) {
          if (ev.kind === "reveal_complete") {
            completedPrizeId = ev.prizeId;
          }
        }
      }
      expect(completedPrizeId).toBe(prize.prizeId);
      const finalSnap = sim.getSnapshot();
      expect(finalSnap.phase).toBe("revealed");
      expect(finalSnap.ballX).toBeGreaterThanOrEqual(pocket!.x);
      expect(finalSnap.ballX).toBeLessThanOrEqual(pocket!.x + pocket!.width);
    }
  });

  it("cancels active drop on reset and uses drawRoundedRectPath instead of ctx.roundRect", () => {
    const sim = createPinballDropSimulation({
      prizes: SAMPLE_PRIZES,
      dropDurationMs: 2200,
      pegRows: 6,
    });
    sim.requestLaunch();
    sim.beginDrop("p-top", "win");
    sim.step(500);
    sim.reset();
    expect(sim.getSnapshot().phase).toBe("idle");
    expect(sim.step(3000)).toEqual([]);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
