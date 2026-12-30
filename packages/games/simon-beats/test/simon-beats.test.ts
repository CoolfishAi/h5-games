import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { simonBeatsManifest, SimonBeatsController, resolveSimonBeatsSkin } from "../src/index.js";

describe("simon-beats DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(simonBeatsManifest.engineId).toBe("simon-beats");
    expect(simonBeatsManifest.mode).toBe("score");
    expect(resolveSimonBeatsSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new SimonBeatsController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });
});
