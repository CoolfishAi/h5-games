import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { minesSweepManifest, MinesSweepController, resolveMinesSweepSkin } from "../src/index.js";

describe("mines-sweep DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(minesSweepManifest.engineId).toBe("mines-sweep");
    expect(minesSweepManifest.mode).toBe("score");
    expect(resolveMinesSweepSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new MinesSweepController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });
});
