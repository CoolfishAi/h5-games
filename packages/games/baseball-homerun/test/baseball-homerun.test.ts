import { describe, expect, it } from "vitest";
import {
  STRIKE_ZONE_Y,
  baseballHomerunManifest,
  createBaseballHomerunState,
  engineParamsSchema,
  resolveBaseballHomerunSkin,
  startBaseballHomerun,
  stepBaseballHomerun,
  swingBaseballBat,
} from "../src/index.js";

describe("baseball-homerun score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(baseballHomerunManifest.engineId).toBe("baseball-homerun");
    expect(baseballHomerunManifest.mode).toBe("score");
    expect(baseballHomerunManifest.logicalWidth).toBe(750);
    expect(baseballHomerunManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveBaseballHomerunSkin({ themePrimary: "#EA580C" }).themePrimary).toBe("#EA580C");
  });

  it("awards HOME RUN on perfect timing, BASE HIT on good timing, and STRIKE on early/late swing", () => {
    const state = createBaseballHomerunState(30);
    startBaseballHomerun(state);

    // Perfect timing inside strike zone (<42px)
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y - 12;
    state.swingJudged = false;
    state.swingCooldown = 0;
    const hr = swingBaseballBat(state);
    expect(hr.outcome).toBe("homerun");
    expect(hr.scoreDelta).toBeGreaterThanOrEqual(40);
    expect(state.combo).toBe(1);

    // Good timing (<95px)
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y - 68;
    state.swingJudged = false;
    state.swingCooldown = 0;
    const hit = swingBaseballBat(state);
    expect(hit.outcome).toBe("hit");
    expect(hit.scoreDelta).toBeGreaterThanOrEqual(18);
    expect(state.combo).toBe(2);

    // Early strike (>95px) resets combo
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y - 180;
    state.swingJudged = false;
    state.swingCooldown = 0;
    const strike = swingBaseballBat(state);
    expect(strike.outcome).toBe("strike");
    expect(strike.scoreDelta).toBe(0);
    expect(state.combo).toBe(0);
  });

  it("completes at durationSec and clamps score within [0, 2000]", () => {
    const state = createBaseballHomerunState(2);
    startBaseballHomerun(state);
    state.score = 1990;
    state.pitchStatus = "pitching";
    state.ballY = STRIKE_ZONE_Y;
    swingBaseballBat(state);

    for (let i = 0; i < 60; i += 1) {
      stepBaseballHomerun(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
