import { describe, expect, it } from "vitest";
import {
  SKATE_GROUND_Y,
  createSkateboardJumpState,
  engineParamsSchema,
  resolveSkateboardJumpSkin,
  skateboardJumpManifest,
  startSkateboardJump,
  stepSkateboardJump,
  triggerSkateboardJump,
} from "../src/index.js";

describe("skateboard-jump score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(skateboardJumpManifest.engineId).toBe("skateboard-jump");
    expect(skateboardJumpManifest.mode).toBe("score");
    expect(skateboardJumpManifest.logicalWidth).toBe(750);
    expect(skateboardJumpManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);
    expect(resolveSkateboardJumpSkin({ accentColor: "#FFEE00" }).accentColor).toBe("#FFEE00");
  });

  it("supports jump and double-jump kickflip, collects lightning cans, and clears obstacles", () => {
    const state = createSkateboardJumpState(30);
    startSkateboardJump(state);

    const first = triggerSkateboardJump(state);
    expect(first).toEqual({ jumped: true, isDoubleJump: false });
    const second = triggerSkateboardJump(state);
    expect(second).toEqual({ jumped: true, isDoubleJump: true });
    expect(state.spinning).toBe(true);
    // Third jump before landing is ignored
    expect(triggerSkateboardJump(state).jumped).toBe(false);

    // Place a lightning can right on the skater and an obstacle just behind to test scoring
    state.cans.push({ id: 99, x: state.skaterX + 10, y: state.skaterY - 40, baseY: state.skaterY - 40, phaseOffset: 0, collected: false });
    state.obstacles.push({ id: 98, kind: "cone", x: state.skaterX - 60, w: 46, h: 66, cleared: false, hit: false });
    const res = stepSkateboardJump(state, 0.05);
    expect(res.collectedCan).toBe(true);
    expect(res.clearedObstacle).toBe(true);
    expect(res.scoreDelta).toBeGreaterThanOrEqual(35);
    expect(state.score).toBeGreaterThanOrEqual(35);
  });

  it("resets combo on obstacle collision without ending early and clamps score to [0, 2000]", () => {
    const state = createSkateboardJumpState(2);
    startSkateboardJump(state);
    state.combo = 4;
    state.skaterY = SKATE_GROUND_Y;
    state.obstacles = [{ id: 1, kind: "cone", x: state.skaterX + 10, w: 46, h: 66, cleared: false, hit: false }];

    const hitRes = stepSkateboardJump(state, 0.04);
    expect(hitRes.hitObstacle).toBe(true);
    expect(state.combo).toBe(0);
    expect(state.phase).toBe("playing");

    state.score = 1998;
    state.cans.push({ id: 2, x: state.skaterX, y: state.skaterY - 46, baseY: state.skaterY - 46, phaseOffset: 0, collected: false });
    for (let i = 0; i < 60; i += 1) {
      stepSkateboardJump(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
