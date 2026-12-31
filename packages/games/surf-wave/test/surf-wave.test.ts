import { describe, expect, it } from "vitest";
import {
  DEFAULT_SURF_WAVE_SKIN,
  SURFER_X,
  createSurfWaveState,
  engineParamsSchema,
  resolveSurfWaveSkin,
  setSurfSteerDir,
  setSurfTargetY,
  startSurfWave,
  stepSurfWave,
  surfWaveManifest,
} from "../src/index.js";

describe("surf-wave score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(surfWaveManifest.engineId).toBe("surf-wave");
    expect(surfWaveManifest.mode).toBe("score");
    expect(surfWaveManifest.logicalWidth).toBe(750);
    expect(surfWaveManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);
    expect(resolveSurfWaveSkin({ accentColor: "#FEF08A" }).accentColor).toBe("#FEF08A");
    expect(resolveSurfWaveSkin({ surfImage: "" }).surfImage).toBe("");
    expect(resolveSurfWaveSkin({}).surfImage).toBe(DEFAULT_SURF_WAVE_SKIN.surfImage);
  });

  it("steers vertically, collects golden shells (+15) and launches air trick spin on ramp buoys (+28)", () => {
    const state = createSurfWaveState(30);
    startSurfWave(state);

    setSurfTargetY(state, 340);
    stepSurfWave(state, 0.2);
    expect(state.surferY).toBeLessThan(470);

    setSurfSteerDir(state, 1);
    const beforeDown = state.surferY;
    stepSurfWave(state, 0.1);
    expect(state.surferY).toBeGreaterThan(beforeDown);

    setSurfSteerDir(state, 0);
    state.shells = [
      { id: 1, x: SURFER_X + 12, y: state.surferY, baseY: state.surferY, phaseOffset: 0, collected: false },
    ];
    state.ramps = [
      { id: 2, x: SURFER_X + 18, y: state.surferY, triggered: false },
    ];
    state.corals = [];

    const res = stepSurfWave(state, 0.04);
    expect(res.collectedShell).toBe(true);
    expect(res.hitRamp).toBe(true);
    expect(state.trickTimer).toBeGreaterThan(0);
    expect(state.combo).toBe(2);
    expect(res.scoreDelta).toBeGreaterThanOrEqual(43);
    expect(state.score).toBe(res.scoreDelta);
  });

  it("resets combo on coral collision without ending early, finishes at durationSec, and clamps score to [0, 2000]", () => {
    const state = createSurfWaveState(2);
    startSurfWave(state);
    state.combo = 4;
    state.shells = [];
    state.ramps = [];
    state.corals = [{ id: 5, x: SURFER_X + 10, y: state.surferY, radius: 30, hit: false }];

    const hitRes = stepSurfWave(state, 0.04);
    expect(hitRes.hitCoral).toBe(true);
    expect(state.combo).toBe(0);
    expect(state.shakeTimer).toBeGreaterThan(0);
    expect(state.phase).toBe("playing");

    state.score = 1996;
    state.ramps = [{ id: 6, x: SURFER_X + 12, y: state.surferY, triggered: false }];
    for (let i = 0; i < 60; i += 1) {
      stepSurfWave(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
