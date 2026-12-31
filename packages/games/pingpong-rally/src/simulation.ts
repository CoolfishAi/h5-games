import {
  createPhysicsWorld2D,
  type PhysicsCollisionPair,
  type PhysicsWorld2D,
} from "@h5-games/physics-2d";

export type PingpongRallyPhase = "idle" | "playing" | "paused" | "ended";

export interface PingpongTrailPoint {
  readonly x: number;
  readonly y: number;
  readonly smash: boolean;
}

export interface PingpongPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface PingpongRing {
  x: number;
  y: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface PingpongBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface PingpongRallyState {
  phase: PingpongRallyPhase;
  score: number;
  combo: number;
  maxCombo: number;
  rallyCount: number;
  maxRally: number;
  elapsedSec: number;
  durationSec: number;
  playerX: number;
  playerVx: number;
  playerTargetX: number | null;
  playerKeyDir: -1 | 0 | 1;
  aiX: number;
  ballX: number;
  ballY: number;
  ballVx: number;
  ballVy: number;
  ballSpeed: number;
  ballSpin: number;
  ballAngle: number;
  smashActive: boolean;
  serveTimer: number;
  serveSeq: number;
  trail: PingpongTrailPoint[];
  popups: PingpongPopup[];
  rings: PingpongRing[];
  bannerText: string;
  bannerTimer: number;
}

export interface PingpongStepResult {
  readonly scoreDelta: number;
  readonly playerReturned: boolean;
  readonly aiReturned: boolean;
  readonly wallBounced: boolean;
  readonly smashTriggered: boolean;
  readonly aiBeaten: boolean;
  readonly playerMissed: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly PingpongBurstPoint[];
}

export const COURT_LEFT = 85;
export const COURT_RIGHT = 665;
export const COURT_TOP = 95;
export const COURT_BOTTOM = 815;
export const NET_Y = 455;
export const PLAYER_Y = 755;
export const AI_Y = 155;
export const PLAYER_PADDLE_W = 148;
export const AI_PADDLE_W = 122;
export const PADDLE_H = 22;
export const BALL_RADIUS = 13;
export const MAX_SCORE = 2000;

const WALL_THICKNESS = 40;
const BASELINE_THICKNESS = 36;
const SUBSTEP_SEC = 1 / 240;
const VELOCITY_SCALE = 1 / 60;

interface SyncedBallState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
}

interface PingpongPhysicsBinding {
  readonly world: PhysicsWorld2D;
  readonly ballBodyId: number;
  readonly playerPaddleId: number;
  readonly aiPaddleId: number;
  readonly pendingCollisions: PhysicsCollisionPair[];
  lastSyncedBall: SyncedBallState | null;
  physicsAccumSec: number;
  playerHitCooldownSec: number;
  aiHitCooldownSec: number;
  prevPlayerX: number;
}

const physicsBindings = new WeakMap<PingpongRallyState, PingpongPhysicsBinding>();
const destroyedStates = new WeakSet<PingpongRallyState>();

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: PingpongRallyState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function createPingpongPhysicsBinding(
  state: PingpongRallyState,
): PingpongPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });

  const courtW = COURT_RIGHT - COURT_LEFT;
  const courtH = COURT_BOTTOM - COURT_TOP;
  const courtCenterX = (COURT_LEFT + COURT_RIGHT) / 2;
  const courtCenterY = (COURT_TOP + COURT_BOTTOM) / 2;

  // Table side-wall cushions (real Matter.js rigid bodies)
  world.addRect({
    x: COURT_LEFT - WALL_THICKNESS / 2,
    y: courtCenterY,
    width: WALL_THICKNESS,
    height: courtH + WALL_THICKNESS * 2,
    label: "wall-left",
    isStatic: true,
    restitution: 1,
    friction: 0,
  });
  world.addRect({
    x: COURT_RIGHT + WALL_THICKNESS / 2,
    y: courtCenterY,
    width: WALL_THICKNESS,
    height: courtH + WALL_THICKNESS * 2,
    label: "wall-right",
    isStatic: true,
    restitution: 1,
    friction: 0,
  });

  // Top & bottom baseline scoring sensors
  world.addRect({
    x: courtCenterX,
    y: COURT_TOP - BALL_RADIUS - BASELINE_THICKNESS / 2,
    width: courtW + WALL_THICKNESS * 2,
    height: BASELINE_THICKNESS,
    label: "baseline-ai",
    isStatic: true,
    isSensor: true,
  });
  world.addRect({
    x: courtCenterX,
    y: COURT_BOTTOM + BALL_RADIUS + BASELINE_THICKNESS / 2,
    width: courtW + WALL_THICKNESS * 2,
    height: BASELINE_THICKNESS,
    label: "baseline-player",
    isStatic: true,
    isSensor: true,
  });

  // Player & AI rigid-body paddles
  const playerPaddleId = world.addRect({
    x: state.playerX,
    y: PLAYER_Y,
    width: PLAYER_PADDLE_W,
    height: PADDLE_H,
    label: "paddle-player",
    isStatic: true,
    restitution: 1,
    friction: 0.2,
  });
  const aiPaddleId = world.addRect({
    x: state.aiX,
    y: AI_Y,
    width: AI_PADDLE_W,
    height: PADDLE_H,
    label: "paddle-ai",
    isStatic: true,
    restitution: 1,
    friction: 0.2,
  });

  // Dynamic Matter.js ping-pong ball
  const ballBodyId = world.addCircle({
    x: state.ballX,
    y: state.ballY,
    radius: BALL_RADIUS,
    label: "ball",
    restitution: 1,
    friction: 0.05,
    frictionAir: 0,
    density: 0.0012,
  });
  world.setVelocity(
    ballBodyId,
    state.ballVx * VELOCITY_SCALE,
    state.ballVy * VELOCITY_SCALE,
  );

  const binding: PingpongPhysicsBinding = {
    world,
    ballBodyId,
    playerPaddleId,
    aiPaddleId,
    pendingCollisions: [],
    lastSyncedBall: {
      x: state.ballX,
      y: state.ballY,
      vx: state.ballVx,
      vy: state.ballVy,
    },
    physicsAccumSec: 0,
    playerHitCooldownSec: 0,
    aiHitCooldownSec: 0,
    prevPlayerX: state.playerX,
  };

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      binding.pendingCollisions.push(pair);
    }
  });

  return binding;
}

function ensureBinding(
  state: PingpongRallyState,
): PingpongPhysicsBinding | null {
  if (destroyedStates.has(state)) return null;
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createPingpongPhysicsBinding(state);
    physicsBindings.set(state, binding);
  }
  return binding;
}

function resetBinding(
  state: PingpongRallyState,
): PingpongPhysicsBinding | null {
  if (destroyedStates.has(state)) return null;
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    physicsBindings.delete(state);
  }
  const next = createPingpongPhysicsBinding(state);
  physicsBindings.set(state, next);
  return next;
}

function pushBallToWorld(
  state: PingpongRallyState,
  binding: PingpongPhysicsBinding,
): void {
  binding.world.setPosition(binding.ballBodyId, state.ballX, state.ballY);
  binding.world.setVelocity(
    binding.ballBodyId,
    state.ballVx * VELOCITY_SCALE,
    state.ballVy * VELOCITY_SCALE,
  );
  binding.lastSyncedBall = {
    x: state.ballX,
    y: state.ballY,
    vx: state.ballVx,
    vy: state.ballVy,
  };
}

function syncExternalMutations(
  state: PingpongRallyState,
  binding: PingpongPhysicsBinding,
): void {
  binding.world.setPosition(binding.playerPaddleId, state.playerX, PLAYER_Y);
  binding.world.setPosition(binding.aiPaddleId, state.aiX, AI_Y);

  const prev = binding.lastSyncedBall;
  if (
    !prev ||
    Math.abs(state.ballX - prev.x) > 0.05 ||
    Math.abs(state.ballY - prev.y) > 0.05
  ) {
    binding.world.setPosition(binding.ballBodyId, state.ballX, state.ballY);
  }
  if (
    !prev ||
    Math.abs(state.ballVx - prev.vx) > 0.5 ||
    Math.abs(state.ballVy - prev.vy) > 0.5
  ) {
    binding.world.setVelocity(
      binding.ballBodyId,
      state.ballVx * VELOCITY_SCALE,
      state.ballVy * VELOCITY_SCALE,
    );
  }
  binding.lastSyncedBall = {
    x: state.ballX,
    y: state.ballY,
    vx: state.ballVx,
    vy: state.ballVy,
  };
}

function resetServe(
  state: PingpongRallyState,
  binding?: PingpongPhysicsBinding | null,
): void {
  state.serveSeq += 1;
  state.ballX = 375;
  state.ballY = 300;
  state.ballSpeed = 520;
  const dir = state.serveSeq % 2 === 0 ? 1 : -1;
  const angleOffset = (0.18 + (state.serveSeq % 3) * 0.08) * dir;
  state.ballVx = Math.sin(angleOffset) * state.ballSpeed;
  state.ballVy = Math.cos(angleOffset) * state.ballSpeed;
  state.ballSpin = 0;
  state.smashActive = false;
  state.serveTimer = 0.36;
  state.trail = [];
  if (binding) {
    binding.playerHitCooldownSec = 0;
    binding.aiHitCooldownSec = 0;
    pushBallToWorld(state, binding);
  }
}

export function createPingpongRallyState(
  durationSec = 30,
): PingpongRallyState {
  const state: PingpongRallyState = {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    rallyCount: 0,
    maxRally: 0,
    elapsedSec: 0,
    durationSec: Math.max(2, durationSec),
    playerX: 375,
    playerVx: 0,
    playerTargetX: null,
    playerKeyDir: 0,
    aiX: 375,
    ballX: 375,
    ballY: 300,
    ballVx: 110,
    ballVy: 510,
    ballSpeed: 520,
    ballSpin: 0,
    ballAngle: 0,
    smashActive: false,
    serveTimer: 0,
    serveSeq: 0,
    trail: [],
    popups: [],
    rings: [],
    bannerText: "",
    bannerTimer: 0,
  };
  ensureBinding(state);
  return state;
}

export function isPingpongRallyDestroyed(state: PingpongRallyState): boolean {
  return destroyedStates.has(state);
}

export function destroyPingpongRally(state: PingpongRallyState): void {
  if (destroyedStates.has(state)) return;
  destroyedStates.add(state);
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    physicsBindings.delete(state);
  }
}

export function startPingpongRally(state: PingpongRallyState): void {
  if (destroyedStates.has(state)) return;
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.rallyCount = 0;
  state.maxRally = 0;
  state.elapsedSec = 0;
  state.playerX = 375;
  state.playerVx = 0;
  state.playerTargetX = null;
  state.playerKeyDir = 0;
  state.aiX = 375;
  state.ballSpin = 0;
  state.ballAngle = 0;
  state.serveSeq = 0;
  state.popups = [];
  state.rings = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  const binding = resetBinding(state);
  resetServe(state, binding);
}

export function pausePingpongRally(state: PingpongRallyState): void {
  if (destroyedStates.has(state)) return;
  if (state.phase === "playing") {
    state.phase = "paused";
    state.playerKeyDir = 0;
  }
}

export function resumePingpongRally(state: PingpongRallyState): void {
  if (destroyedStates.has(state)) return;
  if (state.phase === "paused") {
    state.phase = "playing";
  }
}

export function resetPingpongRally(state: PingpongRallyState): void {
  if (destroyedStates.has(state)) return;
  startPingpongRally(state);
  state.phase = "idle";
}

export function movePlayerPaddle(
  state: PingpongRallyState,
  logicalX: number,
): void {
  if (destroyedStates.has(state) || state.phase === "paused") return;
  const half = PLAYER_PADDLE_W / 2;
  const clamped = clamp(logicalX, COURT_LEFT + half, COURT_RIGHT - half);
  state.playerTargetX = clamped;
  state.playerX = clamped;
}

export function setPingpongKeyDir(
  state: PingpongRallyState,
  dir: -1 | 0 | 1,
): void {
  if (destroyedStates.has(state) || state.phase === "paused") return;
  state.playerKeyDir = dir;
  if (dir !== 0) {
    state.playerTargetX = null;
  }
}

export function stepPingpongRally(
  state: PingpongRallyState,
  dt: number,
): PingpongStepResult {
  if (
    destroyedStates.has(state) ||
    state.phase !== "playing" ||
    !Number.isFinite(dt) ||
    dt <= 0
  ) {
    return {
      scoreDelta: 0,
      playerReturned: false,
      aiReturned: false,
      wallBounced: false,
      smashTriggered: false,
      aiBeaten: false,
      playerMissed: false,
      ended: false,
      burstPoints: [],
    };
  }

  const binding = ensureBinding(state);
  if (!binding) {
    return {
      scoreDelta: 0,
      playerReturned: false,
      aiReturned: false,
      wallBounced: false,
      smashTriggered: false,
      aiBeaten: false,
      playerMissed: false,
      ended: false,
      burstPoints: [],
    };
  }

  syncExternalMutations(state, binding);

  let scoreDelta = 0;
  let playerReturned = false;
  let aiReturned = false;
  let wallBounced = false;
  let smashTriggered = false;
  let aiBeaten = false;
  let playerMissed = false;
  let ended = false;
  const burstPoints: PingpongBurstPoint[] = [];

  const pHalf = PLAYER_PADDLE_W / 2;
  const aiHalf = AI_PADDLE_W / 2;
  const subDt = SUBSTEP_SEC;
  binding.physicsAccumSec += dt;

  while (binding.physicsAccumSec >= subDt - 1e-9) {
    binding.physicsAccumSec = Math.max(0, binding.physicsAccumSec - subDt);
    if (state.phase !== "playing") break;

    state.elapsedSec += subDt;
    state.bannerTimer = Math.max(0, state.bannerTimer - subDt);
    binding.playerHitCooldownSec = Math.max(
      0,
      binding.playerHitCooldownSec - subDt,
    );
    binding.aiHitCooldownSec = Math.max(0, binding.aiHitCooldownSec - subDt);

    // Move player paddle from keyboard or pointer target and track horizontal paddle velocity
    const prevPx = binding.prevPlayerX;
    if (state.playerKeyDir !== 0) {
      state.playerX = clamp(
        state.playerX + state.playerKeyDir * 680 * subDt,
        COURT_LEFT + pHalf,
        COURT_RIGHT - pHalf,
      );
    } else if (state.playerTargetX !== null) {
      state.playerX = clamp(
        state.playerTargetX,
        COURT_LEFT + pHalf,
        COURT_RIGHT - pHalf,
      );
    }
    const instVx = clamp((state.playerX - prevPx) / subDt, -900, 900);
    state.playerVx = state.playerVx * 0.72 + instVx * 0.28;
    binding.prevPlayerX = state.playerX;

    // Update popups & shockwave rings
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i]!;
      p.timer -= subDt;
      p.y -= 44 * subDt;
      if (p.timer <= 0) state.popups.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const r = state.rings[i]!;
      r.timer -= subDt;
      if (r.timer <= 0) state.rings.splice(i, 1);
    }

    // AI paddle tracks incoming ball with bounded agility
    const aiGoalX =
      state.ballVy < 0 ? state.ballX : 375 + (state.ballX - 375) * 0.35;
    const aiMaxSpeed = state.smashActive ? 320 : 445;
    const aiDiff = aiGoalX - state.aiX;
    const aiStep = clamp(aiDiff, -aiMaxSpeed * subDt, aiMaxSpeed * subDt);
    state.aiX = clamp(
      state.aiX + aiStep,
      COURT_LEFT + aiHalf,
      COURT_RIGHT - aiHalf,
    );

    // Sync kinematic paddle colliders in Matter.js
    binding.world.setPosition(binding.playerPaddleId, state.playerX, PLAYER_Y);
    binding.world.setPosition(binding.aiPaddleId, state.aiX, AI_Y);

    if (state.serveTimer > 0) {
      state.serveTimer = Math.max(0, state.serveTimer - subDt);
      pushBallToWorld(state, binding);
    } else {
      const preBallVy = state.ballVy;
      const preBallY = state.ballY;

      // Apply subtle Magnus sidespin curve during open-table flight
      if (Math.abs(state.ballSpin) > 0.05) {
        const curSpeed = Math.max(1, Math.hypot(state.ballVx, state.ballVy));
        const maxSideVx = curSpeed * 0.82;
        const curvedVx = clamp(
          state.ballVx + state.ballSpin * 16 * subDt,
          -maxSideVx,
          maxSideVx,
        );
        const signVy = state.ballVy >= 0 ? 1 : -1;
        const curvedVy =
          signVy * Math.sqrt(Math.max(1, curSpeed * curSpeed - curvedVx * curvedVx));
        state.ballVx = curvedVx;
        state.ballVy = curvedVy;
        binding.world.setVelocity(
          binding.ballBodyId,
          state.ballVx * VELOCITY_SCALE,
          state.ballVy * VELOCITY_SCALE,
        );
      }

      binding.pendingCollisions.length = 0;
      binding.world.step(subDt);

      const snap = binding.world.getBody(binding.ballBodyId);
      if (snap) {
        state.ballX = snap.x;
        state.ballY = snap.y;
        state.ballVx = snap.vx / VELOCITY_SCALE;
        state.ballVy = snap.vy / VELOCITY_SCALE;
        state.ballAngle += state.ballSpin * subDt + snap.angle * 0.05;
      }

      let hitPlayerPaddle = false;
      let hitAiPaddle = false;
      let hitSideWall = false;
      let hitAiBaseline = false;
      let hitPlayerBaseline = false;

      for (const pair of binding.pendingCollisions) {
        const isBallA = pair.bodyAId === binding.ballBodyId;
        const isBallB = pair.bodyBId === binding.ballBodyId;
        if (!isBallA && !isBallB) continue;
        const otherLabel = isBallA ? pair.labelB : pair.labelA;

        if (otherLabel === "paddle-player") {
          hitPlayerPaddle = true;
        } else if (otherLabel === "paddle-ai") {
          hitAiPaddle = true;
        } else if (otherLabel === "wall-left" || otherLabel === "wall-right") {
          hitSideWall = true;
        } else if (otherLabel === "baseline-ai") {
          hitAiBaseline = true;
        } else if (otherLabel === "baseline-player") {
          hitPlayerBaseline = true;
        }
      }

      if (hitSideWall) {
        wallBounced = true;
        state.ballSpin *= -0.7;
        // Preserve rally energy and prevent flat horizontal trapping
        const speed = Math.hypot(state.ballVx, state.ballVy);
        const minVy = state.ballSpeed * 0.35;
        if (Math.abs(state.ballVy) < minVy) {
          state.ballVy = (state.ballVy >= 0 ? 1 : -1) * minVy;
        }
        const adjSpeed = Math.hypot(state.ballVx, state.ballVy);
        if (adjSpeed > 1) {
          const scale = state.ballSpeed / adjSpeed;
          state.ballVx *= scale;
          state.ballVy *= scale;
        } else if (speed < 1) {
          state.ballVx = 0;
          state.ballVy = state.ballSpeed;
        }
        binding.world.setVelocity(
          binding.ballBodyId,
          state.ballVx * VELOCITY_SCALE,
          state.ballVy * VELOCITY_SCALE,
        );
        burstPoints.push({
          x: clamp(state.ballX, COURT_LEFT + 6, COURT_RIGHT - 6),
          y: state.ballY,
          color: "#93C5FD",
          major: false,
        });
      }

      // Player paddle rigid-body hit with spin & angle deflection
      if (
        hitPlayerPaddle &&
        binding.playerHitCooldownSec <= 0 &&
        (preBallVy > 0 || preBallY <= PLAYER_Y)
      ) {
        const offset = clamp((state.ballX - state.playerX) / pHalf, -1, 1);
        const isSweetSpot = Math.abs(offset) <= 0.35;
        playerReturned = true;
        binding.playerHitCooldownSec = 0.08;
        state.rallyCount += 1;
        if (state.rallyCount > state.maxRally) state.maxRally = state.rallyCount;
        state.combo += 1;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;

        state.ballSpin = clamp(offset * 8.5 + state.playerVx * 0.012, -16, 16);

        if (isSweetSpot) {
          smashTriggered = true;
          state.smashActive = true;
          state.ballSpeed = Math.min(
            940,
            Math.max(720, state.ballSpeed * 1.18 + 80),
          );
          const gain = addScore(
            state,
            25 + Math.min(20, (state.combo - 1) * 3),
          );
          scoreDelta += gain;
          state.bannerText =
            state.combo >= 3
              ? `金色扣杀 x${state.combo}!`
              : "金色扣杀 SMASH!";
          state.bannerTimer = 0.65;
          state.rings.push({
            x: state.ballX,
            y: PLAYER_Y - 10,
            color: "#FDE047",
            timer: 0.38,
            maxTimer: 0.38,
          });
          state.popups.push({
            x: clamp(state.ballX, 150, 600),
            y: PLAYER_Y - 46,
            text: `+${gain} 扣杀!`,
            color: "#FDE047",
            timer: 0.72,
            maxTimer: 0.72,
          });
          burstPoints.push({
            x: state.ballX,
            y: PLAYER_Y - PADDLE_H / 2,
            color: "#FDE047",
            major: true,
          });
        } else {
          state.smashActive = false;
          state.ballSpeed = Math.min(
            780,
            Math.max(540, state.ballSpeed * 1.04 + 12),
          );
          const gain = addScore(
            state,
            12 + Math.min(12, (state.combo - 1) * 2),
          );
          scoreDelta += gain;
          state.rings.push({
            x: state.ballX,
            y: PLAYER_Y - 10,
            color: "#38BDF8",
            timer: 0.28,
            maxTimer: 0.28,
          });
          state.popups.push({
            x: clamp(state.ballX, 150, 600),
            y: PLAYER_Y - 42,
            text: `+${gain}`,
            color: "#BAE6FD",
            timer: 0.6,
            maxTimer: 0.6,
          });
          burstPoints.push({
            x: state.ballX,
            y: PLAYER_Y - PADDLE_H / 2,
            color: "#38BDF8",
            major: false,
          });
        }

        const paddleEnglish = clamp(state.playerVx * 0.00032, -0.25, 0.25);
        const steer = isSweetSpot
          ? (state.aiX >= 375 ? -0.58 : 0.58) + offset * 0.4 + paddleEnglish
          : offset * 0.88 + paddleEnglish;
        const angle = clamp(steer, -0.9, 0.9);
        state.ballVx = Math.sin(angle) * state.ballSpeed;
        state.ballVy = -Math.cos(angle) * state.ballSpeed;
        state.ballY = PLAYER_Y - PADDLE_H / 2 - BALL_RADIUS - 1;
        pushBallToWorld(state, binding);
      }

      // AI paddle rigid-body return
      if (
        hitAiPaddle &&
        binding.aiHitCooldownSec <= 0 &&
        (preBallVy < 0 || preBallY >= AI_Y)
      ) {
        const offset = clamp((state.ballX - state.aiX) / aiHalf, -1, 1);
        aiReturned = true;
        binding.aiHitCooldownSec = 0.08;
        state.smashActive = false;
        state.ballSpeed = Math.min(
          760,
          Math.max(520, state.ballSpeed * 0.98 + 15),
        );
        state.ballSpin = clamp(offset * 6, -10, 10);
        const returnAngle = clamp(
          offset * 0.72 + ((state.rallyCount % 3) - 1) * 0.16,
          -0.78,
          0.78,
        );
        state.ballVx = Math.sin(returnAngle) * state.ballSpeed;
        state.ballVy = Math.cos(returnAngle) * state.ballSpeed;
        state.ballY = AI_Y + PADDLE_H / 2 + BALL_RADIUS + 1;
        pushBallToWorld(state, binding);
        state.rings.push({
          x: state.ballX,
          y: AI_Y + 10,
          color: "#93C5FD",
          timer: 0.24,
          maxTimer: 0.24,
        });
        burstPoints.push({
          x: state.ballX,
          y: AI_Y + PADDLE_H / 2,
          color: "#93C5FD",
          major: false,
        });
      }

      // Point won (ball clears AI baseline)
      if (hitAiBaseline || state.ballY < COURT_TOP - BALL_RADIUS) {
        aiBeaten = true;
        state.combo += 1;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        const gain = addScore(state, 35);
        scoreDelta += gain;
        state.bannerText = `得分制胜! +${gain}`;
        state.bannerTimer = 0.78;
        const bx = clamp(state.ballX, 130, 620);
        state.rings.push({
          x: bx,
          y: COURT_TOP + 20,
          color: "#FDE047",
          timer: 0.45,
          maxTimer: 0.45,
        });
        state.popups.push({
          x: clamp(state.ballX, 150, 600),
          y: COURT_TOP + 45,
          text: `+${gain} 击穿防线!`,
          color: "#FDE047",
          timer: 0.85,
          maxTimer: 0.85,
        });
        burstPoints.push({
          x: bx,
          y: COURT_TOP + 16,
          color: "#FDE047",
          major: true,
        });
        resetServe(state, binding);
      } else if (
        hitPlayerBaseline ||
        state.ballY > COURT_BOTTOM + BALL_RADIUS
      ) {
        // Player miss
        playerMissed = true;
        state.combo = 0;
        state.rallyCount = 0;
        state.bannerText = "漏球 · 重新发球";
        state.bannerTimer = 0.55;
        burstPoints.push({
          x: clamp(state.ballX, 130, 620),
          y: COURT_BOTTOM - 12,
          color: "#FCA5A5",
          major: false,
        });
        resetServe(state, binding);
      } else {
        binding.lastSyncedBall = {
          x: state.ballX,
          y: state.ballY,
          vx: state.ballVx,
          vy: state.ballVy,
        };
      }
    }

    if (state.elapsedSec >= state.durationSec) {
      state.phase = "ended";
      ended = true;
      break;
    }
  }

  if (state.serveTimer <= 0 && state.phase === "playing") {
    state.trail.push({
      x: state.ballX,
      y: state.ballY,
      smash: state.smashActive,
    });
    if (state.trail.length > 12) state.trail.shift();
  }

  return {
    scoreDelta,
    playerReturned,
    aiReturned,
    wallBounced,
    smashTriggered,
    aiBeaten,
    playerMissed,
    ended,
    burstPoints,
  };
}
