import { describe, expect, it } from "vitest";
import {
  DEFAULT_FROG_CROSS_SKIN,
  FROG_LANE_Y,
  FROG_START_X,
  createFrogCrossState,
  engineParamsSchema,
  frogCrossManifest,
  hopFrogForward,
  resolveFrogCrossSkin,
  shiftFrogHorizontal,
  startFrogCross,
  stepFrogCross,
} from "../src/index.js";

describe("frog-cross score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(frogCrossManifest.engineId).toBe("frog-cross");
    expect(frogCrossManifest.mode).toBe("score");
    expect(frogCrossManifest.logicalWidth).toBe(750);
    expect(frogCrossManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);
    expect(resolveFrogCrossSkin({ themePrimary: "#34D399" }).themePrimary).toBe("#34D399");
    expect(resolveFrogCrossSkin({ frogImage: "" }).frogImage).toBe("");
    expect(resolveFrogCrossSkin({}).frogImage).toBe(DEFAULT_FROG_CROSS_SKIN.frogImage);
  });

  it("hops onto lily pads (+10), catches fireflies (+20), shifts horizontally, and scores golden lotus goal (+40 + next wave)", () => {
    const state = createFrogCrossState(35);
    startFrogCross(state);

    // Shift left/right on starting bank
    expect(shiftFrogHorizontal(state, 1)).toBe(true);
    expect(state.frogX).toBeGreaterThan(FROG_START_X);

    // Align a lane-1 lily pad and firefly right under frog target
    state.pads = [
      { id: 1, row: 1, x: state.frogX, y: FROG_LANE_Y[1], radiusX: 70, vx: 0, notchAngle: 0 },
    ];
    state.fireflies = [
      { id: 1, row: 1, x: state.frogX, baseY: FROG_LANE_Y[1], y: FROG_LANE_Y[1], phase: 0, collected: false },
    ];

    expect(hopFrogForward(state)).toBe(true);
    const landRes = stepFrogCross(state, 0.2);
    expect(landRes.landedPad).toBe(true);
    expect(landRes.caughtFirefly).toBe(true);
    expect(landRes.scoreDelta).toBe(30);
    expect(state.score).toBe(30);
    expect(state.frogRow).toBe(1);

    // Jump from lane 5 onto golden lotus goal bank (row 6)
    state.frogRow = 5;
    state.frogY = FROG_LANE_Y[5];
    expect(hopFrogForward(state)).toBe(true);
    const goalRes = stepFrogCross(state, 0.2);
    expect(goalRes.reachedGoal).toBe(true);
    expect(goalRes.scoreDelta).toBe(40);
    expect(state.combo).toBe(1);
    expect(state.wave).toBe(2);

    // Respawns cleanly at bottom bank for wave 2
    stepFrogCross(state, 0.45);
    expect(state.frogRow).toBe(0);
    expect(state.frogX).toBe(FROG_START_X);
  });

  it("resets combo and respawns cleanly on water splash without ending early, finishes at durationSec, and clamps to [0, 2000]", () => {
    const state = createFrogCrossState(2);
    startFrogCross(state);
    state.combo = 3;
    state.pads = []; // Empty lane 1 forces splash

    expect(hopFrogForward(state)).toBe(true);
    const splashRes = stepFrogCross(state, 0.2);
    expect(splashRes.splashed).toBe(true);
    expect(state.combo).toBe(0);
    expect(state.phase).toBe("playing");

    stepFrogCross(state, 0.4);
    expect(state.frogRow).toBe(0);

    state.score = 1995;
    state.frogRow = 5;
    state.frogY = FROG_LANE_Y[5];
    hopFrogForward(state);
    stepFrogCross(state, 0.2);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 60; i += 1) {
      stepFrogCross(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
