import { describe, expect, it } from "vitest";
import {
  BILLIARDS_POCKETS,
  billiardsShotManifest,
  createBilliardsShotState,
  engineParamsSchema,
  resolveBilliardsShotSkin,
  shootBilliardsCue,
  shootBilliardsTowardNearest,
  startBilliardsShot,
  stepBilliardsShot,
} from "../src/index.js";

describe("billiards-shot score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(billiardsShotManifest.engineId).toBe("billiards-shot");
    expect(billiardsShotManifest.mode).toBe("score");
    expect(billiardsShotManifest.logicalWidth).toBe(750);
    expect(billiardsShotManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveBilliardsShotSkin({ themePrimary: "#00AA77" }).themePrimary).toBe("#00AA77");
  });

  it("scores when pocketing a target ball and gives bonus for golden 8-ball", () => {
    const state = createBilliardsShotState(30);
    startBilliardsShot(state);
    const pocket = BILLIARDS_POCKETS[0]!;
    const goldenBall = state.balls.find((b) => b.golden)!;
    // Place golden ball right near top-left pocket and shoot directly into it
    goldenBall.x = pocket.x + 26;
    goldenBall.y = pocket.y + 26;
    goldenBall.vx = -220;
    goldenBall.vy = -220;
    state.shotInProgress = true;

    let totalDelta = 0;
    for (let i = 0; i < 20; i += 1) {
      const res = stepBilliardsShot(state, 0.05);
      totalDelta += res.scoreDelta;
    }
    expect(goldenBall.pocketed).toBe(true);
    expect(totalDelta).toBeGreaterThanOrEqual(40);
    expect(state.score).toBeGreaterThanOrEqual(40);
    expect(state.combo).toBeGreaterThanOrEqual(1);
  });

  it("supports shooting toward nearest ball, ends on duration, and clamps score within [0, 2000]", () => {
    const state = createBilliardsShotState(2);
    startBilliardsShot(state);
    expect(shootBilliardsTowardNearest(state)).toBe(true);
    expect(shootBilliardsCue(state)).toBe(false);

    state.score = 1995;
    const pocket = BILLIARDS_POCKETS[1]!;
    const target = state.balls[1]!;
    target.x = pocket.x - 10;
    target.y = pocket.y + 10;
    target.vx = 180;
    target.vy = -180;

    for (let i = 0; i < 60; i += 1) {
      stepBilliardsShot(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
