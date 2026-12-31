import {
  createPhysicsWorld2D,
  type PhysicsCollisionPair,
  type PhysicsWorld2D,
} from "@h5-games/physics-2d";

export type CannonBlockKind = "crate" | "chest";

export interface CannonBlock {
  readonly id: number;
  readonly kind: CannonBlockKind;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly color: string;
  destroyed: boolean;
}

export interface CannonBall {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle?: number;
  readonly radius: number;
  readonly hue: number;
  bouncesLeft: number;
  hitStreak: number;
  trail: { x: number; y: number }[];
}

export interface CannonDebris {
  readonly id: number;
  x: number;
  y: number;
  readonly width: number;
  readonly height: number;
  angle: number;
  readonly color: string;
  readonly accent: string;
  timer: number;
  readonly maxTimer: number;
}

export interface CannonPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface CannonBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface CannonBlastState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  wave: number;
  elapsedSec: number;
  durationSec: number;
  aimAngle: number;
  aimTurnDir: -1 | 0 | 1;
  recoil: number;
  fireCooldown: number;
  shakeTimer: number;
  ballSeq: number;
  debrisSeq: number;
  blocks: CannonBlock[];
  balls: CannonBall[];
  debris: CannonDebris[];
  popups: CannonPopup[];
  bannerText: string;
  bannerTimer: number;
}

export interface CannonBlastStepResult {
  readonly scoreDelta: number;
  readonly destroyedCrate: boolean;
  readonly destroyedChest: boolean;
  readonly waveCleared: boolean;
  readonly bouncedWall: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly CannonBurstPoint[];
}

export const CANNON_X = 375;
export const CANNON_Y = 790;
export const ARENA_LEFT = 36;
export const ARENA_RIGHT = 714;
export const ARENA_TOP = 132;
export const ARENA_BOTTOM = 845;
export const BALL_SPEED = 980;
export const BALL_RADIUS = 17;
export const MIN_AIM_ANGLE = -Math.PI + 0.24;
export const MAX_AIM_ANGLE = -0.24;
export const MAX_SCORE = 2000;

const CRATE_COLORS: readonly [string, ...string[]] = [
  "#38BDF8",
  "#A855F7",
  "#EC4899",
  "#22D3EE",
  "#818CF8",
];
const VELOCITY_SCALE = 1 / 60;
const MAX_ACTIVE_DEBRIS = 48;

interface SyncedBlockRecord {
  readonly bodyId: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface SyncedBallKinematic {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
}

interface CannonPhysicsBinding {
  readonly world: PhysicsWorld2D;
  readonly debrisWorld: PhysicsWorld2D;
  readonly blockBodyByBlockId: Map<number, SyncedBlockRecord>;
  readonly blockIdByBodyId: Map<number, number>;
  readonly ballBodyByBallId: Map<number, number>;
  readonly ballIdByBodyId: Map<number, number>;
  readonly lastSyncedBall: Map<number, SyncedBallKinematic>;
  readonly debrisBodyById: Map<number, number>;
  readonly pendingCollisions: PhysicsCollisionPair[];
}

const physicsBindings = new WeakMap<CannonBlastState, CannonPhysicsBinding>();

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: CannonBlastState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function addArenaWalls(
  world: PhysicsWorld2D,
  restitution: number,
  friction: number,
): void {
  const wallT = 40;
  const arenaW = ARENA_RIGHT - ARENA_LEFT;
  const arenaH = ARENA_BOTTOM - ARENA_TOP;
  const centerX = (ARENA_LEFT + ARENA_RIGHT) / 2;
  const centerY = (ARENA_TOP + ARENA_BOTTOM) / 2;

  world.addRect({
    x: ARENA_LEFT - wallT / 2,
    y: centerY,
    width: wallT,
    height: arenaH + wallT * 2,
    label: "wall-left",
    isStatic: true,
    restitution,
    friction,
  });
  world.addRect({
    x: ARENA_RIGHT + wallT / 2,
    y: centerY,
    width: wallT,
    height: arenaH + wallT * 2,
    label: "wall-right",
    isStatic: true,
    restitution,
    friction,
  });
  world.addRect({
    x: centerX,
    y: ARENA_TOP - wallT / 2,
    width: arenaW + wallT * 2,
    height: wallT,
    label: "wall-top",
    isStatic: true,
    restitution,
    friction,
  });
}

function createCannonPhysicsBinding(): CannonPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
  });
  addArenaWalls(world, 1, 0);

  const debrisWorld = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 1.35,
  });
  addArenaWalls(debrisWorld, 0.45, 0.25);

  const binding: CannonPhysicsBinding = {
    world,
    debrisWorld,
    blockBodyByBlockId: new Map(),
    blockIdByBodyId: new Map(),
    ballBodyByBallId: new Map(),
    ballIdByBodyId: new Map(),
    lastSyncedBall: new Map(),
    debrisBodyById: new Map(),
    pendingCollisions: [],
  };

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      binding.pendingCollisions.push(pair);
    }
  });

  return binding;
}

function ensureBinding(state: CannonBlastState): CannonPhysicsBinding {
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createCannonPhysicsBinding();
    physicsBindings.set(state, binding);
  }
  return binding;
}

function resetBinding(state: CannonBlastState): CannonPhysicsBinding {
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    existing.debrisWorld.destroy();
    physicsBindings.delete(state);
  }
  const next = createCannonPhysicsBinding();
  physicsBindings.set(state, next);
  return next;
}

function removeBlockBody(binding: CannonPhysicsBinding, blockId: number): void {
  const record = binding.blockBodyByBlockId.get(blockId);
  if (!record) return;
  binding.world.removeBody(record.bodyId);
  binding.blockBodyByBlockId.delete(blockId);
  binding.blockIdByBodyId.delete(record.bodyId);
}

function removeBallBody(binding: CannonPhysicsBinding, ballId: number): void {
  const bodyId = binding.ballBodyByBallId.get(ballId);
  if (bodyId !== undefined) {
    binding.world.removeBody(bodyId);
    binding.ballBodyByBallId.delete(ballId);
    binding.ballIdByBodyId.delete(bodyId);
  }
  binding.lastSyncedBall.delete(ballId);
}

function removeDebrisBody(binding: CannonPhysicsBinding, debrisId: number): void {
  const bodyId = binding.debrisBodyById.get(debrisId);
  if (bodyId !== undefined) {
    binding.debrisWorld.removeBody(bodyId);
    binding.debrisBodyById.delete(debrisId);
  }
}

function registerBallBody(binding: CannonPhysicsBinding, ball: CannonBall): number {
  const bodyId = binding.world.addCircle({
    x: ball.x,
    y: ball.y,
    radius: ball.radius,
    label: `ball-${ball.id}`,
    restitution: 1,
    friction: 0,
    frictionAir: 0,
    density: 0.002,
  });
  binding.world.setVelocity(
    bodyId,
    ball.vx * VELOCITY_SCALE,
    ball.vy * VELOCITY_SCALE,
  );
  binding.ballBodyByBallId.set(ball.id, bodyId);
  binding.ballIdByBodyId.set(bodyId, ball.id);
  binding.lastSyncedBall.set(ball.id, {
    x: ball.x,
    y: ball.y,
    vx: ball.vx,
    vy: ball.vy,
    radius: ball.radius,
  });
  return bodyId;
}

function syncArenaToWorld(
  state: CannonBlastState,
  binding: CannonPhysicsBinding,
): void {
  // Sync destructible block bodies
  const activeBlockIds = new Set<number>();
  for (const blk of state.blocks) {
    if (blk.destroyed) {
      removeBlockBody(binding, blk.id);
      continue;
    }
    activeBlockIds.add(blk.id);
    const existing = binding.blockBodyByBlockId.get(blk.id);
    if (
      existing &&
      existing.x === blk.x &&
      existing.y === blk.y &&
      existing.w === blk.w &&
      existing.h === blk.h
    ) {
      continue;
    }
    if (existing) {
      removeBlockBody(binding, blk.id);
    }
    const bodyId = binding.world.addRect({
      x: blk.x + blk.w / 2,
      y: blk.y + blk.h / 2,
      width: blk.w,
      height: blk.h,
      label: `block-${blk.id}`,
      isStatic: true,
      restitution: 1,
      friction: 0,
    });
    binding.blockBodyByBlockId.set(blk.id, {
      bodyId,
      x: blk.x,
      y: blk.y,
      w: blk.w,
      h: blk.h,
    });
    binding.blockIdByBodyId.set(bodyId, blk.id);
  }
  for (const trackedBlockId of [...binding.blockBodyByBlockId.keys()]) {
    if (!activeBlockIds.has(trackedBlockId)) {
      removeBlockBody(binding, trackedBlockId);
    }
  }

  // Sync active cannonball bodies
  const activeBallIds = new Set<number>();
  for (const ball of state.balls) {
    activeBallIds.add(ball.id);
    const bodyId = binding.ballBodyByBallId.get(ball.id);
    if (bodyId === undefined) {
      registerBallBody(binding, ball);
      continue;
    }
    const prev = binding.lastSyncedBall.get(ball.id);
    if (prev && Math.abs(ball.radius - prev.radius) > 0.05) {
      removeBallBody(binding, ball.id);
      registerBallBody(binding, ball);
      continue;
    }
    if (
      !prev ||
      Math.abs(ball.x - prev.x) > 0.05 ||
      Math.abs(ball.y - prev.y) > 0.05
    ) {
      binding.world.setPosition(bodyId, ball.x, ball.y);
    }
    if (
      !prev ||
      Math.abs(ball.vx - prev.vx) > 0.5 ||
      Math.abs(ball.vy - prev.vy) > 0.5
    ) {
      binding.world.setVelocity(
        bodyId,
        ball.vx * VELOCITY_SCALE,
        ball.vy * VELOCITY_SCALE,
      );
    }
  }
  for (const trackedBallId of [...binding.ballBodyByBallId.keys()]) {
    if (!activeBallIds.has(trackedBallId)) {
      removeBallBody(binding, trackedBallId);
    }
  }

  // Prune any debris bodies removed externally
  const activeDebrisIds = new Set(state.debris.map((d) => d.id));
  for (const trackedDebrisId of [...binding.debrisBodyById.keys()]) {
    if (!activeDebrisIds.has(trackedDebrisId)) {
      removeDebrisBody(binding, trackedDebrisId);
    }
  }
}

function spawnBlockDebris(
  state: CannonBlastState,
  binding: CannonPhysicsBinding,
  blk: CannonBlock,
  impactVx: number,
  impactVy: number,
): void {
  const cx = blk.x + blk.w / 2;
  const cy = blk.y + blk.h / 2;
  const shardW = Math.max(18, blk.w * 0.44);
  const shardH = Math.max(12, blk.h * 0.44);
  const accent = blk.kind === "chest" ? "#FEF08A" : "#FFFFFF";
  const biasVx = clamp(impactVx * 0.16, -140, 140);
  const biasVy = clamp(impactVy * 0.08, -120, 80);

  // Place 4 tilted shards with slight seam overlap so Matter.js contact impulses
  // impart genuine physical torque and lively tumbling rotation under gravity.
  const specs: readonly {
    readonly dx: number;
    readonly dy: number;
    readonly angle: number;
    readonly vx: number;
    readonly vy: number;
  }[] = [
    { dx: -shardW * 0.36, dy: -shardH * 0.36, angle: -0.26, vx: -195 + biasVx, vy: -260 + biasVy },
    { dx: shardW * 0.36, dy: -shardH * 0.36, angle: 0.28, vx: 195 + biasVx, vy: -285 + biasVy },
    { dx: -shardW * 0.34, dy: shardH * 0.36, angle: 0.34, vx: -155 + biasVx, vy: -110 + biasVy },
    { dx: shardW * 0.34, dy: shardH * 0.36, angle: -0.22, vx: 155 + biasVx, vy: -120 + biasVy },
  ];

  for (const spec of specs) {
    while (state.debris.length >= MAX_ACTIVE_DEBRIS) {
      const oldest = state.debris.shift();
      if (oldest) {
        removeDebrisBody(binding, oldest.id);
      }
    }
    state.debrisSeq += 1;
    const debrisId = state.debrisSeq;
    const x = clamp(cx + spec.dx, ARENA_LEFT + shardW / 2, ARENA_RIGHT - shardW / 2);
    const y = Math.max(ARENA_TOP + shardH / 2, cy + spec.dy);
    const bodyId = binding.debrisWorld.addRect({
      x,
      y,
      width: shardW,
      height: shardH,
      angle: spec.angle,
      label: `debris-${debrisId}`,
      restitution: 0.45,
      friction: 0.25,
      frictionAir: 0.012,
      density: 0.0014,
    });
    binding.debrisWorld.setVelocity(
      bodyId,
      spec.vx * VELOCITY_SCALE,
      spec.vy * VELOCITY_SCALE,
    );
    binding.debrisBodyById.set(debrisId, bodyId);
    const maxTimer = blk.kind === "chest" ? 1.25 : 1.05;
    state.debris.push({
      id: debrisId,
      x,
      y,
      width: shardW,
      height: shardH,
      angle: spec.angle,
      color: blk.color,
      accent,
      timer: maxTimer,
      maxTimer,
    });
  }
}

export function buildCannonWave(wave: number): CannonBlock[] {
  const blocks: CannonBlock[] = [];
  const cols = 6;
  const rows = 4;
  const w = 90;
  const h = 48;
  const gapX = 14;
  const gapY = 16;
  const totalW = cols * w + (cols - 1) * gapX;
  const startX = (750 - totalW) / 2;
  const startY = 186;

  let seq = wave * 100;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const isCornerGap = wave % 2 === 0 && r === rows - 1 && (c === 0 || c === cols - 1);
      if (isCornerGap) continue;
      seq += 1;
      const isChest =
        (r === 0 && (c === 1 || c === 4)) ||
        (r === 2 && (c === 2 || c === 3)) ||
        (wave >= 2 && r === 1 && c === (wave % cols));
      blocks.push({
        id: seq,
        kind: isChest ? "chest" : "crate",
        x: startX + c * (w + gapX),
        y: startY + r * (h + gapY),
        w,
        h,
        color: isChest ? "#FACC15" : CRATE_COLORS[(r + c + wave) % CRATE_COLORS.length]!,
        destroyed: false,
      });
    }
  }
  return blocks;
}

export function createCannonBlastState(durationSec = 30): CannonBlastState {
  const state: CannonBlastState = {
    phase: "idle",
    score: 0,
    combo: 0,
    wave: 1,
    elapsedSec: 0,
    durationSec,
    aimAngle: -Math.PI / 2,
    aimTurnDir: 0,
    recoil: 0,
    fireCooldown: 0,
    shakeTimer: 0,
    ballSeq: 1,
    debrisSeq: 0,
    blocks: buildCannonWave(1),
    balls: [],
    debris: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
  const binding = ensureBinding(state);
  syncArenaToWorld(state, binding);
  return state;
}

export function destroyCannonBlast(state: CannonBlastState): void {
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    binding.debrisWorld.destroy();
    physicsBindings.delete(state);
  }
}

export function startCannonBlast(state: CannonBlastState): void {
  const binding = resetBinding(state);
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.wave = 1;
  state.elapsedSec = 0;
  state.aimAngle = -Math.PI / 2;
  state.aimTurnDir = 0;
  state.recoil = 0;
  state.fireCooldown = 0;
  state.shakeTimer = 0;
  state.ballSeq = 1;
  state.debrisSeq = 0;
  state.blocks = buildCannonWave(1);
  state.balls = [];
  state.debris = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  syncArenaToWorld(state, binding);
}

export function aimCannonAt(state: CannonBlastState, x: number, y: number): void {
  const dx = x - CANNON_X;
  const dy = Math.min(-36, y - CANNON_Y);
  const rawAngle = Math.atan2(dy, dx);
  state.aimAngle = clamp(rawAngle, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
}

export function setCannonTurnDir(state: CannonBlastState, dir: -1 | 0 | 1): void {
  state.aimTurnDir = dir;
}

export function fireCannonBall(state: CannonBlastState): boolean {
  if (state.phase !== "playing" || state.fireCooldown > 0 || state.balls.length >= 4) {
    return false;
  }
  state.ballSeq += 1;
  const muzzleDist = 56;
  const sx = CANNON_X + Math.cos(state.aimAngle) * muzzleDist;
  const sy = CANNON_Y + Math.sin(state.aimAngle) * muzzleDist;
  state.balls.push({
    id: state.ballSeq,
    x: sx,
    y: sy,
    vx: Math.cos(state.aimAngle) * BALL_SPEED,
    vy: Math.sin(state.aimAngle) * BALL_SPEED,
    angle: 0,
    radius: BALL_RADIUS,
    hue: (state.ballSeq * 65) % 360,
    bouncesLeft: 7,
    hitStreak: 0,
    trail: [{ x: sx, y: sy }],
  });
  state.fireCooldown = 0.24;
  state.recoil = 1;

  const binding = ensureBinding(state);
  syncArenaToWorld(state, binding);
  return true;
}

export function stepCannonBlast(state: CannonBlastState, dt: number): CannonBlastStepResult {
  if (state.phase !== "playing") {
    return {
      scoreDelta: 0,
      destroyedCrate: false,
      destroyedChest: false,
      waveCleared: false,
      bouncedWall: false,
      ended: false,
      burstPoints: [],
    };
  }

  let scoreDelta = 0;
  let destroyedCrate = false;
  let destroyedChest = false;
  let waveCleared = false;
  let bouncedWall = false;
  const burstPoints: CannonBurstPoint[] = [];

  state.elapsedSec += dt;
  state.fireCooldown = Math.max(0, state.fireCooldown - dt);
  state.recoil = Math.max(0, state.recoil - dt * 5.2);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  if (state.aimTurnDir !== 0) {
    state.aimAngle = clamp(state.aimAngle + state.aimTurnDir * 1.9 * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
  }

  const binding = ensureBinding(state);
  syncArenaToWorld(state, binding);

  const substeps = dt > 1 / 45 ? 3 : 2;
  const subDt = dt / substeps;

  for (let s = 0; s < substeps; s += 1) {
    binding.pendingCollisions.length = 0;
    binding.world.step(subDt);
    binding.debrisWorld.step(subDt);

    // Sync ball positions & reflected velocities from Matter.js
    const ballById = new Map<number, CannonBall>();
    for (const ball of state.balls) {
      ballById.set(ball.id, ball);
      const bodyId = binding.ballBodyByBallId.get(ball.id);
      if (bodyId === undefined) continue;
      const snap = binding.world.getBody(bodyId);
      if (!snap) continue;
      ball.x = snap.x;
      ball.y = snap.y;
      ball.vx = snap.vx / VELOCITY_SCALE;
      ball.vy = snap.vy / VELOCITY_SCALE;
      ball.angle = snap.angle;
    }

    // Build block lookup for collision resolution
    const blockById = new Map<number, CannonBlock>();
    for (const blk of state.blocks) {
      blockById.set(blk.id, blk);
    }

    const wallBouncedBallIds = new Set<number>();
    for (const pair of binding.pendingCollisions) {
      const ballIdA = binding.ballIdByBodyId.get(pair.bodyAId);
      const ballIdB = binding.ballIdByBodyId.get(pair.bodyBId);
      const ballId = ballIdA ?? ballIdB;
      if (ballId === undefined) continue;
      const ball = ballById.get(ballId);
      if (!ball) continue;

      const otherBodyId = ballIdA !== undefined ? pair.bodyBId : pair.bodyAId;
      const otherLabel = ballIdA !== undefined ? pair.labelB : pair.labelA;

      if (otherLabel.startsWith("wall-")) {
        bouncedWall = true;
        if (!wallBouncedBallIds.has(ballId)) {
          wallBouncedBallIds.add(ballId);
          ball.bouncesLeft -= 1;
        }
        continue;
      }

      const blockId = binding.blockIdByBodyId.get(otherBodyId);
      if (blockId === undefined) continue;
      const blk = blockById.get(blockId);
      if (!blk || blk.destroyed) continue;

      blk.destroyed = true;
      removeBlockBody(binding, blk.id);
      ball.hitStreak += 1;
      ball.bouncesLeft -= 1;

      const cx = blk.x + blk.w / 2;
      const cy = blk.y + blk.h / 2;
      spawnBlockDebris(state, binding, blk, ball.vx, ball.vy);

      state.combo += 1;
      const base = blk.kind === "chest" ? 35 : 15;
      const comboBonus = Math.min(24, (state.combo - 1) * 3);
      const gain = addScore(state, base + comboBonus);
      scoreDelta += gain;

      if (blk.kind === "chest") {
        destroyedChest = true;
        state.shakeTimer = 0.22;
        burstPoints.push({ x: cx, y: cy, color: "#FACC15", major: true });
        state.popups.push({
          x: cx,
          y: cy - 12,
          text:
            ball.hitStreak >= 2
              ? `+${gain} 宝箱连爆 x${ball.hitStreak}!`
              : `+${gain} 黄金宝箱!`,
          color: "#FEF08A",
          timer: 0.8,
          maxTimer: 0.8,
        });
      } else {
        destroyedCrate = true;
        burstPoints.push({ x: cx, y: cy, color: blk.color, major: false });
        state.popups.push({
          x: cx,
          y: cy - 10,
          text: ball.hitStreak >= 2 ? `+${gain} 弹射 x${ball.hitStreak}` : `+${gain}`,
          color: "#E0E7FF",
          timer: 0.68,
          maxTimer: 0.68,
        });
      }
    }

    // Preserve energetic arcade speed after Matter.js ricochets and expire spent balls
    for (let i = state.balls.length - 1; i >= 0; i -= 1) {
      const ball = state.balls[i]!;
      if (ball.bouncesLeft <= 0 || ball.y > ARENA_BOTTOM) {
        if (ball.hitStreak === 0) {
          state.combo = 0;
        }
        removeBallBody(binding, ball.id);
        state.balls.splice(i, 1);
        continue;
      }

      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed < 1) {
        ball.vx = 0;
        ball.vy = BALL_SPEED;
      } else if (Math.abs(speed - BALL_SPEED) > 2) {
        const scale = BALL_SPEED / speed;
        ball.vx *= scale;
        ball.vy *= scale;
      }

      const bodyId = binding.ballBodyByBallId.get(ball.id);
      if (bodyId !== undefined) {
        binding.world.setVelocity(
          bodyId,
          ball.vx * VELOCITY_SCALE,
          ball.vy * VELOCITY_SCALE,
        );
      }
      binding.lastSyncedBall.set(ball.id, {
        x: ball.x,
        y: ball.y,
        vx: ball.vx,
        vy: ball.vy,
        radius: ball.radius,
      });
    }
  }

  // Update ball comet trails
  for (const ball of state.balls) {
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 14) ball.trail.shift();
  }

  // Sync tumbling Matter.js debris fragments
  for (let i = state.debris.length - 1; i >= 0; i -= 1) {
    const piece = state.debris[i]!;
    piece.timer -= dt;
    const bodyId = binding.debrisBodyById.get(piece.id);
    if (bodyId !== undefined) {
      const snap = binding.debrisWorld.getBody(bodyId);
      if (snap) {
        piece.x = snap.x;
        piece.y = snap.y;
        piece.angle = snap.angle;
      }
    }
    if (piece.timer <= 0 || piece.y > ARENA_BOTTOM + 60) {
      removeDebrisBody(binding, piece.id);
      state.debris.splice(i, 1);
    }
  }

  // Auto-respawn fresh target wave when all targets are cleared
  const remainingBlocks = state.blocks.some((b) => !b.destroyed);
  if (!remainingBlocks) {
    waveCleared = true;
    state.wave += 1;
    state.blocks = buildCannonWave(state.wave);
    syncArenaToWorld(state, binding);
    state.bannerText = `全清连爆! 第 ${state.wave} 波宝箱降临`;
    state.bannerTimer = 0.85;
    burstPoints.push({ x: 375, y: 290, color: "#FACC15", major: true });
  }

  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i]!;
    pop.timer -= dt;
    pop.y -= 52 * dt;
    if (pop.timer <= 0) state.popups.splice(i, 1);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return {
      scoreDelta,
      destroyedCrate,
      destroyedChest,
      waveCleared,
      bouncedWall,
      ended: true,
      burstPoints,
    };
  }

  return {
    scoreDelta,
    destroyedCrate,
    destroyedChest,
    waveCleared,
    bouncedWall,
    ended: false,
    burstPoints,
  };
}
