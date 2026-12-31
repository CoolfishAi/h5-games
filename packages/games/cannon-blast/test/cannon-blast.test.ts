import { describe, expect, it } from "vitest";
import {
  CANNON_X,
  DEFAULT_CANNON_BLAST_SKIN,
  aimCannonAt,
  cannonBlastManifest,
  createCannonBlastState,
  engineParamsSchema,
  fireCannonBall,
  resolveCannonBlastSkin,
  startCannonBlast,
  stepCannonBlast,
} from "../src/index.js";

describe("cannon-blast score engine", () => {
  it("declares score manifest, strict params schema, and resolves canonical skin", () => {
    expect(cannonBlastManifest.engineId).toBe("cannon-blast");
    expect(cannonBlastManifest.mode).toBe("score");
    expect(cannonBlastManifest.logicalWidth).toBe(750);
    expect(cannonBlastManifest.logicalHeight).toBe(900);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: true }).success).toBe(false);
    expect(resolveCannonBlastSkin({ themePrimary: "#818CF8" }).themePrimary).toBe("#818CF8");
    expect(resolveCannonBlastSkin({ cannonImage: "" }).cannonImage).toBe("");
    expect(resolveCannonBlastSkin({}).cannonImage).toBe(DEFAULT_CANNON_BLAST_SKIN.cannonImage);
  });

  it("aims, fires rainbow balls, shatters crates (+15) and golden chests (+35) with combos, and auto-respawns cleared waves", () => {
    const state = createCannonBlastState(30);
    startCannonBlast(state);

    // Replace blocks with one crate and one golden chest directly above cannon
    state.blocks = [
      { id: 1, kind: "crate", x: CANNON_X - 45, y: 520, w: 90, h: 48, color: "#38BDF8", destroyed: false },
      { id: 2, kind: "chest", x: CANNON_X - 45, y: 420, w: 90, h: 48, color: "#FACC15", destroyed: false },
    ];
    aimCannonAt(state, CANNON_X, 300);
    expect(fireCannonBall(state)).toBe(true);

    // Step until crate is shattered
    let hitCrate = false;
    for (let i = 0; i < 30; i += 1) {
      const res = stepCannonBlast(state, 0.02);
      if (res.destroyedCrate) {
        hitCrate = true;
        break;
      }
    }
    expect(hitCrate).toBe(true);
    expect(state.score).toBe(15);
    expect(state.combo).toBe(1);

    // Wait out fire cooldown and shoot the remaining golden chest to clear wave 1
    state.fireCooldown = 0;
    state.balls = [];
    aimCannonAt(state, CANNON_X, 200);
    expect(fireCannonBall(state)).toBe(true);

    let hitChest = false;
    let clearedWave = false;
    for (let i = 0; i < 35; i += 1) {
      const res = stepCannonBlast(state, 0.02);
      if (res.destroyedChest) hitChest = true;
      if (res.waveCleared) {
        clearedWave = true;
        break;
      }
    }
    expect(hitChest).toBe(true);
    expect(clearedWave).toBe(true);
    expect(state.wave).toBe(2);
    expect(state.blocks.length).toBeGreaterThan(10);
    expect(state.score).toBe(53); // 15 + (35 + 3 combo bonus)
  });

  it("finishes at durationSec and clamps score to [0, 2000]", () => {
    const state = createCannonBlastState(2);
    startCannonBlast(state);
    state.score = 1992;
    state.blocks = [
      { id: 9, kind: "chest", x: CANNON_X - 45, y: 650, w: 90, h: 48, color: "#FACC15", destroyed: false },
    ];
    aimCannonAt(state, CANNON_X, 300);
    fireCannonBall(state);

    for (let i = 0; i < 60; i += 1) {
      stepCannonBlast(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
