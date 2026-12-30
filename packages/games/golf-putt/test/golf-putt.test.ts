import { describe, expect, it } from "vitest";
import { golfPuttManifest, createGolfPuttState, resolveGolfPuttSkin, startGolfPutt, stepGolfPutt } from "../src/index.js";

describe("golf-putt score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(golfPuttManifest.engineId).toBe("golf-putt");
    expect(golfPuttManifest.mode).toBe("score");
    expect(resolveGolfPuttSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createGolfPuttState(2);
    startGolfPutt(s);
    for (let i = 0; i < 40; i += 1) {
      stepGolfPutt(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
