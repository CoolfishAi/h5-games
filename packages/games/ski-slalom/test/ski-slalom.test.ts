import { describe, expect, it } from "vitest";
import {
  DEFAULT_SKI_SLALOM_SKIN,
  SKIER_Y,
  createSkiSlalomState,
  engineParamsSchema,
  resolveSkiSlalomSkin,
  setSkiSteerDir,
  setSkiTargetX,
  skiSlalomManifest,
  startSkiSlalom,
  stepSkiSlalom,
} from "../src/index.js";

describe("ski-slalom score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(skiSlalomManifest.engineId).toBe("ski-slalom");
    expect(skiSlalomManifest.mode).toBe("score");
    expect(skiSlalomManifest.logicalWidth).toBe(750);
    expect(skiSlalomManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveSkiSlalomSkin({ themePrimary: "#38BDF8" }).themePrimary).toBe("#38BDF8");
    expect(resolveSkiSlalomSkin({ skierImage: "" }).skierImage).toBe("");
    expect(resolveSkiSlalomSkin({}).skierImage).toBe(DEFAULT_SKI_SLALOM_SKIN.skierImage);
  });

  it("steers horizontally and scores +18 + combo bonus when passing slalom flag gates", () => {
    const state = createSkiSlalomState(30);
    startSkiSlalom(state);

    setSkiTargetX(state, 520);
    stepSkiSlalom(state, 0.2);
    expect(state.skierX).toBeGreaterThan(390);

    setSkiSteerDir(state, -1);
    const beforeLeft = state.skierX;
    stepSkiSlalom(state, 0.1);
    expect(state.skierX).toBeLessThan(beforeLeft);

    setSkiSteerDir(state, 0);
    state.gates = [
      { id: 90, color: "red", x: state.skierX, y: SKIER_Y - 18, width: 170, passed: false, missed: false },
    ];
    state.hazards = [];
    const pass1 = stepSkiSlalom(state, 0.05);
    expect(pass1.passedGate).toBe(true);
    expect(pass1.scoreDelta).toBe(18);
    expect(state.combo).toBe(1);

    state.gates = [
      { id: 91, color: "blue", x: state.skierX, y: SKIER_Y - 18, width: 170, passed: false, missed: false },
    ];
    const pass2 = stepSkiSlalom(state, 0.05);
    expect(pass2.passedGate).toBe(true);
    expect(pass2.scoreDelta).toBe(21);
    expect(state.combo).toBe(2);
    expect(state.score).toBe(39);
  });

  it("resets combo on pine tree impact without ending early, ends at durationSec, and clamps score to [0, 2000]", () => {
    const state = createSkiSlalomState(2);
    startSkiSlalom(state);
    state.combo = 5;
    state.gates = [];
    state.hazards = [
      { id: 1, kind: "pine", x: state.skierX, y: SKIER_Y - 10, vx: 0, radius: 28, hit: false },
    ];

    const hitRes = stepSkiSlalom(state, 0.04);
    expect(hitRes.hitHazard).toBe(true);
    expect(state.combo).toBe(0);
    expect(state.shakeTimer).toBeGreaterThan(0);
    expect(state.phase).toBe("playing");

    state.score = 1995;
    state.gates = [
      { id: 2, color: "red", x: state.skierX, y: SKIER_Y - 16, width: 170, passed: false, missed: false },
    ];
    for (let i = 0; i < 60; i += 1) {
      stepSkiSlalom(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
