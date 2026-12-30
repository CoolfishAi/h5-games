import { describe, expect, it } from "vitest";
import { iceHockeyManifest, createIceHockeyState, resolveIceHockeySkin, startIceHockey, stepIceHockey } from "../src/index.js";

describe("ice-hockey score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(iceHockeyManifest.engineId).toBe("ice-hockey");
    expect(iceHockeyManifest.mode).toBe("score");
    expect(resolveIceHockeySkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createIceHockeyState(2);
    startIceHockey(s);
    for (let i = 0; i < 40; i += 1) {
      stepIceHockey(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
