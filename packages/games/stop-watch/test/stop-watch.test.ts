import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { stopWatchManifest, StopWatchController, resolveStopWatchSkin } from "../src/index.js";

describe("stop-watch DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(stopWatchManifest.engineId).toBe("stop-watch");
    expect(stopWatchManifest.mode).toBe("score");
    expect(resolveStopWatchSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new StopWatchController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });
});
