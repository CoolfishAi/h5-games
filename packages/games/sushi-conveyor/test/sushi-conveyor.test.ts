import { describe, expect, it } from "vitest";
import { sushiConveyorManifest, createSushiConveyorState, resolveSushiConveyorSkin, startSushiConveyor, stepSushiConveyor } from "../src/index.js";

describe("sushi-conveyor score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(sushiConveyorManifest.engineId).toBe("sushi-conveyor");
    expect(sushiConveyorManifest.mode).toBe("score");
    expect(resolveSushiConveyorSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createSushiConveyorState(2);
    startSushiConveyor(s);
    for (let i = 0; i < 40; i += 1) {
      stepSushiConveyor(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
