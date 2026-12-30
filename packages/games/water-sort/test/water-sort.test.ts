import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { waterSortManifest, WaterSortController, resolveWaterSortSkin } from "../src/index.js";

describe("water-sort DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(waterSortManifest.engineId).toBe("water-sort");
    expect(waterSortManifest.mode).toBe("score");
    expect(resolveWaterSortSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new WaterSortController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });
});
