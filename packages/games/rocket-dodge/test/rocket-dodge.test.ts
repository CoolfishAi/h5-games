import { describe, expect, it } from "vitest";
import { rocketDodgeManifest, createRocketDodgeState, resolveRocketDodgeSkin, startRocketDodge, stepRocketDodge } from "../src/index.js";

describe("rocket-dodge score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(rocketDodgeManifest.engineId).toBe("rocket-dodge");
    expect(rocketDodgeManifest.mode).toBe("score");
    expect(resolveRocketDodgeSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createRocketDodgeState(2);
    startRocketDodge(s);
    for (let i = 0; i < 40; i += 1) {
      stepRocketDodge(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
