import { describe, expect, it } from "vitest";
import {
  COURT_TOP,
  PLAYER_Y,
  createPingpongRallyState,
  engineParamsSchema,
  movePlayerPaddle,
  pingpongRallyManifest,
  resolvePingpongRallySkin,
  startPingpongRally,
  stepPingpongRally,
} from "../src/index.js";

describe("pingpong-rally score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(pingpongRallyManifest.engineId).toBe("pingpong-rally");
    expect(pingpongRallyManifest.mode).toBe("score");
    expect(pingpongRallyManifest.logicalWidth).toBe(750);
    expect(pingpongRallyManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: "x" }).success).toBe(false);
    expect(resolvePingpongRallySkin({ themePrimary: "#FF2233" }).themePrimary).toBe("#FF2233");
  });

  it("triggers golden smash on sweet-spot return and awards bonus when beating AI", () => {
    const state = createPingpongRallyState(30);
    startPingpongRally(state);
    state.serveTimer = 0;
    movePlayerPaddle(state, 375);

    // Ball heading straight to sweet spot center of player paddle
    state.ballX = 375;
    state.ballY = PLAYER_Y - 22;
    state.ballVx = 0;
    state.ballVy = 550;

    const hit = stepPingpongRally(state, 0.03);
    expect(hit.playerReturned).toBe(true);
    expect(hit.smashTriggered).toBe(true);
    expect(state.smashActive).toBe(true);
    expect(hit.scoreDelta).toBeGreaterThanOrEqual(25);
    expect(state.ballVy).toBeLessThan(0);

    // Now test ball beating AI past top baseline
    state.aiX = 200;
    state.ballX = 560;
    state.ballY = COURT_TOP - 5;
    state.ballVx = 0;
    state.ballVy = -600;
    const winRes = stepPingpongRally(state, 0.04);
    expect(winRes.aiBeaten).toBe(true);
    expect(winRes.scoreDelta).toBe(35);
  });

  it("finishes at durationSec and clamps score within [0, 2000]", () => {
    const state = createPingpongRallyState(2);
    startPingpongRally(state);
    state.score = 1990;
    state.serveTimer = 0;
    state.ballX = 560;
    state.ballY = COURT_TOP - 6;
    state.ballVy = -500;

    for (let i = 0; i < 60; i += 1) {
      stepPingpongRally(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
