import { describe, expect, it } from "vitest";
import { bubbleShooterManifest, createBubbleShooterState, resolveBubbleShooterSkin, startBubbleShooter, stepBubbleShooter } from "../src/index.js";

describe("bubble-shooter score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(bubbleShooterManifest.engineId).toBe("bubble-shooter");
    expect(bubbleShooterManifest.mode).toBe("score");
    expect(resolveBubbleShooterSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createBubbleShooterState(2);
    startBubbleShooter(s);
    for (let i = 0; i < 40; i += 1) {
      stepBubbleShooter(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
