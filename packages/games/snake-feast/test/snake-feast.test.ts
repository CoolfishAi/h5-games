import { describe, expect, it } from "vitest";
import { snakeFeastManifest, createSnakeFeastState, resolveSnakeFeastSkin, startSnakeFeast, stepSnakeFeast } from "../src/index.js";

describe("snake-feast score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(snakeFeastManifest.engineId).toBe("snake-feast");
    expect(snakeFeastManifest.mode).toBe("score");
    expect(resolveSnakeFeastSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("runs cleanly until duration end with clamped score", () => {
    const s = createSnakeFeastState(2);
    startSnakeFeast(s);
    for (let i = 0; i < 40; i += 1) {
      stepSnakeFeast(s, 0.06);
      if (s.phase === "ended") break;
    }
    expect(s.phase).toBe("ended");
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(2000);
  });
});
