import { describe, expect, it } from "vitest";
import {
  FRUIT_TIERS,
  createMelonMergeState,
  dropMelonFruit,
  engineParamsSchema,
  melonMergeManifest,
  resolveMelonMergeSkin,
  setMelonDropperX,
  startMelonMerge,
  stepMelonMerge,
} from "../src/index.js";

describe("melon-merge score engine", () => {
  it("declares score manifest, 7 fruit tiers, strict params schema, and resolves canonical skin", () => {
    expect(melonMergeManifest.engineId).toBe("melon-merge");
    expect(melonMergeManifest.mode).toBe("score");
    expect(melonMergeManifest.logicalWidth).toBe(750);
    expect(melonMergeManifest.logicalHeight).toBe(900);
    expect(FRUIT_TIERS).toHaveLength(7);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveMelonMergeSkin({ themePrimary: "#22AA55" }).themePrimary).toBe("#22AA55");
  });

  it("drops fruits with cooldown and merges same-tier pairs into tier+1 with escalating score", () => {
    const state = createMelonMergeState(45);
    startMelonMerge(state);
    setMelonDropperX(state, 375);

    const first = dropMelonFruit(state);
    expect(first).not.toBeNull();
    // Cooldown prevents immediate double drop
    expect(dropMelonFruit(state)).toBeNull();

    // Place two tier-5 peaches touching to verify golden watermelon synthesis (+150)
    state.fruits = [
      { id: 10, tier: 5, x: 340, y: 740, vx: 20, vy: 0, r: 78, age: 0.5, merged: false },
      { id: 11, tier: 5, x: 420, y: 740, vx: -20, vy: 0, r: 78, age: 0.5, merged: false },
    ];
    const res = stepMelonMerge(state, 0.04);
    expect(res.mergeCount).toBe(1);
    expect(res.melonSynthesized).toBe(true);
    expect(res.scoreDelta).toBeGreaterThanOrEqual(150);
    expect(state.fruits.some((f) => f.tier === 6)).toBe(true);
  });

  it("completes at durationSec and clamps score within [0, 2000]", () => {
    const state = createMelonMergeState(2);
    startMelonMerge(state);
    state.score = 1990;
    state.fruits = [
      { id: 1, tier: 4, x: 350, y: 760, vx: 10, vy: 0, r: 64, age: 0.5, merged: false },
      { id: 2, tier: 4, x: 410, y: 760, vx: -10, vy: 0, r: 64, age: 0.5, merged: false },
    ];

    for (let i = 0; i < 60; i += 1) {
      stepMelonMerge(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
