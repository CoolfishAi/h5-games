import { describe, expect, it } from "vitest";
import { flappyBirdManifest, createFlappyBirdState, resolveFlappyBirdSkin, startFlappyBird, stepFlappyBird } from "../src/index.js";

describe("flappy-bird score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(flappyBirdManifest.engineId).toBe("flappy-bird");
    expect(flappyBirdManifest.mode).toBe("score");
    expect(resolveFlappyBirdSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createFlappyBirdState(2);
    startFlappyBird(s);
    for (let i = 0; i < 40; i += 1) {
      stepFlappyBird(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
