import { describe, expect, it } from "vitest";
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  BALL_SPEED,
  CANNON_X,
  DEFAULT_CANNON_BLAST_SKIN,
  aimCannonAt,
  cannonBlastManifest,
  createCannonBlastState,
  destroyCannonBlast,
  engineParamsSchema,
  fireCannonBall,
  resolveCannonBlastSkin,
  startCannonBlast,
  stepCannonBlast,
} from "../src/index.js";
import { renderCannonBlast } from "../src/renderer.js";

describe("cannon-blast score engine", () => {
  it("declares heavy score manifest, strict params schema, and resolves canonical skin", () => {
    expect(cannonBlastManifest.engineId).toBe("cannon-blast");
    expect(cannonBlastManifest.mode).toBe("score");
    expect(cannonBlastManifest.tier).toBe("heavy");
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

  it("ricochets cannonballs off Matter.js arena walls and spawns rotating gravity-driven debris on shatter", () => {
    const state = createCannonBlastState(30);
    try {
      startCannonBlast(state);
      // Keep one distant crate so wave doesn't auto-clear during wall ricochet test
      state.blocks = [
        { id: 50, kind: "crate", x: 590, y: 220, w: 90, h: 48, color: "#38BDF8", destroyed: false },
      ];
      aimCannonAt(state, ARENA_LEFT, 540);
      expect(fireCannonBall(state)).toBe(true);
      expect(state.balls[0]!.vx).toBeLessThan(0);

      let bouncedLeft = false;
      for (let i = 0; i < 60; i += 1) {
        const res = stepCannonBlast(state, 1 / 60);
        if (res.bouncedWall) {
          bouncedLeft = true;
          break;
        }
      }
      expect(bouncedLeft).toBe(true);
      const ball = state.balls[0]!;
      expect(ball.vx).toBeGreaterThan(0);
      expect(ball.bouncesLeft).toBe(6);
      expect(ball.x).toBeGreaterThanOrEqual(ARENA_LEFT);
      expect(ball.x).toBeLessThanOrEqual(ARENA_RIGHT);
      expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(BALL_SPEED, -1);

      // Shatter a crate and verify Matter.js debris tumbles and falls under gravity
      state.balls = [];
      state.fireCooldown = 0;
      state.blocks = [
        { id: 51, kind: "crate", x: CANNON_X - 45, y: 460, w: 90, h: 48, color: "#38BDF8", destroyed: false },
        { id: 52, kind: "chest", x: 590, y: 200, w: 90, h: 48, color: "#FACC15", destroyed: false },
      ];
      aimCannonAt(state, CANNON_X, 200);
      expect(fireCannonBall(state)).toBe(true);

      let shattered = false;
      for (let i = 0; i < 40; i += 1) {
        const res = stepCannonBlast(state, 1 / 60);
        if (res.destroyedCrate) {
          shattered = true;
          break;
        }
      }
      expect(shattered).toBe(true);
      expect(state.debris.length).toBeGreaterThanOrEqual(4);

      const initialDebris = new Map(
        state.debris.map((d) => [d.id, { y: d.y, angle: d.angle }]),
      );
      for (let i = 0; i < 30; i += 1) {
        stepCannonBlast(state, 1 / 60);
      }

      let maxDropY = 0;
      let maxAngleDelta = 0;
      for (const piece of state.debris) {
        const init = initialDebris.get(piece.id);
        if (!init) continue;
        maxDropY = Math.max(maxDropY, piece.y - init.y);
        maxAngleDelta = Math.max(maxAngleDelta, Math.abs(piece.angle - init.angle));
      }
      expect(maxDropY).toBeGreaterThan(20);
      expect(maxAngleDelta).toBeGreaterThan(0.05);

      // Verify rendering works cleanly without ctx.roundRect while debris and balls are active
      const noop = () => {};
      const grad = { addColorStop: noop };
      const ctxWithoutRoundRect = {
        save: noop,
        restore: noop,
        clearRect: noop,
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        fillRect: noop,
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        arcTo: noop,
        closePath: noop,
        arc: noop,
        fill: noop,
        stroke: noop,
        translate: noop,
        rotate: noop,
        fillText: noop,
        strokeText: noop,
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        font: "",
        textAlign: "center",
        textBaseline: "middle",
        globalAlpha: 1,
      } as unknown as CanvasRenderingContext2D;

      expect(() =>
        renderCannonBlast(ctxWithoutRoundRect, state, DEFAULT_CANNON_BLAST_SKIN),
      ).not.toThrow();

      // Reusing an existing ball ID with a larger radius rebuilds its Matter.js collider
      state.balls = [
        {
          id: 1,
          x: 200,
          y: 550,
          vx: -980,
          vy: 0,
          angle: 0,
          radius: 17,
          hue: 0,
          bouncesLeft: 5,
          hitStreak: 0,
          trail: [],
        },
      ];
      stepCannonBlast(state, 1 / 60);
      state.balls = [
        {
          id: 1,
          x: ARENA_LEFT + 55,
          y: 550,
          vx: -980,
          vy: 0,
          angle: 0,
          radius: 50,
          hue: 0,
          bouncesLeft: 5,
          hitStreak: 0,
          trail: [],
        },
      ];
      const radiusBounce = stepCannonBlast(state, 1 / 60);
      expect(radiusBounce.bouncedWall).toBe(true);
      expect(state.balls[0]!.vx).toBeGreaterThan(0);
    } finally {
      destroyCannonBlast(state);
      destroyCannonBlast(state);
    }
  });
});
