import { describe, expect, it } from "vitest";
import {
  DEFAULT_BADMINTON_SMASH_SKIN,
  SMASH_ZONE_X,
  SMASH_ZONE_Y,
  badmintonSmashManifest,
  createBadmintonSmashState,
  engineParamsSchema,
  launchBadmintonServe,
  resolveBadmintonSmashSkin,
  startBadmintonSmash,
  stepBadmintonSmash,
  triggerBadmintonSmash,
} from "../src/index.js";

describe("badminton-smash score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(badmintonSmashManifest.engineId).toBe("badminton-smash");
    expect(badmintonSmashManifest.mode).toBe("score");
    expect(badmintonSmashManifest.logicalWidth).toBe(750);
    expect(badmintonSmashManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);
    expect(resolveBadmintonSmashSkin({ themePrimary: "#2563EB" }).themePrimary).toBe("#2563EB");
    expect(resolveBadmintonSmashSkin({ shuttleImage: "" }).shuttleImage).toBe("");
    expect(resolveBadmintonSmashSkin({}).shuttleImage).toBe(DEFAULT_BADMINTON_SMASH_SKIN.shuttleImage);
  });

  it("awards +30 blazing smash inside golden ring and +14 good hit in outer window with combos", () => {
    const state = createBadmintonSmashState(30);
    startBadmintonSmash(state);

    // Position shuttle right inside golden smash ring
    state.shuttle.phase = "incoming";
    state.shuttle.x = SMASH_ZONE_X;
    state.shuttle.y = SMASH_ZONE_Y;
    const perfect = triggerBadmintonSmash(state);
    expect(perfect).toEqual({ outcome: "perfect", scoreDelta: 30 });
    expect(state.combo).toBe(1);
    expect(state.shuttle.phase).toBe("smashed");
    expect(state.shuttle.blazing).toBe(true);

    // Clear swing cooldown and test good hit
    stepBadmintonSmash(state, 0.2);
    launchBadmintonServe(state);
    state.shuttle.x = SMASH_ZONE_X - 88;
    state.shuttle.y = SMASH_ZONE_Y;
    const good = triggerBadmintonSmash(state);
    expect(good.outcome).toBe("good");
    expect(good.scoreDelta).toBe(16);
    expect(state.combo).toBe(2);
    expect(state.score).toBe(46);
  });

  it("resets combo on missed shuttle, auto-serves next rally, ends at durationSec, and clamps to [0, 2000]", () => {
    const state = createBadmintonSmashState(2);
    startBadmintonSmash(state);
    state.combo = 3;

    // Let shuttle fall past the court floor
    let sawMiss = false;
    for (let i = 0; i < 40; i += 1) {
      const res = stepBadmintonSmash(state, 0.04);
      if (res.missed) {
        sawMiss = true;
        break;
      }
    }
    expect(sawMiss).toBe(true);
    expect(state.combo).toBe(0);
    expect(state.phase).toBe("playing");

    // Wait for automatic next rally serve
    for (let i = 0; i < 12; i += 1) {
      stepBadmintonSmash(state, 0.05);
      if (state.shuttle.phase === "incoming") break;
    }
    expect(state.shuttle.phase).toBe("incoming");

    // Clamp upper score bound and finish at durationSec
    state.score = 1990;
    state.shuttle.x = SMASH_ZONE_X;
    state.shuttle.y = SMASH_ZONE_Y;
    state.swingCooldown = 0;
    triggerBadmintonSmash(state);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 60; i += 1) {
      stepBadmintonSmash(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
