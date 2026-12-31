import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export const COURSE_LEFT = 76;
export const COURSE_RIGHT = 674;
export const COURSE_TOP = 66;
export const COURSE_BOTTOM = 854;
export const TEE_X = 375;
export const TEE_Y = 760;
export const BALL_RADIUS = 18;
export const HOLE_RADIUS = 32;
export const BUMPER_RADIUS = 28;
export const MAX_SCORE = 2000;

const SUBSTEP_SEC = 1 / 120;
const VELOCITY_SCALE = 1 / 60;
const MAX_BALL_SPEED = 1120;
const STOP_SPEED_THRESHOLD = 28;
const SAND_EXTRA_DRAG_PER_SEC = 0.14;
const WALL_THICKNESS = 40;

export interface GolfAngledWall {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
}

export interface GolfSandZone {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface GolfPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface GolfRing {
  x: number;
  y: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface GolfBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface GolfPuttState {
  phase: "idle" | "playing" | "ended";
  paused: boolean;
  destroyed: boolean;
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  ballAngle: number;
  moving: boolean;
  inSand: boolean;
  aiming: boolean;
  aimX: number;
  aimY: number;
  aimPower: number;
  holeX: number;
  holeY: number;
  bumperX: number;
  bumperY: number;
  angledWall: GolfAngledWall;
  sandZone: GolfSandZone;
  bouncesThisShot: number;
  holesSunk: number;
  bannerText: string;
  bannerTimer: number;
  rngState: number;
  popups: GolfPopup[];
  rings: GolfRing[];
}

export interface GolfPuttStepResult {
  readonly scoreDelta: number;
  readonly ended: boolean;
  readonly sunk: boolean;
  readonly collided: boolean;
  readonly inSand: boolean;
  readonly burstPoints: readonly GolfBurstPoint[];
}

interface SyncedBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface SyncedObstacle {
  bumperX: number;
  bumperY: number;
  wallX: number;
  wallY: number;
  wallAngle: number;
}

interface GolfPhysicsBinding {
  readonly world: PhysicsWorld2D;
  ballBodyId: number | null;
  bumperBodyId: number | null;
  angledWallBodyId: number | null;
  lastBall: SyncedBall | null;
  lastObstacle: SyncedObstacle | null;
  physicsAccumSec: number;
  collidedThisStep: boolean;
  sandParticleCooldown: number;
}

const physicsBindings = new WeakMap<GolfPuttState, GolfPhysicsBinding>();

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function nextRand(state: GolfPuttState): number {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 0xffffffff;
}

function addScore(state: GolfPuttState, points: number): number {
  const prev = state.score;
  state.score = clamp(state.score + Math.round(points), 0, MAX_SCORE);
  return state.score - prev;
}

function createCourseWorld(): GolfPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });

  const halfWall = WALL_THICKNESS / 2;
  const courseW = COURSE_RIGHT - COURSE_LEFT;
  const courseH = COURSE_BOTTOM - COURSE_TOP;
  const wallOpts = {
    isStatic: true,
    restitution: 0.86,
    friction: 0.03,
  };

  // Perimeter course rails
  world.addRect({
    ...wallOpts,
    label: "wall-top",
    x: (COURSE_LEFT + COURSE_RIGHT) / 2,
    y: COURSE_TOP - halfWall,
    width: courseW + WALL_THICKNESS * 2,
    height: WALL_THICKNESS,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-bottom",
    x: (COURSE_LEFT + COURSE_RIGHT) / 2,
    y: COURSE_BOTTOM + halfWall,
    width: courseW + WALL_THICKNESS * 2,
    height: WALL_THICKNESS,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-left",
    x: COURSE_LEFT - halfWall,
    y: (COURSE_TOP + COURSE_BOTTOM) / 2,
    width: WALL_THICKNESS,
    height: courseH + WALL_THICKNESS * 2,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-right",
    x: COURSE_RIGHT + halfWall,
    y: (COURSE_TOP + COURSE_BOTTOM) / 2,
    width: WALL_THICKNESS,
    height: courseH + WALL_THICKNESS * 2,
  });

  // 45-degree angled corner bumpers for crisp bank shots
  const cornerSpecs: readonly {
    readonly x: number;
    readonly y: number;
    readonly angle: number;
    readonly label: string;
  }[] = [
    { x: COURSE_LEFT + 14, y: COURSE_TOP + 14, angle: -Math.PI / 4, label: "corner-tl" },
    { x: COURSE_RIGHT - 14, y: COURSE_TOP + 14, angle: Math.PI / 4, label: "corner-tr" },
    { x: COURSE_LEFT + 14, y: COURSE_BOTTOM - 14, angle: Math.PI / 4, label: "corner-bl" },
    { x: COURSE_RIGHT - 14, y: COURSE_BOTTOM - 14, angle: -Math.PI / 4, label: "corner-br" },
  ];
  for (const corner of cornerSpecs) {
    world.addRect({
      isStatic: true,
      restitution: 0.9,
      friction: 0.02,
      label: corner.label,
      x: corner.x,
      y: corner.y,
      width: 68,
      height: 16,
      angle: corner.angle,
    });
  }

  const binding: GolfPhysicsBinding = {
    world,
    ballBodyId: null,
    bumperBodyId: null,
    angledWallBodyId: null,
    lastBall: null,
    lastObstacle: null,
    physicsAccumSec: 0,
    collidedThisStep: false,
    sandParticleCooldown: 0,
  };

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      if (pair.labelA === "golf-ball" || pair.labelB === "golf-ball") {
        binding.collidedThisStep = true;
        break;
      }
    }
  });

  return binding;
}

function ensureBinding(state: GolfPuttState): GolfPhysicsBinding | null {
  if (state.destroyed) return null;
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createCourseWorld();
    physicsBindings.set(state, binding);
  }
  return binding;
}

function rebuildBinding(state: GolfPuttState): GolfPhysicsBinding | null {
  if (state.destroyed) return null;
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    physicsBindings.delete(state);
  }
  const next = createCourseWorld();
  physicsBindings.set(state, next);
  return next;
}

function rebuildObstacles(
  state: GolfPuttState,
  binding: GolfPhysicsBinding,
): void {
  if (binding.bumperBodyId !== null) {
    binding.world.removeBody(binding.bumperBodyId);
    binding.bumperBodyId = null;
  }
  if (binding.angledWallBodyId !== null) {
    binding.world.removeBody(binding.angledWallBodyId);
    binding.angledWallBodyId = null;
  }

  binding.bumperBodyId = binding.world.addCircle({
    x: state.bumperX,
    y: state.bumperY,
    radius: BUMPER_RADIUS,
    label: "bumper",
    isStatic: true,
    restitution: 0.92,
    friction: 0.02,
  });

  binding.angledWallBodyId = binding.world.addRect({
    x: state.angledWall.x,
    y: state.angledWall.y,
    width: state.angledWall.width,
    height: state.angledWall.height,
    angle: state.angledWall.angle,
    label: "angled-wall",
    isStatic: true,
    restitution: 0.88,
    friction: 0.02,
  });

  binding.lastObstacle = {
    bumperX: state.bumperX,
    bumperY: state.bumperY,
    wallX: state.angledWall.x,
    wallY: state.angledWall.y,
    wallAngle: state.angledWall.angle,
  };
}

function ensureBallBody(
  state: GolfPuttState,
  binding: GolfPhysicsBinding,
): number {
  if (binding.ballBodyId !== null) {
    return binding.ballBodyId;
  }
  const id = binding.world.addCircle({
    x: state.ballX,
    y: state.ballY,
    radius: BALL_RADIUS,
    label: "golf-ball",
    restitution: 0.86,
    friction: 0.02,
    frictionAir: 0.016,
    density: 0.002,
  });
  binding.world.setVelocity(
    id,
    state.ballVx * VELOCITY_SCALE,
    state.ballVy * VELOCITY_SCALE,
  );
  binding.ballBodyId = id;
  binding.lastBall = {
    x: state.ballX,
    y: state.ballY,
    vx: state.ballVx,
    vy: state.ballVy,
  };
  return id;
}

function syncStateToWorld(
  state: GolfPuttState,
  binding: GolfPhysicsBinding,
): void {
  const obs = binding.lastObstacle;
  if (
    !obs ||
    Math.abs(obs.bumperX - state.bumperX) > 0.05 ||
    Math.abs(obs.bumperY - state.bumperY) > 0.05 ||
    Math.abs(obs.wallX - state.angledWall.x) > 0.05 ||
    Math.abs(obs.wallY - state.angledWall.y) > 0.05 ||
    Math.abs(obs.wallAngle - state.angledWall.angle) > 0.001
  ) {
    rebuildObstacles(state, binding);
  }

  const ballId = ensureBallBody(state, binding);
  const prev = binding.lastBall;
  if (
    !prev ||
    Math.abs(prev.x - state.ballX) > 0.05 ||
    Math.abs(prev.y - state.ballY) > 0.05
  ) {
    binding.world.setPosition(ballId, state.ballX, state.ballY);
  }
  if (
    !prev ||
    Math.abs(prev.vx - state.ballVx) > 0.05 ||
    Math.abs(prev.vy - state.ballVy) > 0.05
  ) {
    binding.world.setVelocity(
      ballId,
      state.ballVx * VELOCITY_SCALE,
      state.ballVy * VELOCITY_SCALE,
    );
  }
  binding.lastBall = {
    x: state.ballX,
    y: state.ballY,
    vx: state.ballVx,
    vy: state.ballVy,
  };
}

function resetBallToTee(
  state: GolfPuttState,
  binding: GolfPhysicsBinding | null,
): void {
  state.ballX = TEE_X;
  state.ballY = TEE_Y;
  state.ballVx = 0;
  state.ballVy = 0;
  state.ballAngle = 0;
  state.moving = false;
  state.inSand = false;
  state.bouncesThisShot = 0;
  if (binding) {
    if (binding.ballBodyId !== null) {
      binding.world.removeBody(binding.ballBodyId);
      binding.ballBodyId = null;
    }
    ensureBallBody(state, binding);
  }
}

function placeHole(
  state: GolfPuttState,
  binding: GolfPhysicsBinding | null,
): void {
  state.holeX = 185 + nextRand(state) * 380;
  state.holeY = 165 + nextRand(state) * 135;

  let bumperX = 215 + nextRand(state) * 320;
  let bumperY = 445 + nextRand(state) * 85;
  if (Math.hypot(bumperX - state.holeX, bumperY - state.holeY) < 130) {
    bumperY = 515;
  }
  state.bumperX = bumperX;
  state.bumperY = bumperY;

  const wallOnRight = bumperX < 375;
  const wallX = wallOnRight ? 545 : 205;
  const wallY = 345 + nextRand(state) * 55;
  state.angledWall = {
    x: wallX,
    y: wallY,
    width: 108,
    height: 18,
    angle: wallOnRight ? -0.46 : 0.46,
  };

  const sandOnRight = state.holeX < 375;
  state.sandZone = {
    x: sandOnRight ? 525 : 225,
    y: 595 + nextRand(state) * 45,
    radius: 56,
  };

  state.aiming = false;
  state.aimX = state.holeX;
  state.aimY = state.holeY;
  state.aimPower = 0.65;

  if (binding) {
    rebuildObstacles(state, binding);
  }
  resetBallToTee(state, binding);
}

export function createGolfPuttState(durationSec = 30): GolfPuttState {
  const safeDuration = Math.max(1, durationSec);
  const state: GolfPuttState = {
    phase: "idle",
    paused: false,
    destroyed: false,
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec: safeDuration,
    ballX: TEE_X,
    ballY: TEE_Y,
    ballVx: 0,
    ballVy: 0,
    ballAngle: 0,
    moving: false,
    inSand: false,
    aiming: false,
    aimX: TEE_X,
    aimY: 220,
    aimPower: 0.65,
    holeX: 375,
    holeY: 220,
    bumperX: 375,
    bumperY: 480,
    angledWall: { x: 545, y: 365, width: 108, height: 18, angle: -0.46 },
    sandZone: { x: 225, y: 610, radius: 56 },
    bouncesThisShot: 0,
    holesSunk: 0,
    bannerText: "",
    bannerTimer: 0,
    rngState: 20260564,
    popups: [],
    rings: [],
  };
  const binding = ensureBinding(state);
  placeHole(state, binding);
  return state;
}

export function startGolfPutt(state: GolfPuttState): void {
  if (state.destroyed) return;
  const binding = rebuildBinding(state);
  state.phase = "playing";
  state.paused = false;
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.holesSunk = 0;
  state.bannerText = "";
  state.bannerTimer = 0;
  state.rngState = 20260564;
  state.popups = [];
  state.rings = [];
  placeHole(state, binding);
}

export function pauseGolfPutt(state: GolfPuttState): void {
  if (state.destroyed) return;
  state.paused = true;
  state.aiming = false;
}

export function resumeGolfPutt(state: GolfPuttState): void {
  if (state.destroyed) return;
  state.paused = false;
}

export function resetGolfPutt(state: GolfPuttState): void {
  if (state.destroyed) return;
  startGolfPutt(state);
  state.phase = "idle";
  state.paused = false;
}

export function destroyGolfPutt(state: GolfPuttState): void {
  if (state.destroyed) return;
  state.destroyed = true;
  state.paused = false;
  state.aiming = false;
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    physicsBindings.delete(state);
  }
}

export function aimGolfPutt(
  state: GolfPuttState,
  targetX: number,
  targetY: number,
): boolean {
  if (state.destroyed || state.paused || state.phase !== "playing" || state.moving) {
    return false;
  }
  if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) {
    return false;
  }
  const dx = targetX - state.ballX;
  const dy = targetY - state.ballY;
  const dist = Math.hypot(dx, dy);
  state.aiming = true;
  state.aimX = clamp(targetX, COURSE_LEFT, COURSE_RIGHT);
  state.aimY = clamp(targetY, COURSE_TOP, COURSE_BOTTOM);
  state.aimPower = clamp(dist / 420, 0.35, 1);
  return true;
}

export function puttBall(
  state: GolfPuttState,
  targetX: number,
  targetY: number,
  speedOverride?: number,
): boolean {
  if (state.destroyed || state.paused || state.phase !== "playing" || state.moving) {
    return false;
  }
  if (
    !Number.isFinite(targetX) ||
    !Number.isFinite(targetY) ||
    (speedOverride !== undefined && !Number.isFinite(speedOverride))
  ) {
    return false;
  }
  const dx = targetX - state.ballX;
  const dy = targetY - state.ballY;
  const clampedDy = Math.abs(dx) < 1 && Math.abs(dy) < 1 ? -100 : dy;
  const dist = Math.hypot(dx, clampedDy) || 1;
  const speed =
    speedOverride !== undefined
      ? clamp(speedOverride, 180, MAX_BALL_SPEED)
      : clamp(dist * 1.85, 420, 980);

  state.ballVx = (dx / dist) * speed;
  state.ballVy = (clampedDy / dist) * speed;
  state.moving = true;
  state.aiming = false;
  state.bouncesThisShot = 0;

  const binding = ensureBinding(state);
  if (binding) {
    syncStateToWorld(state, binding);
  }
  return true;
}

export function stepGolfPutt(
  state: GolfPuttState,
  dt: number,
): GolfPuttStepResult {
  if (state.destroyed || state.paused || state.phase !== "playing") {
    return {
      scoreDelta: 0,
      ended: false,
      sunk: false,
      collided: false,
      inSand: false,
      burstPoints: [],
    };
  }
  if (!Number.isFinite(dt) || dt <= 0) {
    return {
      scoreDelta: 0,
      ended: false,
      sunk: false,
      collided: false,
      inSand: state.inSand,
      burstPoints: [],
    };
  }

  const binding = ensureBinding(state);
  if (!binding) {
    return {
      scoreDelta: 0,
      ended: false,
      sunk: false,
      collided: false,
      inSand: false,
      burstPoints: [],
    };
  }

  syncStateToWorld(state, binding);

  let scoreDelta = 0;
  let sunk = false;
  let collided = false;
  let touchedSand = false;
  const burstPoints: GolfBurstPoint[] = [];

  binding.physicsAccumSec += dt;

  while (binding.physicsAccumSec >= SUBSTEP_SEC - 1e-9) {
    binding.physicsAccumSec = Math.max(0, binding.physicsAccumSec - SUBSTEP_SEC);
    if (state.phase !== "playing") break;

    state.elapsedSec += SUBSTEP_SEC;
    state.bannerTimer = Math.max(0, state.bannerTimer - SUBSTEP_SEC);
    binding.sandParticleCooldown = Math.max(
      0,
      binding.sandParticleCooldown - SUBSTEP_SEC,
    );

    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i]!;
      p.timer -= SUBSTEP_SEC;
      p.y -= 44 * SUBSTEP_SEC;
      if (p.timer <= 0) state.popups.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const r = state.rings[i]!;
      r.timer -= SUBSTEP_SEC;
      if (r.timer <= 0) state.rings.splice(i, 1);
    }

    if (state.moving && binding.ballBodyId !== null) {
      binding.collidedThisStep = false;
      binding.world.step(SUBSTEP_SEC);

      if (binding.collidedThisStep) {
        collided = true;
        state.bouncesThisShot += 1;
      }

      const snap = binding.world.getBody(binding.ballBodyId);
      if (snap) {
        state.ballX = snap.x;
        state.ballY = snap.y;
        let vx = snap.vx / VELOCITY_SCALE;
        let vy = snap.vy / VELOCITY_SCALE;
        state.ballAngle = snap.angle;

        let speed = Math.hypot(vx, vy);
        if (speed > MAX_BALL_SPEED) {
          const scale = MAX_BALL_SPEED / speed;
          vx *= scale;
          vy *= scale;
          speed = MAX_BALL_SPEED;
          binding.world.setVelocity(
            binding.ballBodyId,
            vx * VELOCITY_SCALE,
            vy * VELOCITY_SCALE,
          );
        }

        // Sand bunker hazard linear damping
        const distToSand = Math.hypot(
          state.ballX - state.sandZone.x,
          state.ballY - state.sandZone.y,
        );
        const insideSand = distToSand <= state.sandZone.radius;
        state.inSand = insideSand;
        if (insideSand) {
          touchedSand = true;
          const sandDrag = Math.pow(SAND_EXTRA_DRAG_PER_SEC, SUBSTEP_SEC);
          vx *= sandDrag;
          vy *= sandDrag;
          speed = Math.hypot(vx, vy);
          binding.world.setVelocity(
            binding.ballBodyId,
            vx * VELOCITY_SCALE,
            vy * VELOCITY_SCALE,
          );
          if (speed > 80 && binding.sandParticleCooldown <= 0) {
            binding.sandParticleCooldown = 0.08;
            burstPoints.push({
              x: state.ballX,
              y: state.ballY,
              color: "#FDE68A",
              major: false,
            });
          }
        }

        // Cup lip attraction when slow and skimming the hole rim
        const dxHole = state.holeX - state.ballX;
        const dyHole = state.holeY - state.ballY;
        const distToHole = Math.hypot(dxHole, dyHole);
        if (distToHole > 1 && distToHole < HOLE_RADIUS + 14 && speed < 340) {
          const pull = 280 * SUBSTEP_SEC;
          vx += (dxHole / distToHole) * pull;
          vy += (dyHole / distToHole) * pull;
          speed = Math.hypot(vx, vy);
          binding.world.setVelocity(
            binding.ballBodyId,
            vx * VELOCITY_SCALE,
            vy * VELOCITY_SCALE,
          );
        }

        state.ballVx = vx;
        state.ballVy = vy;
        binding.lastBall = {
          x: state.ballX,
          y: state.ballY,
          vx: state.ballVx,
          vy: state.ballVy,
        };

        if (binding.collidedThisStep) {
          burstPoints.push({
            x: state.ballX,
            y: state.ballY,
            color: "#FEF08A",
            major: false,
          });
          state.rings.push({
            x: state.ballX,
            y: state.ballY,
            color: "#FACC15",
            timer: 0.25,
            maxTimer: 0.25,
          });
        }

        // Hole sink detection
        if (distToHole <= HOLE_RADIUS + 4) {
          sunk = true;
          state.combo += 1;
          state.holesSunk += 1;
          const bankBonus = state.bouncesThisShot > 0 ? 10 : 0;
          const comboBonus = Math.min(15, (state.combo - 1) * 5);
          const gain = addScore(state, 25 + comboBonus + bankBonus);
          scoreDelta += gain;
          const sinkX = state.holeX;
          const sinkY = state.holeY;
          state.bannerText =
            bankBonus > 0
              ? `反弹进洞 +${gain}!`
              : state.combo >= 2
                ? `${state.combo}连进洞 +${gain}!`
                : `进洞得分 +${gain}!`;
          state.bannerTimer = 0.78;
          state.rings.push({
            x: sinkX,
            y: sinkY,
            color: "#4ADE80",
            timer: 0.45,
            maxTimer: 0.45,
          });
          state.popups.push({
            x: clamp(sinkX, 150, 600),
            y: clamp(sinkY - 24, 120, 740),
            text: bankBonus > 0 ? `反弹进洞 +${gain}` : `+${gain}`,
            color: "#FDE047",
            timer: 0.85,
            maxTimer: 0.85,
          });
          burstPoints.push({
            x: sinkX,
            y: sinkY,
            color: "#FACC15",
            major: true,
          });
          placeHole(state, binding);
        } else if (speed < STOP_SPEED_THRESHOLD) {
          state.moving = false;
          state.combo = 0;
          const gain = addScore(state, 5);
          scoreDelta += gain;
          state.popups.push({
            x: clamp(state.ballX, 150, 600),
            y: clamp(state.ballY - 20, 120, 740),
            text: `近洞 +${gain}`,
            color: "#E2E8F0",
            timer: 0.6,
            maxTimer: 0.6,
          });
          resetBallToTee(state, binding);
        }
      }
    }

    if (state.elapsedSec >= state.durationSec - 1e-6) {
      state.phase = "ended";
      state.moving = false;
      state.aiming = false;
      return {
        scoreDelta,
        ended: true,
        sunk,
        collided,
        inSand: touchedSand,
        burstPoints,
      };
    }
  }

  return {
    scoreDelta,
    ended: false,
    sunk,
    collided,
    inSand: touchedSand,
    burstPoints,
  };
}
