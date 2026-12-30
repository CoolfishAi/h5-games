import { describe, expect, it } from "vitest";
import {
  DEFAULT_RHYTHM_DRUM_SKIN,
  DRUM_HIT_X,
  createRhythmDrumState,
  engineParamsSchema,
  resolveRhythmDrumSkin,
  rhythmDrumManifest,
  spawnDrumNote,
  startRhythmDrum,
  stepRhythmDrum,
  strikeDrum,
} from "../src/index.js";

describe("rhythm-drum Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(rhythmDrumManifest.engineId).toBe("rhythm-drum");
    expect(rhythmDrumManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: "no" }).success).toBe(false);

    const resolved = resolveRhythmDrumSkin({ themePrimary: "#BE123C", drumImage: "" });
    expect(resolved.themePrimary).toBe("#BE123C");
    expect(resolved.accentColor).toBe(DEFAULT_RHYTHM_DRUM_SKIN.accentColor);
    expect(resolved.drumImage).toBe("");
  });

  it("judges Perfect (+25+combo), Good (+12), and resets combo on wrong color", () => {
    const state = createRhythmDrumState(30);
    startRhythmDrum(state);

    // Perfect DON hit right at hitX = 170
    spawnDrumNote(state, "don", DRUM_HIT_X + 6);
    const p1 = strikeDrum(state, "don");
    expect(p1.judge).toBe("perfect");
    expect(p1.scoreDelta).toBe(26); // 25 + combo 1
    expect(state.combo).toBe(1);

    // Good KA hit within outer window
    spawnDrumNote(state, "ka", DRUM_HIT_X + 64);
    const g1 = strikeDrum(state, "ka");
    expect(g1.judge).toBe("good");
    expect(g1.scoreDelta).toBe(12);
    expect(state.combo).toBe(2);

    // Wrong color hit resets combo
    spawnDrumNote(state, "don", DRUM_HIT_X + 4);
    const w1 = strikeDrum(state, "ka");
    expect(w1.judge).toBe("wrong");
    expect(w1.scoreDelta).toBe(0);
    expect(state.combo).toBe(0);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createRhythmDrumState(1.2);
    startRhythmDrum(state);
    state.score = 1990;
    spawnDrumNote(state, "don", DRUM_HIT_X);
    strikeDrum(state, "don");
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepRhythmDrum(state, 0.05);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
