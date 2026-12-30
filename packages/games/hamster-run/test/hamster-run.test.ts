import { describe, expect, it } from "vitest";
import { hamsterRunManifest, createHamsterRunState, resolveHamsterRunSkin, startHamsterRun, stepHamsterRun } from "../src/index.js";

describe("hamster-run score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(hamsterRunManifest.engineId).toBe("hamster-run");
    expect(hamsterRunManifest.mode).toBe("score");
    expect(resolveHamsterRunSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createHamsterRunState(2);
    startHamsterRun(s);
    for (let i = 0; i < 40; i += 1) {
      stepHamsterRun(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
