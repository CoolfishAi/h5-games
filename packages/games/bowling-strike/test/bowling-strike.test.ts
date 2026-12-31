import { describe, expect, it } from "vitest";
import {
  bowlingStrikeManifest,
  createBowlingStrikeState,
  destroyBowlingStrike,
  resolveBowlingStrikeSkin,
  rollBowlingBall,
  startBowlingStrike,
  stepBowlingStrike,
} from "../src/index.js";

describe("bowling-strike score engine", () => {
  it("declares heavy score manifest and resolves skin", () => {
    expect(bowlingStrikeManifest.engineId).toBe("bowling-strike");
    expect(bowlingStrikeManifest.mode).toBe("score");
    expect(bowlingStrikeManifest.tier).toBe("heavy");
    expect(
      resolveBowlingStrikeSkin({ themePrimary: "#112233" }).themePrimary,
    ).toBe("#112233");
  });

  it("chains rigid-body collisions across the 10-pin rack via Matter.js", () => {
    const s = createBowlingStrikeState(30);
    try {
      startBowlingStrike(s);
      expect(rollBowlingBall(s, 375)).toBe(true);
      expect(rollBowlingBall(s, 375)).toBe(false);

      let totalKnocked = 0;
      let totalScoreDelta = 0;
      for (let i = 0; i < 65; i += 1) {
        const res = stepBowlingStrike(s, 1 / 60);
        totalKnocked += res.pinsKnocked;
        totalScoreDelta += res.scoreDelta;
        if (!s.rolling && s.resetTimer > 0) break;
      }

      const movedPins = s.pins.filter(
        (p) => Math.hypot(p.x - p.homeX, p.y - p.homeY) > 6,
      );
      expect(totalKnocked).toBeGreaterThanOrEqual(5);
      expect(movedPins.length).toBeGreaterThanOrEqual(5);
      expect(totalScoreDelta).toBeGreaterThanOrEqual(50);
      expect(s.score).toBeGreaterThanOrEqual(50);
    } finally {
      destroyBowlingStrike(s);
    }
  });

  it("scores late chain-collision knockdowns on x=221 and leaves zero unscored displaced pins across the lane", () => {
    const sampleAimXs = [213, 221, 260, 310, 375, 420, 480, 537];
    for (const aimX of sampleAimXs) {
      const s = createBowlingStrikeState(30);
      try {
        startBowlingStrike(s);
        expect(rollBowlingBall(s, aimX)).toBe(true);
        for (let i = 0; i < 160; i += 1) {
          stepBowlingStrike(s, 1 / 60);
          if (!s.rolling && s.resetTimer > 0) {
            // Advance partway through reset pause to confirm frozen rack produces zero late unscored displacements
            for (let j = 0; j < 20; j += 1) {
              stepBowlingStrike(s, 1 / 60);
            }
            break;
          }
        }
        const unscoredDisplaced = s.pins.filter(
          (p) => !p.down && Math.hypot(p.x - p.homeX, p.y - p.homeY) > 10,
        );
        expect(unscoredDisplaced).toEqual([]);
        if (aimX === 221) {
          const downCount = s.pins.filter((p) => p.down).length;
          expect(downCount).toBeGreaterThanOrEqual(6);
          expect(s.score).toBeGreaterThanOrEqual(60);
        }
      } finally {
        destroyBowlingStrike(s);
      }
    }
  });

  it("runs cleanly until duration end with clamped score", () => {
    const s = createBowlingStrikeState(2);
    try {
      startBowlingStrike(s);
      for (let i = 0; i < 40; i += 1) {
        stepBowlingStrike(s, 0.06);
        if (s.phase === "ended") break;
      }
      expect(s.phase).toBe("ended");
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(2000);
    } finally {
      destroyBowlingStrike(s);
    }
  });
});
