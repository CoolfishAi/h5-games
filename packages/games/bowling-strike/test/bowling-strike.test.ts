import { describe, expect, it } from "vitest";
import { bowlingStrikeManifest, createBowlingStrikeState, resolveBowlingStrikeSkin, startBowlingStrike, stepBowlingStrike } from "../src/index.js";

describe("bowling-strike score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(bowlingStrikeManifest.engineId).toBe("bowling-strike");
    expect(bowlingStrikeManifest.mode).toBe("score");
    expect(resolveBowlingStrikeSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createBowlingStrikeState(2);
    startBowlingStrike(s);
    for (let i = 0; i < 40; i += 1) {
      stepBowlingStrike(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
