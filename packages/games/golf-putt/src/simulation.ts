import { clamp } from "@h5-games/canvas-kit";
import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export const GOLF_LOGICAL_WIDTH = 750;
export const GOLF_LOGICAL_HEIGHT = 900;
export const GREEN_LEFT = 82;
export const GREEN_RIGHT = 668;
export const GREEN_TOP = 78;
export const GREEN_BOTTOM = 836;
export const TEE_X = 375;
export const TEE_Y = 758;
export const BALL_RADIUS = 20;
export const CUP_RADIUS = 30;
export const CUP_CAPTURE_RADIUS = 38;
export const MAX_SCORE = 2000;

const WALL_THICKNESS = 48;
const PHYSICS_SUBSTEP_SEC = 1 / 120;
const VELOCITY_SCALE = 1 / 60;
const MAX_PULL_DISTANCE = 220;
const MIN_PUTT_SPEED = 360;
const MAX_PUTT_SPEED = 1140;
const STOP_SPEED_THRESHOLD = 32;
const CUP_CAPTURE_MAX_SPEED = 980;
const MAX_TRAIL_POINTS = 18;

export interface GolfBumper {
  readonly id: number;
  x: number;
  y: number;
  readonly radius: number;
  hitFlashSec: number;
}

export interface GolfDeflector {
  readonly id: number;
  x: number;
  y: number;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
  hitFlashSec: number;
}

export interface GolfAimGuide {
  readonly startX: number;
  readonly startY: number;
  readonly curX: number;
  readonly curY: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly power: number;
  readonly speed: number;
}

export interface GolfPopup {
  x: number;
  y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface GolfTrailPoint {
  readonly x: number;
  readonly y: number;
}

export interface GolfSinkEffect {
  readonly x: number;
  readonly y: number;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type GolfPuttStepEvent =
  | {
      readonly kind: "bumperHit";
      readonly x: number;
      readonly y: number;
      readonly bumperId: number;
      readonly intensity: number;
    }
  | {
      readonly kind: "wallHit";
      readonly x: number;
      readonly y: number;
      readonly intensity: number;
    }
  | {
      readonly kind: "holeIn";
      readonly x: number;
      readonly y: number;
      readonly scoreGain: number;
      readonly combo: number;
      readonly bankShot: boolean;
    }
  | {
      readonly kind: "strokeStop";
      readonly x: number;
      readonly y: number;
      readonly consolationGain: number;
    };

export interface GolfPuttStepResult {
  readonly scoreDelta: number;
  readonly ended: boolean;
  readonly events: readonly GolfPuttStepEvent[];
}

export interface GolfPuttState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  maxCombo: number;
  holesSunk: number;
  bankShots: number;
  strokes: number;
  elapsedSec: number;
  durationSec: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  ballAngle: number;
  moving: boolean;
  holeX: number;
  holeY: number;
  bumperX: number;
  bumperY: number;
  bumpers: GolfBumper[];
  deflectors: GolfDeflector[];
  bouncesThisStroke: number;
  strokeElapsedSec: number;
  strokeDistance: number;
  aim: GolfAimGuide | null;
  ballTrail: GolfTrailPoint[];
  popups: GolfPopup[];
  sinkEffect: GolfSinkEffect | null;
  bannerText: string;
  bannerTimer: number;
  rngState: number;
}

interface GolfPhysicsBinding {
  readonly world: PhysicsWorld2D;
  ballBodyId: number | null;
  bumperBodyIds: Map<number, number>;
  deflectorBodyIds: Map<number, number>;
  pendingEvents: GolfPuttStepEvent[];
  accumSec: number;
  trailAccumSec: number;
  destroyed: boolean;
}

const physicsBindings = new WeakMap<GolfPuttState, GolfPhysicsBinding>();
const destroyedStates = new WeakSet<GolfPuttState>();

function rand(s: GolfPuttState): number {
  s.rngState = (s.rngState * 1664525 + 1013904223) >>> 0;
  return s.rngState / 0xffffffff;
}

function createGreenPhysicsBinding(state: GolfPuttState): GolfPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
    fixedDtMs: PHYSICS_SUBSTEP_SEC * 1000,
  });

  const greenW = GREEN_RIGHT - GREEN_LEFT;
  const greenH = GREEN_BOTTOM - GREEN_TOP;
  const centerX = (GREEN_LEFT + GREEN_RIGHT) / 2;
  const centerY = (GREEN_TOP + GREEN_BOTTOM) / 2;
  const halfWall = WALL_THICKNESS / 2;
  const wallOpts = {
    isStatic: true,
    restitution: 0.85,
    friction: 0.02,
  };

  world.addRect({
    ...wallOpts,
    label: "wall-top",
    x: centerX,
    y: GREEN_TOP - halfWall,
    width: greenW + WALL_THICKNESS * 2,
    height: WALL_THICKNESS,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-bottom",
    x: centerX,
    y: GREEN_BOTTOM + halfWall,
    width: greenW + WALL_THICKNESS * 2,
    height: WALL_THICKNESS,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-left",
    x: GREEN_LEFT - halfWall,
    y: centerY,
    width: WALL_THICKNESS,
    height: greenH + WALL_THICKNESS * 2,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-right",
    x: GREEN_RIGHT + halfWall,
    y: centerY,
    width: WALL_THICKNESS,
    height: greenH + WALL_THICKNESS * 2,
  });

  const binding: GolfPhysicsBinding = {
    world,
    ballBodyId: null,
    bumperBodyIds: new Map(),
    deflectorBodyIds: new Map(),
    pendingEvents: [],
    accumSec: 0,
    trailAccumSec: 0,
    destroyed: false,
  };

  world.onCollisionStart((pairs) => {
    if (binding.destroyed || binding.ballBodyId === null || !state.moving) {
      return;
    }
    const ballId = binding.ballBodyId;
    for (const pair of pairs) {
      if (pair.bodyAId !== ballId && pair.bodyBId !== ballId) continue;
      const otherLabel = pair.bodyAId === ballId ? pair.labelB : pair.labelA;
      const otherId = pair.bodyAId === ballId ? pair.bodyBId : pair.bodyAId;
      const ballSnap = world.getBody(ballId);
      const speed = ballSnap
        ? Math.hypot(ballSnap.vx / VELOCITY_SCALE, ballSnap.vy / VELOCITY_SCALE)
        : Math.hypot(state.ballVx, state.ballVy);
      const intensity = clamp(speed / MAX_PUTT_SPEED, 0.15, 1);
      const hitX = ballSnap?.x ?? state.ballX;
      const hitY = ballSnap?.y ?? state.ballY;

      if (otherLabel.startsWith("bumper-")) {
        state.bouncesThisStroke += 1;
        const bumper = state.bumpers.find(
          (b) => binding.bumperBodyIds.get(b.id) === otherId,
        );
        if (bumper) {
          bumper.hitFlashSec = 0.28;
        }
        binding.pendingEvents.push({
          kind: "bumperHit",
          x: hitX,
          y: hitY,
          bumperId: bumper?.id ?? 0,
          intensity,
        });
      } else if (otherLabel.startsWith("deflector-")) {
        state.bouncesThisStroke += 1;
        const deflector = state.deflectors.find(
          (d) => binding.deflectorBodyIds.get(d.id) === otherId,
        );
        if (deflector) {
          deflector.hitFlashSec = 0.28;
        }
        binding.pendingEvents.push({
          kind: "bumperHit",
          x: hitX,
          y: hitY,
          bumperId: deflector?.id ?? 100,
          intensity,
        });
      } else if (otherLabel.startsWith("wall-")) {
        state.bouncesThisStroke += 1;
        binding.pendingEvents.push({
          kind: "wallHit",
          x: hitX,
          y: hitY,
          intensity,
        });
      }
    }
  });

  return binding;
}

function ensureBinding(state: GolfPuttState): GolfPhysicsBinding | null {
  if (destroyedStates.has(state)) return null;
  let binding = physicsBindings.get(state);
  if (!binding || binding.destroyed) {
    binding = createGreenPhysicsBinding(state);
    physicsBindings.set(state, binding);
  }
  return binding;
}

function clearDynamicAndObstacleBodies(binding: GolfPhysicsBinding): void {
  if (binding.ballBodyId !== null) {
    binding.world.removeBody(binding.ballBodyId);
    binding.ballBodyId = null;
  }
  for (const bodyId of binding.bumperBodyIds.values()) {
    binding.world.removeBody(bodyId);
  }
  binding.bumperBodyIds.clear();
  for (const bodyId of binding.deflectorBodyIds.values()) {
    binding.world.removeBody(bodyId);
  }
  binding.deflectorBodyIds.clear();
}

function syncCourseBodies(
  state: GolfPuttState,
  binding: GolfPhysicsBinding,
): void {
  clearDynamicAndObstacleBodies(binding);

  for (const bumper of state.bumpers) {
    const bodyId = binding.world.addCircle({
      x: bumper.x,
      y: bumper.y,
      radius: bumper.radius,
      label: `bumper-${bumper.id}`,
      isStatic: true,
      restitution: 0.92,
      friction: 0.02,
    });
    binding.bumperBodyIds.set(bumper.id, bodyId);
  }

  for (const deflector of state.deflectors) {
    const bodyId = binding.world.addRect({
      x: deflector.x,
      y: deflector.y,
      width: deflector.width,
      height: deflector.height,
      angle: deflector.angle,
      label: `deflector-${deflector.id}`,
      isStatic: true,
      restitution: 0.92,
      friction: 0.02,
    });
    binding.deflectorBodyIds.set(deflector.id, bodyId);
  }

  binding.ballBodyId = binding.world.addCircle({
    x: state.ballX,
    y: state.ballY,
    radius: BALL_RADIUS,
    label: "golf-ball",
    restitution: 0.88,
    friction: 0.02,
    frictionAir: 0.0175,
    density: 0.002,
  });
}

function resetBallToTee(
  state: GolfPuttState,
  binding: GolfPhysicsBinding | null,
): void {
  state.ballX = TEE_X;
  state.ballY = TEE_Y;
  state.ballVx = 0;
  state.ballVy = 0;
  state.moving = false;
  state.bouncesThisStroke = 0;
  state.strokeElapsedSec = 0;
  state.strokeDistance = 0;
  state.ballTrail = [];
  if (binding && !binding.destroyed && binding.ballBodyId !== null) {
    binding.world.setPosition(binding.ballBodyId, TEE_X, TEE_Y);
    binding.world.setVelocity(binding.ballBodyId, 0, 0);
  }
}

function placeHoleAndObstacles(state: GolfPuttState): void {
  state.holeX = Math.round(170 + rand(state) * 410);
  state.holeY = Math.round(158 + rand(state) * 150);

  const bumpers: GolfBumper[] = [];
  const deflectors: GolfDeflector[] = [];

  // Place 2–3 cylindrical elastic bumpers spaced cleanly away from tee, cup, and walls
  const targetBumperCount = state.combo >= 2 ? 3 : 2;
  const sideCandidates: readonly { readonly x: number; readonly y: number; readonly r: number }[] = [
    {
      x: clamp(190 + rand(state) * 110, GREEN_LEFT + 76, 315),
      y: clamp(415 + rand(state) * 120, 385, 575),
      r: 28,
    },
    {
      x: clamp(445 + rand(state) * 115, 435, GREEN_RIGHT - 76),
      y: clamp(395 + rand(state) * 130, 375, 575),
      r: 28,
    },
    {
      x: clamp(315 + rand(state) * 120, 260, 490),
      y: clamp(545 + rand(state) * 65, 520, 625),
      r: 25,
    },
  ];

  let nextId = 1;
  for (let i = 0; i < sideCandidates.length && bumpers.length < targetBumperCount; i += 1) {
    const c = sideCandidates[i]!;
    const farFromHole = Math.hypot(c.x - state.holeX, c.y - state.holeY) >= 112;
    const farFromTee = Math.hypot(c.x - TEE_X, c.y - TEE_Y) >= 122;
    const farFromOthers = bumpers.every(
      (b) => Math.hypot(c.x - b.x, c.y - b.y) >= b.radius + c.r + 54,
    );
    if (farFromHole && farFromTee && farFromOthers) {
      bumpers.push({
        id: nextId++,
        x: Math.round(c.x),
        y: Math.round(c.y),
        radius: c.r,
        hitFlashSec: 0,
      });
    }
  }

  // Fallback guarantee: always at least 2 bumpers
  if (bumpers.length < 2) {
    const fallbackPoints: readonly [number, number][] = [
      [210, 470],
      [540, 470],
    ];
    for (const [fx, fy] of fallbackPoints) {
      if (bumpers.length >= 2) break;
      if (bumpers.every((b) => Math.hypot(fx - b.x, fy - b.y) >= 95)) {
        bumpers.push({ id: nextId++, x: fx, y: fy, radius: 28, hitFlashSec: 0 });
      }
    }
  }

  // On higher combos (>= 2), add an angled bank deflector wedge on the flank opposite the cup
  if (state.combo >= 2) {
    const placeOnLeft = state.holeX >= 375;
    const defX = placeOnLeft ? 196 : 554;
    const defY = 278;
    const defAngle = placeOnLeft ? 0.44 : -0.44;
    const clearOfHole = Math.hypot(defX - state.holeX, defY - state.holeY) >= 120;
    const clearOfBumpers = bumpers.every(
      (b) => Math.hypot(defX - b.x, defY - b.y) >= 96,
    );
    if (clearOfHole && clearOfBumpers) {
      deflectors.push({
        id: 101,
        x: defX,
        y: defY,
        width: 112,
        height: 22,
        angle: defAngle,
        hitFlashSec: 0,
      });
    }
  }

  state.bumpers = bumpers;
  state.deflectors = deflectors;
  state.bumperX = bumpers[0]?.x ?? 375;
  state.bumperY = bumpers[0]?.y ?? 480;
  state.aim = null;

  const binding = ensureBinding(state);
  state.ballX = TEE_X;
  state.ballY = TEE_Y;
  state.ballVx = 0;
  state.ballVy = 0;
  state.moving = false;
  state.bouncesThisStroke = 0;
  state.strokeElapsedSec = 0;
  state.strokeDistance = 0;
  state.ballTrail = [];

  if (binding) {
    syncCourseBodies(state, binding);
  }
}

function launchBallWithVelocity(
  state: GolfPuttState,
  vxPx: number,
  vyPx: number,
): boolean {
  if (destroyedStates.has(state) || state.phase !== "playing" || state.moving) {
    return false;
  }
  const binding = ensureBinding(state);
  if (!binding) return false;
  if (binding.ballBodyId === null) {
    syncCourseBodies(state, binding);
  }
  if (binding.ballBodyId === null) return false;

  const speed = clamp(Math.hypot(vxPx, vyPx), MIN_PUTT_SPEED, MAX_PUTT_SPEED);
  const mag = Math.hypot(vxPx, vyPx) || 1;
  const finalVx = (vxPx / mag) * speed;
  const finalVy = (vyPx / mag) * speed;

  binding.world.setPosition(binding.ballBodyId, state.ballX, state.ballY);
  binding.world.setVelocity(
    binding.ballBodyId,
    finalVx * VELOCITY_SCALE,
    finalVy * VELOCITY_SCALE,
  );
  binding.pendingEvents.length = 0;

  state.ballVx = finalVx;
  state.ballVy = finalVy;
  state.moving = true;
  state.strokes += 1;
  state.bouncesThisStroke = 0;
  state.strokeElapsedSec = 0;
  state.strokeDistance = 0;
  state.aim = null;
  state.ballTrail = [{ x: state.ballX, y: state.ballY }];
  return true;
}

export function createGolfPuttState(durationSec = 30): GolfPuttState {
  const s: GolfPuttState = {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    holesSunk: 0,
    bankShots: 0,
    strokes: 0,
    elapsedSec: 0,
    durationSec: Math.max(2, durationSec),
    ballX: TEE_X,
    ballY: TEE_Y,
    ballVx: 0,
    ballVy: 0,
    ballAngle: 0,
    moving: false,
    holeX: 375,
    holeY: 220,
    bumperX: 240,
    bumperY: 470,
    bumpers: [],
    deflectors: [],
    bouncesThisStroke: 0,
    strokeElapsedSec: 0,
    strokeDistance: 0,
    aim: null,
    ballTrail: [],
    popups: [],
    sinkEffect: null,
    bannerText: "",
    bannerTimer: 0,
    rngState: 20260564,
  };
  placeHoleAndObstacles(s);
  return s;
}

export function startGolfPutt(s: GolfPuttState): void {
  if (destroyedStates.has(s)) return;
  s.phase = "playing";
  s.score = 0;
  s.combo = 0;
  s.maxCombo = 0;
  s.holesSunk = 0;
  s.bankShots = 0;
  s.strokes = 0;
  s.elapsedSec = 0;
  s.bannerText = "";
  s.bannerTimer = 0;
  s.popups = [];
  s.sinkEffect = null;
  s.aim = null;
  s.rngState = 20260564;
  placeHoleAndObstacles(s);
}

export function resetGolfPutt(s: GolfPuttState): void {
  if (destroyedStates.has(s)) return;
  startGolfPutt(s);
  s.phase = "idle";
}

export function destroyGolfPuttState(s: GolfPuttState): void {
  if (destroyedStates.has(s)) return;
  destroyedStates.add(s);
  s.aim = null;
  s.moving = false;
  s.ballTrail = [];
  const binding = physicsBindings.get(s);
  if (binding) {
    binding.destroyed = true;
    binding.pendingEvents.length = 0;
    binding.world.destroy();
    physicsBindings.delete(s);
  }
}

export function setGolfAimDrag(
  s: GolfPuttState,
  startX: number,
  startY: number,
  curX: number,
  curY: number,
): boolean {
  if (destroyedStates.has(s) || s.phase !== "playing" || s.moving) {
    s.aim = null;
    return false;
  }
  const dx = startX - curX;
  const dy = startY - curY;
  const pullLen = Math.hypot(dx, dy);
  if (pullLen < 14) {
    s.aim = null;
    return false;
  }
  const power = clamp((pullLen - 14) / (MAX_PULL_DISTANCE - 14), 0.12, 1);
  const speed = MIN_PUTT_SPEED + power * (MAX_PUTT_SPEED - MIN_PUTT_SPEED);
  s.aim = {
    startX,
    startY,
    curX,
    curY,
    dirX: dx / pullLen,
    dirY: dy / pullLen,
    power,
    speed,
  };
  return true;
}

export function cancelGolfAimDrag(s: GolfPuttState): void {
  s.aim = null;
}

export function releaseGolfAimDrag(s: GolfPuttState): boolean {
  if (!s.aim) return false;
  const { dirX, dirY, speed } = s.aim;
  return launchBallWithVelocity(s, dirX * speed, dirY * speed);
}

export function puttBall(
  s: GolfPuttState,
  targetX: number,
  targetY: number,
): boolean {
  if (destroyedStates.has(s) || s.phase !== "playing" || s.moving) {
    return false;
  }
  const dx = targetX - s.ballX;
  const rawDy = targetY - s.ballY;
  const dy = Math.abs(dx) < 1 && Math.abs(rawDy) < 1 ? -120 : rawDy;
  const dist = Math.hypot(dx, dy) || 1;
  // Calibrated for frictionAir 0.0175 so a putt aimed at target reaches it with playable capture speed
  const speed = clamp(dist * 1.18 + 210, 440, 1020);
  return launchBallWithVelocity(s, (dx / dist) * speed, (dy / dist) * speed);
}

export function stepGolfPutt(
  s: GolfPuttState,
  dt: number,
): GolfPuttStepResult {
  if (destroyedStates.has(s) || s.phase !== "playing") {
    return { scoreDelta: 0, ended: false, events: [] };
  }
  const safeDt = Math.max(0, Math.min(0.25, dt));
  if (safeDt <= 0) {
    return { scoreDelta: 0, ended: false, events: [] };
  }

  const binding = ensureBinding(s);
  if (!binding) {
    return { scoreDelta: 0, ended: false, events: [] };
  }

  let delta = 0;
  const events: GolfPuttStepEvent[] = [];

  s.elapsedSec += safeDt;
  s.bannerTimer = Math.max(0, s.bannerTimer - safeDt);

  for (const b of s.bumpers) {
    b.hitFlashSec = Math.max(0, b.hitFlashSec - safeDt);
  }
  for (const d of s.deflectors) {
    d.hitFlashSec = Math.max(0, d.hitFlashSec - safeDt);
  }
  if (s.sinkEffect) {
    s.sinkEffect.ageSec += safeDt;
    if (s.sinkEffect.ageSec >= s.sinkEffect.maxAgeSec) {
      s.sinkEffect = null;
    }
  }
  for (let i = s.popups.length - 1; i >= 0; i -= 1) {
    const p = s.popups[i]!;
    p.ageSec += safeDt;
    p.y -= 44 * safeDt;
    if (p.ageSec >= p.maxAgeSec) {
      s.popups.splice(i, 1);
    }
  }

  binding.accumSec += safeDt;
  while (binding.accumSec >= PHYSICS_SUBSTEP_SEC - 1e-9) {
    binding.accumSec = Math.max(0, binding.accumSec - PHYSICS_SUBSTEP_SEC);

    if (s.moving && binding.ballBodyId !== null) {
      const prevX = s.ballX;
      const prevY = s.ballY;

      // Subtle cup-lip capture pull when rolling gently near the rim
      const toHoleX = s.holeX - s.ballX;
      const toHoleY = s.holeY - s.ballY;
      const distBefore = Math.hypot(toHoleX, toHoleY);
      const speedBefore = Math.hypot(s.ballVx, s.ballVy);
      if (distBefore > 2 && distBefore < 54 && speedBefore < 460) {
        const pull = ((54 - distBefore) / 54) * 0.0022;
        binding.world.applyForce(
          binding.ballBodyId,
          (toHoleX / distBefore) * pull,
          (toHoleY / distBefore) * pull,
        );
      }

      binding.world.step(PHYSICS_SUBSTEP_SEC);
      s.strokeElapsedSec += PHYSICS_SUBSTEP_SEC;

      if (binding.pendingEvents.length > 0) {
        events.push(...binding.pendingEvents);
        binding.pendingEvents.length = 0;
      }

      const snap = binding.world.getBody(binding.ballBodyId);
      if (snap) {
        s.ballX = clamp(snap.x, GREEN_LEFT + BALL_RADIUS, GREEN_RIGHT - BALL_RADIUS);
        s.ballY = clamp(snap.y, GREEN_TOP + BALL_RADIUS, GREEN_BOTTOM - BALL_RADIUS);
        s.ballVx = snap.vx / VELOCITY_SCALE;
        s.ballVy = snap.vy / VELOCITY_SCALE;
        const stepDist = Math.hypot(s.ballX - prevX, s.ballY - prevY);
        s.strokeDistance += stepDist;
        s.ballAngle += stepDist / BALL_RADIUS;
      }

      binding.trailAccumSec += PHYSICS_SUBSTEP_SEC;
      if (binding.trailAccumSec >= 0.018) {
        binding.trailAccumSec = 0;
        s.ballTrail.push({ x: s.ballX, y: s.ballY });
        if (s.ballTrail.length > MAX_TRAIL_POINTS) {
          s.ballTrail.shift();
        }
      }

      const speed = Math.hypot(s.ballVx, s.ballVy);
      const distToHole = Math.hypot(s.ballX - s.holeX, s.ballY - s.holeY);

      if (distToHole < CUP_CAPTURE_RADIUS && speed < CUP_CAPTURE_MAX_SPEED) {
        s.combo += 1;
        if (s.combo > s.maxCombo) s.maxCombo = s.combo;
        s.holesSunk += 1;
        const bankShot = s.bouncesThisStroke > 0;
        if (bankShot) s.bankShots += 1;

        const comboBonus =
          Math.min(20, (s.combo - 1) * 5) + (bankShot ? 10 : 0);
        const rawGain = 25 + comboBonus;
        const gain = Math.min(MAX_SCORE - s.score, rawGain);
        s.score = Math.min(MAX_SCORE, s.score + gain);
        delta += gain;

        const sinkX = s.holeX;
        const sinkY = s.holeY;
        s.sinkEffect = { x: sinkX, y: sinkY, ageSec: 0, maxAgeSec: 0.32 };
        s.bannerText = bankShot
          ? `弹壁进洞! +${rawGain}`
          : s.combo >= 2
            ? `${s.combo} 连进洞! +${rawGain}`
            : `一杆进洞! +${rawGain}`;
        s.bannerTimer = 0.9;
        s.popups.push({
          x: clamp(sinkX, 160, 590),
          y: clamp(sinkY - 26, 120, 740),
          text: bankShot ? `弹壁进洞 +${rawGain}` : `+${rawGain} 进洞!`,
          color: bankShot ? "#38BDF8" : "#FDE047",
          ageSec: 0,
          maxAgeSec: 0.92,
        });
        events.push({
          kind: "holeIn",
          x: sinkX,
          y: sinkY,
          scoreGain: gain,
          combo: s.combo,
          bankShot,
        });

        placeHoleAndObstacles(s);
        break;
      }

      if (s.strokeElapsedSec >= 0.14 && speed < STOP_SPEED_THRESHOLD) {
        const stopX = s.ballX;
        const stopY = s.ballY;
        const rolledFar = s.strokeDistance >= 140;
        s.combo = 0;
        const consolationGain = rolledFar
          ? Math.min(MAX_SCORE - s.score, 5)
          : 0;
        if (consolationGain > 0) {
          s.score = Math.min(MAX_SCORE, s.score + consolationGain);
          delta += consolationGain;
          s.popups.push({
            x: clamp(stopX, 150, 600),
            y: clamp(stopY - 22, 120, 760),
            text: `+${consolationGain} 走位`,
            color: "#BBF7D0",
            ageSec: 0,
            maxAgeSec: 0.72,
          });
        }
        events.push({
          kind: "strokeStop",
          x: stopX,
          y: stopY,
          consolationGain,
        });
        resetBallToTee(s, binding);
      }
    }
  }

  if (s.elapsedSec >= s.durationSec) {
    s.phase = "ended";
    s.aim = null;
    return { scoreDelta: delta, ended: true, events };
  }

  return { scoreDelta: delta, ended: false, events };
}
