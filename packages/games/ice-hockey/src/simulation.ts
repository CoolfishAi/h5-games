import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export const RINK_LEFT = 48;
export const RINK_RIGHT = 702;
export const RINK_TOP = 54;
export const RINK_BOTTOM = 846;
export const GOAL_LEFT = 240;
export const GOAL_RIGHT = 510;
export const PUCK_RADIUS = 24;
export const PLAYER_MALLET_RADIUS = 42;
export const AI_MALLET_RADIUS = 38;
export const PLAYER_MIN_Y = 500;
export const PLAYER_MAX_Y = 794;
export const PLAYER_DEFAULT_Y = 770;
export const AI_MIN_Y = 104;
export const AI_MAX_Y = 230;
export const AI_DEFAULT_Y = 126;
export const MAX_SCORE = 2000;

const SUBSTEP_SEC = 1 / 120;
const VELOCITY_SCALE = 1 / 60;
const WALL_THICKNESS = 44;
const MIN_PUCK_SPEED = 320;
const MAX_PUCK_SPEED = 980;
const MIN_VERTICAL_SPEED = 95;
const PLAYER_MAX_SPEED = 1500;
const AI_MAX_SPEED = 300;
const HIT_SCORE_COOLDOWN_SEC = 0.16;

export interface IceHockeyPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface IceHockeyRing {
  x: number;
  y: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface IceHockeyBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface IceHockeyState {
  phase: "idle" | "playing" | "ended";
  paused: boolean;
  destroyed: boolean;
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  puckX: number;
  puckY: number;
  puckVx: number;
  puckVy: number;
  puckAngle: number;
  playerX: number;
  playerY: number;
  targetPlayerX: number;
  targetPlayerY: number;
  aiX: number;
  aiY: number;
  playerHits: number;
  aiHits: number;
  wallHits: number;
  goalsScored: number;
  goalsConceded: number;
  concedeFlashTimer: number;
  bannerText: string;
  bannerTimer: number;
  popups: IceHockeyPopup[];
  rings: IceHockeyRing[];
}

export interface IceHockeyStepResult {
  readonly scoreDelta: number;
  readonly ended: boolean;
  readonly scoredGoal: boolean;
  readonly concededGoal: boolean;
  readonly playerHit: boolean;
  readonly aiHit: boolean;
  readonly wallHit: boolean;
  readonly burstPoints: readonly IceHockeyBurstPoint[];
}

interface SyncedPuck {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface SyncedMallet {
  x: number;
  y: number;
}

interface IceHockeyPhysicsBinding {
  readonly world: PhysicsWorld2D;
  puckBodyId: number | null;
  playerBodyId: number | null;
  aiBodyId: number | null;
  lastPuck: SyncedPuck | null;
  lastPlayer: SyncedMallet | null;
  lastAi: SyncedMallet | null;
  physicsAccumSec: number;
  playerHitCooldown: number;
  hitPlayerThisSubstep: boolean;
  hitAiThisSubstep: boolean;
  hitWallThisSubstep: boolean;
}

const physicsBindings = new WeakMap<IceHockeyState, IceHockeyPhysicsBinding>();

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function addScore(state: IceHockeyState, points: number): number {
  const prev = state.score;
  state.score = clamp(state.score + Math.round(points), 0, MAX_SCORE);
  return state.score - prev;
}

function createRinkWorld(): IceHockeyPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });

  const halfWall = WALL_THICKNESS / 2;
  const rinkH = RINK_BOTTOM - RINK_TOP;
  const sideWingW = GOAL_LEFT - RINK_LEFT;
  const rightWingW = RINK_RIGHT - GOAL_RIGHT;

  const wallOpts = {
    isStatic: true,
    restitution: 0.96,
    friction: 0.01,
  };

  // Left and right rink side boards
  world.addRect({
    ...wallOpts,
    label: "wall-left",
    x: RINK_LEFT - halfWall,
    y: (RINK_TOP + RINK_BOTTOM) / 2,
    width: WALL_THICKNESS,
    height: rinkH + WALL_THICKNESS * 2,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-right",
    x: RINK_RIGHT + halfWall,
    y: (RINK_TOP + RINK_BOTTOM) / 2,
    width: WALL_THICKNESS,
    height: rinkH + WALL_THICKNESS * 2,
  });

  // Top end boards split around the top goal opening
  world.addRect({
    ...wallOpts,
    label: "wall-top-left",
    x: RINK_LEFT + sideWingW / 2 - halfWall / 2,
    y: RINK_TOP - halfWall,
    width: sideWingW + halfWall,
    height: WALL_THICKNESS,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-top-right",
    x: GOAL_RIGHT + rightWingW / 2 + halfWall / 2,
    y: RINK_TOP - halfWall,
    width: rightWingW + halfWall,
    height: WALL_THICKNESS,
  });

  // Bottom end boards split around the bottom goal opening
  world.addRect({
    ...wallOpts,
    label: "wall-bottom-left",
    x: RINK_LEFT + sideWingW / 2 - halfWall / 2,
    y: RINK_BOTTOM + halfWall,
    width: sideWingW + halfWall,
    height: WALL_THICKNESS,
  });
  world.addRect({
    ...wallOpts,
    label: "wall-bottom-right",
    x: GOAL_RIGHT + rightWingW / 2 + halfWall / 2,
    y: RINK_BOTTOM + halfWall,
    width: rightWingW + halfWall,
    height: WALL_THICKNESS,
  });

  // 45-degree corner deflectors so the puck never jams in rink corners
  const corners: readonly {
    readonly x: number;
    readonly y: number;
    readonly angle: number;
    readonly label: string;
  }[] = [
    { x: RINK_LEFT + 14, y: RINK_TOP + 14, angle: -Math.PI / 4, label: "wall-corner-tl" },
    { x: RINK_RIGHT - 14, y: RINK_TOP + 14, angle: Math.PI / 4, label: "wall-corner-tr" },
    { x: RINK_LEFT + 14, y: RINK_BOTTOM - 14, angle: Math.PI / 4, label: "wall-corner-bl" },
    { x: RINK_RIGHT - 14, y: RINK_BOTTOM - 14, angle: -Math.PI / 4, label: "wall-corner-br" },
  ];
  for (const c of corners) {
    world.addRect({
      ...wallOpts,
      label: c.label,
      x: c.x,
      y: c.y,
      width: 68,
      height: 16,
      angle: c.angle,
    });
  }

  // Goal posts for crisp metallic deflection at mouth edges
  const posts: readonly [number, number, string][] = [
    [GOAL_LEFT, RINK_TOP, "wall-post-tl"],
    [GOAL_RIGHT, RINK_TOP, "wall-post-tr"],
    [GOAL_LEFT, RINK_BOTTOM, "wall-post-bl"],
    [GOAL_RIGHT, RINK_BOTTOM, "wall-post-br"],
  ];
  for (const [px, py, label] of posts) {
    world.addCircle({
      x: px,
      y: py,
      radius: 8,
      label,
      isStatic: true,
      restitution: 0.95,
      friction: 0.01,
    });
  }

  const binding: IceHockeyPhysicsBinding = {
    world,
    puckBodyId: null,
    playerBodyId: null,
    aiBodyId: null,
    lastPuck: null,
    lastPlayer: null,
    lastAi: null,
    physicsAccumSec: 0,
    playerHitCooldown: 0,
    hitPlayerThisSubstep: false,
    hitAiThisSubstep: false,
    hitWallThisSubstep: false,
  };

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      if (pair.labelA !== "puck" && pair.labelB !== "puck") continue;
      const other = pair.labelA === "puck" ? pair.labelB : pair.labelA;
      if (other === "mallet-player") {
        binding.hitPlayerThisSubstep = true;
      } else if (other === "mallet-ai") {
        binding.hitAiThisSubstep = true;
      } else if (other.startsWith("wall-")) {
        binding.hitWallThisSubstep = true;
      }
    }
  });

  return binding;
}

function ensureBinding(state: IceHockeyState): IceHockeyPhysicsBinding | null {
  if (state.destroyed) return null;
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createRinkWorld();
    physicsBindings.set(state, binding);
  }
  return binding;
}

function rebuildBinding(state: IceHockeyState): IceHockeyPhysicsBinding | null {
  if (state.destroyed) return null;
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    physicsBindings.delete(state);
  }
  const next = createRinkWorld();
  physicsBindings.set(state, next);
  return next;
}

function registerDynamicActors(
  state: IceHockeyState,
  binding: IceHockeyPhysicsBinding,
): void {
  if (binding.puckBodyId !== null) {
    binding.world.removeBody(binding.puckBodyId);
  }
  if (binding.playerBodyId !== null) {
    binding.world.removeBody(binding.playerBodyId);
  }
  if (binding.aiBodyId !== null) {
    binding.world.removeBody(binding.aiBodyId);
  }

  binding.puckBodyId = binding.world.addCircle({
    x: state.puckX,
    y: state.puckY,
    radius: PUCK_RADIUS,
    label: "puck",
    restitution: 0.96,
    friction: 0.01,
    frictionAir: 0.002,
    density: 0.0018,
  });
  binding.world.setVelocity(
    binding.puckBodyId,
    state.puckVx * VELOCITY_SCALE,
    state.puckVy * VELOCITY_SCALE,
  );

  binding.playerBodyId = binding.world.addCircle({
    x: state.playerX,
    y: state.playerY,
    radius: PLAYER_MALLET_RADIUS,
    label: "mallet-player",
    isStatic: true,
    restitution: 0.96,
    friction: 0.02,
  });

  binding.aiBodyId = binding.world.addCircle({
    x: state.aiX,
    y: state.aiY,
    radius: AI_MALLET_RADIUS,
    label: "mallet-ai",
    isStatic: true,
    restitution: 0.94,
    friction: 0.02,
  });

  binding.lastPuck = {
    x: state.puckX,
    y: state.puckY,
    vx: state.puckVx,
    vy: state.puckVy,
  };
  binding.lastPlayer = { x: state.playerX, y: state.playerY };
  binding.lastAi = { x: state.aiX, y: state.aiY };
}

function syncExternalMutations(
  state: IceHockeyState,
  binding: IceHockeyPhysicsBinding,
): void {
  if (
    binding.puckBodyId === null ||
    binding.playerBodyId === null ||
    binding.aiBodyId === null
  ) {
    registerDynamicActors(state, binding);
    return;
  }

  const prevPuck = binding.lastPuck;
  if (
    !prevPuck ||
    Math.abs(prevPuck.x - state.puckX) > 0.05 ||
    Math.abs(prevPuck.y - state.puckY) > 0.05
  ) {
    binding.world.setPosition(binding.puckBodyId, state.puckX, state.puckY);
  }
  if (
    !prevPuck ||
    Math.abs(prevPuck.vx - state.puckVx) > 0.05 ||
    Math.abs(prevPuck.vy - state.puckVy) > 0.05
  ) {
    binding.world.setVelocity(
      binding.puckBodyId,
      state.puckVx * VELOCITY_SCALE,
      state.puckVy * VELOCITY_SCALE,
    );
  }

  const prevPlayer = binding.lastPlayer;
  if (
    !prevPlayer ||
    Math.abs(prevPlayer.x - state.playerX) > 0.05 ||
    Math.abs(prevPlayer.y - state.playerY) > 0.05
  ) {
    binding.world.setPosition(binding.playerBodyId, state.playerX, state.playerY);
    binding.world.setVelocity(binding.playerBodyId, 0, 0);
  }

  const prevAi = binding.lastAi;
  if (
    !prevAi ||
    Math.abs(prevAi.x - state.aiX) > 0.05 ||
    Math.abs(prevAi.y - state.aiY) > 0.05
  ) {
    binding.world.setPosition(binding.aiBodyId, state.aiX, state.aiY);
    binding.world.setVelocity(binding.aiBodyId, 0, 0);
  }
}

function resetPuckFaceoff(
  state: IceHockeyState,
  binding: IceHockeyPhysicsBinding,
  vx: number,
  vy: number,
): void {
  state.puckX = 375;
  state.puckY = 450;
  state.puckVx = vx;
  state.puckVy = vy;
  state.puckAngle = 0;
  if (binding.puckBodyId !== null) {
    binding.world.setPosition(binding.puckBodyId, state.puckX, state.puckY);
    binding.world.setVelocity(
      binding.puckBodyId,
      state.puckVx * VELOCITY_SCALE,
      state.puckVy * VELOCITY_SCALE,
    );
  }
  binding.lastPuck = {
    x: state.puckX,
    y: state.puckY,
    vx: state.puckVx,
    vy: state.puckVy,
  };
}

export function createIceHockeyState(durationSec = 30): IceHockeyState {
  const state: IceHockeyState = {
    phase: "idle",
    paused: false,
    destroyed: false,
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec: Math.max(1, durationSec),
    puckX: 375,
    puckY: 450,
    puckVx: 250,
    puckVy: -380,
    puckAngle: 0,
    playerX: 375,
    playerY: PLAYER_DEFAULT_Y,
    targetPlayerX: 375,
    targetPlayerY: PLAYER_DEFAULT_Y,
    aiX: 375,
    aiY: AI_DEFAULT_Y,
    playerHits: 0,
    aiHits: 0,
    wallHits: 0,
    goalsScored: 0,
    goalsConceded: 0,
    concedeFlashTimer: 0,
    bannerText: "",
    bannerTimer: 0,
    popups: [],
    rings: [],
  };
  const binding = ensureBinding(state);
  if (binding) {
    registerDynamicActors(state, binding);
  }
  return state;
}

export function startIceHockey(state: IceHockeyState): void {
  if (state.destroyed) return;
  const binding = rebuildBinding(state);
  state.phase = "playing";
  state.paused = false;
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.puckX = 375;
  state.puckY = 450;
  state.puckVx = 250;
  state.puckVy = -380;
  state.puckAngle = 0;
  state.playerX = 375;
  state.playerY = PLAYER_DEFAULT_Y;
  state.targetPlayerX = 375;
  state.targetPlayerY = PLAYER_DEFAULT_Y;
  state.aiX = 375;
  state.aiY = AI_DEFAULT_Y;
  state.playerHits = 0;
  state.aiHits = 0;
  state.wallHits = 0;
  state.goalsScored = 0;
  state.goalsConceded = 0;
  state.concedeFlashTimer = 0;
  state.bannerText = "";
  state.bannerTimer = 0;
  state.popups = [];
  state.rings = [];
  if (binding) {
    registerDynamicActors(state, binding);
  }
}

export function pauseIceHockey(state: IceHockeyState): void {
  if (state.destroyed) return;
  state.paused = true;
}

export function resumeIceHockey(state: IceHockeyState): void {
  if (state.destroyed) return;
  state.paused = false;
}

export function resetIceHockey(state: IceHockeyState): void {
  if (state.destroyed) return;
  startIceHockey(state);
  state.phase = "idle";
  state.paused = false;
}

export function destroyIceHockey(state: IceHockeyState): void {
  if (state.destroyed) return;
  state.destroyed = true;
  state.paused = false;
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    physicsBindings.delete(state);
  }
}

export function moveIcePaddle(
  state: IceHockeyState,
  lx: number,
  ly?: number,
): boolean {
  if (state.destroyed || state.paused || state.phase !== "playing") {
    return false;
  }
  const minX = RINK_LEFT + PLAYER_MALLET_RADIUS + 8;
  const maxX = RINK_RIGHT - PLAYER_MALLET_RADIUS - 8;
  if (Number.isFinite(lx)) {
    state.targetPlayerX = clamp(lx, minX, maxX);
  }
  if (ly !== undefined && Number.isFinite(ly)) {
    state.targetPlayerY = clamp(ly, PLAYER_MIN_Y, PLAYER_MAX_Y);
  }
  return true;
}

function clampPuckVelocity(
  vx: number,
  vy: number,
): { readonly vx: number; readonly vy: number } {
  let nx = vx;
  let ny = vy;
  let speed = Math.hypot(nx, ny);
  if (speed < 1e-3) {
    return { vx: 220, vy: -340 };
  }
  if (speed < MIN_PUCK_SPEED) {
    const scale = MIN_PUCK_SPEED / speed;
    nx *= scale;
    ny *= scale;
    speed = MIN_PUCK_SPEED;
  } else if (speed > MAX_PUCK_SPEED) {
    const scale = MAX_PUCK_SPEED / speed;
    nx *= scale;
    ny *= scale;
    speed = MAX_PUCK_SPEED;
  }

  // Prevent infinite purely horizontal side-to-side loops
  if (Math.abs(ny) < MIN_VERTICAL_SPEED) {
    const signY = ny >= 0 ? 1 : -1;
    ny = signY * MIN_VERTICAL_SPEED;
    const remX = Math.sqrt(Math.max(1, speed * speed - ny * ny));
    nx = (nx >= 0 ? 1 : -1) * remX;
  }

  return { vx: nx, vy: ny };
}

export function stepIceHockey(
  state: IceHockeyState,
  dt: number,
): IceHockeyStepResult {
  if (state.destroyed || state.paused || state.phase !== "playing") {
    return {
      scoreDelta: 0,
      ended: false,
      scoredGoal: false,
      concededGoal: false,
      playerHit: false,
      aiHit: false,
      wallHit: false,
      burstPoints: [],
    };
  }
  if (!Number.isFinite(dt) || dt <= 0) {
    return {
      scoreDelta: 0,
      ended: false,
      scoredGoal: false,
      concededGoal: false,
      playerHit: false,
      aiHit: false,
      wallHit: false,
      burstPoints: [],
    };
  }

  const binding = ensureBinding(state);
  if (!binding) {
    return {
      scoreDelta: 0,
      ended: false,
      scoredGoal: false,
      concededGoal: false,
      playerHit: false,
      aiHit: false,
      wallHit: false,
      burstPoints: [],
    };
  }

  syncExternalMutations(state, binding);

  let scoreDelta = 0;
  let scoredGoal = false;
  let concededGoal = false;
  let playerHit = false;
  let aiHit = false;
  let wallHit = false;
  const burstPoints: IceHockeyBurstPoint[] = [];

  binding.physicsAccumSec += dt;

  while (binding.physicsAccumSec >= SUBSTEP_SEC - 1e-9) {
    binding.physicsAccumSec = Math.max(0, binding.physicsAccumSec - SUBSTEP_SEC);
    if (state.phase !== "playing") break;

    state.elapsedSec += SUBSTEP_SEC;
    state.bannerTimer = Math.max(0, state.bannerTimer - SUBSTEP_SEC);
    state.concedeFlashTimer = Math.max(0, state.concedeFlashTimer - SUBSTEP_SEC);
    binding.playerHitCooldown = Math.max(
      0,
      binding.playerHitCooldown - SUBSTEP_SEC,
    );

    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i]!;
      p.timer -= SUBSTEP_SEC;
      p.y -= 42 * SUBSTEP_SEC;
      if (p.timer <= 0) state.popups.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      const r = state.rings[i]!;
      r.timer -= SUBSTEP_SEC;
      if (r.timer <= 0) state.rings.splice(i, 1);
    }

    // 1. Advance kinematic player mallet smoothly toward target
    const prevPX = state.playerX;
    const prevPY = state.playerY;
    const pdx = state.targetPlayerX - prevPX;
    const pdy = state.targetPlayerY - prevPY;
    const pDist = Math.hypot(pdx, pdy);
    const maxPlayerStep = PLAYER_MAX_SPEED * SUBSTEP_SEC;
    if (pDist > maxPlayerStep) {
      state.playerX = prevPX + (pdx / pDist) * maxPlayerStep;
      state.playerY = prevPY + (pdy / pDist) * maxPlayerStep;
    } else {
      state.playerX = state.targetPlayerX;
      state.playerY = state.targetPlayerY;
    }
    const playerVx = (state.playerX - prevPX) / SUBSTEP_SEC;
    const playerVy = (state.playerY - prevPY) / SUBSTEP_SEC;

    if (binding.playerBodyId !== null) {
      binding.world.setPosition(
        binding.playerBodyId,
        state.playerX,
        state.playerY,
      );
      binding.world.setVelocity(
        binding.playerBodyId,
        playerVx * VELOCITY_SCALE,
        playerVy * VELOCITY_SCALE,
      );
    }
    binding.lastPlayer = { x: state.playerX, y: state.playerY };

    // 2. Advance kinematic AI mallet defensively
    const prevAiX = state.aiX;
    const prevAiY = state.aiY;
    const aiMinX = RINK_LEFT + AI_MALLET_RADIUS + 14;
    const aiMaxX = RINK_RIGHT - AI_MALLET_RADIUS - 14;
    const aiGoalTargetX =
      state.puckY < 480
        ? clamp(state.puckX, GOAL_LEFT - 10, GOAL_RIGHT + 10)
        : 375 + (state.puckX - 375) * 0.35;
    const aiTargetX = clamp(aiGoalTargetX, aiMinX, aiMaxX);
    const aiTargetY =
      state.puckY < 340 && state.puckVy < 0
        ? clamp(state.puckY - 40, AI_MIN_Y, AI_MAX_Y)
        : AI_DEFAULT_Y;

    const adx = aiTargetX - prevAiX;
    const ady = aiTargetY - prevAiY;
    const aDist = Math.hypot(adx, ady);
    const maxAiStep = AI_MAX_SPEED * SUBSTEP_SEC;
    if (aDist > maxAiStep) {
      state.aiX = prevAiX + (adx / aDist) * maxAiStep;
      state.aiY = prevAiY + (ady / aDist) * maxAiStep;
    } else {
      state.aiX = aiTargetX;
      state.aiY = aiTargetY;
    }
    const aiVx = (state.aiX - prevAiX) / SUBSTEP_SEC;
    const aiVy = (state.aiY - prevAiY) / SUBSTEP_SEC;

    if (binding.aiBodyId !== null) {
      binding.world.setPosition(binding.aiBodyId, state.aiX, state.aiY);
      binding.world.setVelocity(
        binding.aiBodyId,
        aiVx * VELOCITY_SCALE,
        aiVy * VELOCITY_SCALE,
      );
    }
    binding.lastAi = { x: state.aiX, y: state.aiY };

    // 3. Step Matter.js physics
    binding.hitPlayerThisSubstep = false;
    binding.hitAiThisSubstep = false;
    binding.hitWallThisSubstep = false;
    binding.world.step(SUBSTEP_SEC);

    if (binding.puckBodyId !== null) {
      const snap = binding.world.getBody(binding.puckBodyId);
      if (snap) {
        state.puckX = snap.x;
        state.puckY = snap.y;
        state.puckAngle = snap.angle;
        let vx = snap.vx / VELOCITY_SCALE;
        let vy = snap.vy / VELOCITY_SCALE;

        if (binding.hitPlayerThisSubstep) {
          playerHit = true;
          state.playerHits += 1;
          // Impart brisk upward strike response while keeping Matter.js deflection direction
          const dx = state.puckX - state.playerX;
          const dy = state.puckY - state.playerY;
          const dist = Math.hypot(dx, dy) || 1;
          vx += (dx / dist) * 140 + playerVx * 0.28;
          vy += (dy / dist) * 140 + playerVy * 0.28;
          if (state.puckY <= state.playerY && vy > -440) {
            vy = -Math.max(440, Math.abs(vy));
          }
          if (binding.playerHitCooldown <= 0) {
            binding.playerHitCooldown = HIT_SCORE_COOLDOWN_SEC;
            const gain = addScore(state, 5);
            scoreDelta += gain;
            state.rings.push({
              x: state.puckX,
              y: state.puckY,
              color: "#38BDF8",
              timer: 0.26,
              maxTimer: 0.26,
            });
            burstPoints.push({
              x: state.puckX,
              y: state.puckY,
              color: "#38BDF8",
              major: false,
            });
          }
        }

        if (binding.hitAiThisSubstep) {
          aiHit = true;
          state.aiHits += 1;
          const dx = state.puckX - state.aiX;
          const dy = state.puckY - state.aiY;
          const dist = Math.hypot(dx, dy) || 1;
          vx += (dx / dist) * 110 + aiVx * 0.2;
          vy += (dy / dist) * 110 + aiVy * 0.2;
          if (state.puckY >= state.aiY && vy < 360) {
            vy = Math.max(360, Math.abs(vy));
          }
          state.rings.push({
            x: state.puckX,
            y: state.puckY,
            color: "#F43F5E",
            timer: 0.24,
            maxTimer: 0.24,
          });
          burstPoints.push({
            x: state.puckX,
            y: state.puckY,
            color: "#FB7185",
            major: false,
          });
        }

        if (binding.hitWallThisSubstep) {
          wallHit = true;
          state.wallHits += 1;
          burstPoints.push({
            x: state.puckX,
            y: state.puckY,
            color: "#E0F2FE",
            major: false,
          });
        }

        const clamped = clampPuckVelocity(vx, vy);
        state.puckVx = clamped.vx;
        state.puckVy = clamped.vy;
        binding.world.setVelocity(
          binding.puckBodyId,
          state.puckVx * VELOCITY_SCALE,
          state.puckVy * VELOCITY_SCALE,
        );
        binding.lastPuck = {
          x: state.puckX,
          y: state.puckY,
          vx: state.puckVx,
          vy: state.puckVy,
        };

        // 4. Goal detection
        if (state.puckY < RINK_TOP - 8) {
          scoredGoal = true;
          state.combo += 1;
          state.goalsScored += 1;
          const gain = addScore(state, 25 + Math.min(20, (state.combo - 1) * 5));
          scoreDelta += gain;
          state.bannerText =
            state.combo >= 2
              ? `GOAL ${state.combo}连破门 +${gain}!`
              : `GOAL 得分 +${gain}!`;
          state.bannerTimer = 0.72;
          state.rings.push({
            x: clamp(state.puckX, GOAL_LEFT + 20, GOAL_RIGHT - 20),
            y: RINK_TOP + 6,
            color: "#FDE047",
            timer: 0.45,
            maxTimer: 0.45,
          });
          state.popups.push({
            x: 375,
            y: 160,
            text: `GOAL +${gain}`,
            color: "#FDE047",
            timer: 0.85,
            maxTimer: 0.85,
          });
          burstPoints.push({
            x: clamp(state.puckX, GOAL_LEFT + 20, GOAL_RIGHT - 20),
            y: RINK_TOP + 8,
            color: "#FDE047",
            major: true,
          });
          resetPuckFaceoff(
            state,
            binding,
            state.puckVx >= 0 ? -240 : 240,
            360,
          );
        } else if (state.puckY > RINK_BOTTOM + 8) {
          concededGoal = true;
          state.combo = 0;
          state.goalsConceded += 1;
          state.concedeFlashTimer = 0.4;
          state.bannerText = "失球 · 中圈开球";
          state.bannerTimer = 0.55;
          state.rings.push({
            x: clamp(state.puckX, GOAL_LEFT + 20, GOAL_RIGHT - 20),
            y: RINK_BOTTOM - 6,
            color: "#F43F5E",
            timer: 0.4,
            maxTimer: 0.4,
          });
          burstPoints.push({
            x: clamp(state.puckX, GOAL_LEFT + 20, GOAL_RIGHT - 20),
            y: RINK_BOTTOM - 8,
            color: "#F43F5E",
            major: false,
          });
          resetPuckFaceoff(state, binding, 240, -360);
        }
      }
    }

    if (state.elapsedSec >= state.durationSec - 1e-6) {
      state.phase = "ended";
      return {
        scoreDelta,
        ended: true,
        scoredGoal,
        concededGoal,
        playerHit,
        aiHit,
        wallHit,
        burstPoints,
      };
    }
  }

  return {
    scoreDelta,
    ended: false,
    scoredGoal,
    concededGoal,
    playerHit,
    aiHit,
    wallHit,
    burstPoints,
  };
}
