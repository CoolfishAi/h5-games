import { describe, expect, it } from "vitest";
import { duckShootManifest, createDuckShootState, resolveDuckShootSkin, startDuckShoot, stepDuckShoot } from "../src/index.js";

describe("duck-shoot score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(duckShootManifest.engineId).toBe("duck-shoot");
    expect(duckShootManifest.mode).toBe("score");
    expect(resolveDuckShootSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createDuckShootState(2);
    startDuckShoot(s);
    for (let i = 0; i < 40; i += 1) {
      stepDuckShoot(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
