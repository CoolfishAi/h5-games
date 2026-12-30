import { describe, expect, it } from "vitest";
import { parsePrizeId } from "@h5-games/contract";
import { createKoiPondState, koiPondManifest, resolveKoiPondSkin, stepKoiPond } from "../src/index.js";

describe("koi-pond engine", () => {
  it("declares manifest and resolves custom water skin", () => {
    expect(koiPondManifest.engineId).toBe("koi-pond");
    expect(koiPondManifest.mode).toBe("lottery");
    const skin = resolveKoiPondSkin({ waterColor: "#1D4ED8" });
    expect(skin.waterColor).toBe("#1D4ED8");
  });

  it("completes swimming animation deterministically into revealed", () => {
    const state = createKoiPondState(1000);
    state.phase = "swimming";
    state.targetPrizeId = parsePrizeId("kp-win");
    expect(stepKoiPond(state, 0.5)).toBe(false);
    expect(state.phase).toBe("swimming");
    expect(stepKoiPond(state, 0.6)).toBe(true);
    expect(state.phase).toBe("revealed");
  });
});
