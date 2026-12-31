import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export interface BowlingPin {
  readonly id: number;
  readonly homeX: number;
  readonly homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  down: boolean;
}

export interface BowlingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface BowlingBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface BowlingStrikeState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  aimX: number;
  aimDir: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  ballAngle: number;
  rolling: boolean;
  rollElapsedSec: number;
  pitWaitSec: number;
  resetTimer: number;
  pins: BowlingPin[];
  popups: BowlingPopup[];
  bannerText: string;
  bannerTimer: number;
}

export interface BowlingStepResult {
  readonly scoreDelta: number;
  readonly pinsKnocked: number;
  readonly strike: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly BowlingBurstPoint[];
}

export const LANE_LEFT = 175;
export const LANE_RIGHT = 575;
export const LANE_TOP = 72;
export const LANE_BOTTOM = 840;
export const BALL_RADIUS = 34;
export const PIN_RADIUS = 19;
export const MAX_SCORE = 2000;

const VELOCITY_SCALE = 1 / 60;

interface BowlingPhysicsBinding {
  readonly world: PhysicsWorld2D;
  ballBodyId: number | null;
  readonly pinBodyIdByPinId: Map<number, number>;
  readonly pinIdByBodyId: Map<number, number>;
  readonly struckPinIds: Set<number>;
}

const physicsBindings = new WeakMap<BowlingStrikeState, BowlingPhysicsBinding>();

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: BowlingStrikeState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function freshPins(): BowlingPin[] {
  const pins: BowlingPin[] = [];
  const rows = [
    { y: 150, xs: [275, 342, 408, 475] },
    { y: 205, xs: [308, 375, 442] },
    { y: 260, xs: [342, 408] },
    { y: 315, xs: [375] },
  ];
  let id = 1;
  for (const r of rows) {
    for (const x of r.xs) {
      pins.push({
        id: id++,
        homeX: x,
        homeY: r.y,
        x,
        y: r.y,
        vx: 0,
        vy: 0,
        angle: 0,
        down: false,
      });
    }
  }
  return pins;
}

function createLanePhysicsBinding(): BowlingPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
  });

  const wallT = 40;
  const laneH = LANE_BOTTOM - LANE_TOP + 120;
  const laneCenterY = (LANE_TOP + LANE_BOTTOM) / 2;

  world.addRect({
    x: LANE_LEFT - wallT / 2,
    y: laneCenterY,
    width: wallT,
    height: laneH,
    label: "lane-left",
    isStatic: true,
    restitution: 0.55,
    friction: 0.04,
  });
  world.addRect({
    x: LANE_RIGHT + wallT / 2,
    y: laneCenterY,
    width: wallT,
    height: laneH,
    label: "lane-right",
    isStatic: true,
    restitution: 0.55,
    friction: 0.04,
  });
  world.addRect({
    x: (LANE_LEFT + LANE_RIGHT) / 2,
    y: LANE_TOP - wallT / 2,
    width: LANE_RIGHT - LANE_LEFT + wallT * 2,
    height: wallT,
    label: "lane-pit",
    isStatic: true,
    restitution: 0.4,
    friction: 0.08,
  });

  const binding: BowlingPhysicsBinding = {
    world,
    ballBodyId: null,
    pinBodyIdByPinId: new Map<number, number>(),
    pinIdByBodyId: new Map<number, number>(),
    struckPinIds: new Set<number>(),
  };

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      const pinA = binding.pinIdByBodyId.get(pair.bodyAId);
      const pinB = binding.pinIdByBodyId.get(pair.bodyBId);
      if (pinA !== undefined) binding.struckPinIds.add(pinA);
      if (pinB !== undefined) binding.struckPinIds.add(pinB);
    }
  });

  return binding;
}

function resetLaneRackInWorld(
  state: BowlingStrikeState,
  binding: BowlingPhysicsBinding,
): void {
  if (binding.ballBodyId !== null) {
    binding.world.removeBody(binding.ballBodyId);
    binding.ballBodyId = null;
  }
  for (const bodyId of binding.pinBodyIdByPinId.values()) {
    binding.world.removeBody(bodyId);
  }
  binding.pinBodyIdByPinId.clear();
  binding.pinIdByBodyId.clear();
  binding.struckPinIds.clear();

  for (const pin of state.pins) {
    const bodyId = binding.world.addCircle({
      x: pin.x,
      y: pin.y,
      radius: PIN_RADIUS,
      label: `pin-${pin.id}`,
      restitution: 0.86,
      friction: 0.03,
      frictionAir: 0.016,
      density: 0.001,
    });
    binding.pinBodyIdByPinId.set(pin.id, bodyId);
    binding.pinIdByBodyId.set(bodyId, pin.id);
  }
}

function ensureBinding(state: BowlingStrikeState): BowlingPhysicsBinding {
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createLanePhysicsBinding();
    physicsBindings.set(state, binding);
    resetLaneRackInWorld(state, binding);
  }
  return binding;
}

function resetBinding(state: BowlingStrikeState): BowlingPhysicsBinding {
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    physicsBindings.delete(state);
  }
  const next = createLanePhysicsBinding();
  physicsBindings.set(state, next);
  resetLaneRackInWorld(state, next);
  return next;
}

export function createBowlingStrikeState(durationSec = 30): BowlingStrikeState {
  const state: BowlingStrikeState = {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    aimX: 375,
    aimDir: 1,
    ballX: 375,
    ballY: 790,
    ballVx: 0,
    ballVy: 0,
    ballAngle: 0,
    rolling: false,
    rollElapsedSec: 0,
    pitWaitSec: 0,
    resetTimer: 0,
    pins: freshPins(),
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
  ensureBinding(state);
  return state;
}

export function destroyBowlingStrike(state: BowlingStrikeState): void {
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    physicsBindings.delete(state);
  }
}

export function startBowlingStrike(s: BowlingStrikeState): void {
  s.phase = "playing";
  s.score = 0;
  s.combo = 0;
  s.elapsedSec = 0;
  s.aimX = 375;
  s.aimDir = 1;
  s.ballX = 375;
  s.ballY = 790;
  s.ballVx = 0;
  s.ballVy = 0;
  s.ballAngle = 0;
  s.rolling = false;
  s.rollElapsedSec = 0;
  s.pitWaitSec = 0;
  s.resetTimer = 0;
  s.pins = freshPins();
  s.popups = [];
  s.bannerText = "";
  s.bannerTimer = 0;
  resetBinding(s);
}

export function rollBowlingBall(
  s: BowlingStrikeState,
  targetX?: number,
): boolean {
  if (s.phase !== "playing" || s.rolling || s.resetTimer > 0) return false;
  const tx =
    targetX !== undefined ? clamp(targetX, LANE_LEFT + 38, LANE_RIGHT - 38) : s.aimX;
  const dx = tx - s.ballX;
  const dy = 140 - s.ballY;
  const len = Math.hypot(dx, dy) || 1;
  const speed = 1080;
  s.ballVx = (dx / len) * speed;
  s.ballVy = (dy / len) * speed;
  s.rolling = true;
  s.rollElapsedSec = 0;
  s.pitWaitSec = 0;

  const binding = ensureBinding(s);
  if (binding.ballBodyId !== null) {
    binding.world.removeBody(binding.ballBodyId);
    binding.ballBodyId = null;
  }
  const ballId = binding.world.addCircle({
    x: s.ballX,
    y: s.ballY,
    radius: BALL_RADIUS,
    label: "bowling-ball",
    restitution: 0.72,
    friction: 0.02,
    frictionAir: 0.003,
    density: 0.0095,
  });
  binding.world.setVelocity(
    ballId,
    s.ballVx * VELOCITY_SCALE,
    s.ballVy * VELOCITY_SCALE,
  );
  binding.ballBodyId = ballId;
  return true;
}

export function stepBowlingStrike(
  s: BowlingStrikeState,
  dt: number,
): BowlingStepResult {
  if (s.phase !== "playing") {
    return {
      scoreDelta: 0,
      pinsKnocked: 0,
      strike: false,
      ended: false,
      burstPoints: [],
    };
  }

  let delta = 0;
  let pinsKnocked = 0;
  let strike = false;
  const burstPoints: BowlingBurstPoint[] = [];

  s.elapsedSec += dt;
  s.bannerTimer = Math.max(0, s.bannerTimer - dt);

  for (let i = s.popups.length - 1; i >= 0; i -= 1) {
    const p = s.popups[i]!;
    p.timer -= dt;
    p.y -= 44 * dt;
    if (p.timer <= 0) s.popups.splice(i, 1);
  }

  const binding = ensureBinding(s);

  if (s.resetTimer > 0) {
    s.resetTimer -= dt;
    binding.world.step(dt);
    for (const pin of s.pins) {
      const bodyId = binding.pinBodyIdByPinId.get(pin.id);
      if (bodyId === undefined) continue;
      const snap = binding.world.getBody(bodyId);
      if (snap) {
        pin.x = snap.x;
        pin.y = snap.y;
        pin.vx = snap.vx / VELOCITY_SCALE;
        pin.vy = snap.vy / VELOCITY_SCALE;
        pin.angle = snap.angle;
      }
    }
    if (s.resetTimer <= 0) {
      s.pins = freshPins();
      s.ballX = s.aimX;
      s.ballY = 790;
      s.ballVx = 0;
      s.ballVy = 0;
      s.ballAngle = 0;
      resetLaneRackInWorld(s, binding);
    }
  } else if (!s.rolling) {
    s.aimX += s.aimDir * 300 * dt;
    if (s.aimX > 530) {
      s.aimX = 530;
      s.aimDir = -1;
    }
    if (s.aimX < 220) {
      s.aimX = 220;
      s.aimDir = 1;
    }
    s.ballX = s.aimX;
  } else {
    s.rollElapsedSec += dt;
    const substeps = dt > 1 / 45 ? 3 : 2;
    const subDt = dt / substeps;

    for (let step = 0; step < substeps; step += 1) {
      binding.world.step(subDt);

      if (binding.ballBodyId !== null) {
        const bSnap = binding.world.getBody(binding.ballBodyId);
        if (bSnap) {
          s.ballX = bSnap.x;
          s.ballY = bSnap.y;
          s.ballVx = bSnap.vx / VELOCITY_SCALE;
          s.ballVy = bSnap.vy / VELOCITY_SCALE;
          s.ballAngle += (Math.hypot(s.ballVx, s.ballVy) * subDt) / BALL_RADIUS;
        }
      }

      for (const pin of s.pins) {
        const bodyId = binding.pinBodyIdByPinId.get(pin.id);
        if (bodyId === undefined) continue;
        const pSnap = binding.world.getBody(bodyId);
        if (!pSnap) continue;
        pin.x = pSnap.x;
        pin.y = pSnap.y;
        pin.vx = pSnap.vx / VELOCITY_SCALE;
        pin.vy = pSnap.vy / VELOCITY_SCALE;
        pin.angle = pSnap.angle;

        if (!pin.down) {
          const disp = Math.hypot(pin.x - pin.homeX, pin.y - pin.homeY);
          const speed = Math.hypot(pin.vx, pin.vy);
          if (
            binding.struckPinIds.has(pin.id) ||
            disp > 10 ||
            speed > 75
          ) {
            pin.down = true;
            pinsKnocked += 1;
            const gain = addScore(s, 10);
            delta += gain;
            burstPoints.push({
              x: pin.x,
              y: pin.y,
              color: "#22D3EE",
              major: false,
            });
            s.popups.push({
              x: clamp(pin.x, 210, 540),
              y: clamp(pin.y - 12, 110, 760),
              text: `+${gain}`,
              color: "#FEF08A",
              timer: 0.55,
              maxTimer: 0.55,
            });
          }
        }
      }
    }

    const downCount = s.pins.filter((p) => p.down).length;
    const hitPit = s.ballY <= LANE_TOP + BALL_RADIUS + 18;
    if (hitPit) {
      s.pitWaitSec += dt;
    }

    const shouldSettle =
      downCount === s.pins.length ||
      s.pitWaitSec >= 0.28 ||
      s.rollElapsedSec >= 1.25;

    if (shouldSettle) {
      s.rolling = false;
      if (binding.ballBodyId !== null) {
        binding.world.removeBody(binding.ballBodyId);
        binding.ballBodyId = null;
      }
      if (downCount === 10) {
        strike = true;
        s.combo += 1;
        const bonus = addScore(s, 40 + Math.min(20, (s.combo - 1) * 5));
        delta += bonus;
        s.bannerText = `STRIKE 全中! +${bonus}`;
        s.bannerTimer = 0.9;
        burstPoints.push({ x: 375, y: 230, color: "#FACC15", major: true });
      } else if (downCount >= 8) {
        s.combo += 1;
        const bonus = addScore(s, 25);
        delta += bonus;
        s.bannerText = `好球连击! +${bonus}`;
        s.bannerTimer = 0.8;
        burstPoints.push({ x: 375, y: 230, color: "#EC4899", major: true });
      } else {
        s.combo = 0;
      }
      s.resetTimer = 0.5;
    }
  }

  if (s.elapsedSec >= s.durationSec) {
    s.phase = "ended";
    return {
      scoreDelta: delta,
      pinsKnocked,
      strike,
      ended: true,
      burstPoints,
    };
  }
  return {
    scoreDelta: delta,
    pinsKnocked,
    strike,
    ended: false,
    burstPoints,
  };
}
