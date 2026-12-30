export type SkateObstacleKind = "cone" | "rail";

export interface SkateObstacle {
  readonly id: number;
  readonly kind: SkateObstacleKind;
  x: number;
  readonly w: number;
  readonly h: number;
  cleared: boolean;
  hit: boolean;
}

export interface LightningCan {
  readonly id: number;
  x: number;
  y: number;
  readonly baseY: number;
  readonly phaseOffset: number;
  collected: boolean;
}

export interface SkatePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SkateSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SkateboardJumpState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  scrollX: number;
  speed: number;
  skaterX: number;
  skaterY: number;
  skaterVy: number;
  jumpsUsed: number;
  spinAngle: number;
  spinning: boolean;
  invulnTimer: number;
  shakeTimer: number;
  nextObstacleTimer: number;
  nextCanTimer: number;
  spawnSeq: number;
  obstacles: SkateObstacle[];
  cans: LightningCan[];
  popups: SkatePopup[];
  sparks: SkateSpark[];
  bannerText: string;
  bannerTimer: number;
}

export const SKATE_GROUND_Y = 720;
export const SKATER_X = 185;
export const GRAVITY = 2350;
export const FIRST_JUMP_VY = -860;
export const DOUBLE_JUMP_VY = -790;
export const MAX_SCORE = 2000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: SkateboardJumpState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function emitSparks(state: SkateboardJumpState, x: number, y: number, color: string, count: number): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.3;
    const spd = 90 + (i % 3) * 75;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 60,
      color,
      timer: 0.38,
      maxTimer: 0.38,
    });
  }
}

export function createSkateboardJumpState(durationSec = 30): SkateboardJumpState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    scrollX: 0,
    speed: 420,
    skaterX: SKATER_X,
    skaterY: SKATE_GROUND_Y,
    skaterVy: 0,
    jumpsUsed: 0,
    spinAngle: 0,
    spinning: false,
    invulnTimer: 0,
    shakeTimer: 0,
    nextObstacleTimer: 0.9,
    nextCanTimer: 0.55,
    spawnSeq: 1,
    obstacles: [],
    cans: [],
    popups: [],
    sparks: [],
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startSkateboardJump(state: SkateboardJumpState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.scrollX = 0;
  state.speed = 420;
  state.skaterX = SKATER_X;
  state.skaterY = SKATE_GROUND_Y;
  state.skaterVy = 0;
  state.jumpsUsed = 0;
  state.spinAngle = 0;
  state.spinning = false;
  state.invulnTimer = 0;
  state.shakeTimer = 0;
  state.nextObstacleTimer = 0.85;
  state.nextCanTimer = 0.45;
  state.spawnSeq = 1;
  state.obstacles = [];
  state.cans = [
    { id: 1001, x: 520, y: 610, baseY: 610, phaseOffset: 0, collected: false },
    { id: 1002, x: 660, y: 515, baseY: 515, phaseOffset: 1.2, collected: false },
  ];
  state.popups = [];
  state.sparks = [];
  state.bannerText = "";
  state.bannerTimer = 0;
}

export function triggerSkateboardJump(state: SkateboardJumpState): { jumped: boolean; isDoubleJump: boolean } {
  if (state.phase !== "playing" || state.jumpsUsed >= 2) {
    return { jumped: false, isDoubleJump: false };
  }
  const isDoubleJump = state.jumpsUsed === 1;
  state.jumpsUsed += 1;
  state.skaterVy = isDoubleJump ? DOUBLE_JUMP_VY : FIRST_JUMP_VY;
  if (isDoubleJump) {
    state.spinning = true;
    state.spinAngle = 0;
    emitSparks(state, state.skaterX, state.skaterY - 12, "#FACC15", 8);
    state.popups.push({
      x: state.skaterX + 12,
      y: state.skaterY - 78,
      text: "翻板二段跳!",
      color: "#FDE047",
      timer: 0.65,
      maxTimer: 0.65,
    });
  } else {
    emitSparks(state, state.skaterX, SKATE_GROUND_Y - 6, "#F97316", 6);
  }
  return { jumped: true, isDoubleJump };
}

export interface SkateboardStepResult {
  readonly scoreDelta: number;
  readonly collectedCan: boolean;
  readonly clearedObstacle: boolean;
  readonly hitObstacle: boolean;
  readonly ended: boolean;
}

export function stepSkateboardJump(state: SkateboardJumpState, dt: number): SkateboardStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, collectedCan: false, clearedObstacle: false, hitObstacle: false, ended: false };
  }

  let scoreDelta = 0;
  let collectedCan = false;
  let clearedObstacle = false;
  let hitObstacle = false;

  state.elapsedSec += dt;
  state.speed = 420 + Math.min(180, (state.elapsedSec / Math.max(1, state.durationSec)) * 180);
  state.scrollX += state.speed * dt;
  state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  // Skater vertical physics
  state.skaterVy += GRAVITY * dt;
  state.skaterY += state.skaterVy * dt;
  if (state.skaterY >= SKATE_GROUND_Y) {
    if (state.jumpsUsed > 0) {
      emitSparks(state, state.skaterX, SKATE_GROUND_Y - 4, "#38BDF8", 5);
    }
    state.skaterY = SKATE_GROUND_Y;
    state.skaterVy = 0;
    state.jumpsUsed = 0;
    state.spinning = false;
    state.spinAngle = 0;
  } else if (state.spinning) {
    state.spinAngle += Math.PI * 5.2 * dt;
    if (state.spinAngle >= Math.PI * 2) {
      state.spinAngle = 0;
      state.spinning = false;
    }
  }

  // Spawn obstacles (deterministic rhythmic pattern)
  state.nextObstacleTimer -= dt;
  if (state.nextObstacleTimer <= 0) {
    state.spawnSeq += 1;
    const isRail = state.spawnSeq % 2 === 0;
    const obstacle: SkateObstacle = {
      id: state.spawnSeq,
      kind: isRail ? "rail" : "cone",
      x: 820,
      w: isRail ? 80 : 46,
      h: isRail ? 54 : 66,
      cleared: false,
      hit: false,
    };
    state.obstacles.push(obstacle);
    // Add bonus floating can right above every other obstacle
    if (state.spawnSeq % 2 === 1) {
      state.cans.push({
        id: state.spawnSeq * 10 + 1,
        x: 820,
        y: 525,
        baseY: 525,
        phaseOffset: state.spawnSeq * 0.9,
        collected: false,
      });
    }
    const baseGap = isRail ? 1.25 : 1.05;
    state.nextObstacleTimer = Math.max(0.82, baseGap - (state.elapsedSec / Math.max(1, state.durationSec)) * 0.22);
  }

  // Spawn floating lightning cans
  state.nextCanTimer -= dt;
  if (state.nextCanTimer <= 0) {
    state.spawnSeq += 1;
    const tier = state.spawnSeq % 3;
    const baseY = tier === 0 ? 605 : tier === 1 ? 500 : 430;
    state.cans.push({
      id: state.spawnSeq * 10 + 2,
      x: 830,
      y: baseY,
      baseY,
      phaseOffset: state.spawnSeq * 0.7,
      collected: false,
    });
    state.nextCanTimer = 0.82;
  }

  // Skater hitbox (forgiving inner box)
  const skaterLeft = state.skaterX - 24;
  const skaterRight = state.skaterX + 24;
  const skaterTop = state.skaterY - 78;
  const skaterBottom = state.skaterY - 6;

  // Update obstacles
  for (let i = state.obstacles.length - 1; i >= 0; i -= 1) {
    const obs = state.obstacles[i]!;
    obs.x -= state.speed * dt;
    const obsLeft = obs.x - obs.w / 2 + 6;
    const obsRight = obs.x + obs.w / 2 - 6;
    const obsTop = SKATE_GROUND_Y - obs.h + 8;
    const obsBottom = SKATE_GROUND_Y;

    if (
      !obs.hit &&
      state.invulnTimer <= 0 &&
      skaterRight > obsLeft &&
      skaterLeft < obsRight &&
      skaterBottom > obsTop &&
      skaterTop < obsBottom
    ) {
      obs.hit = true;
      hitObstacle = true;
      state.combo = 0;
      state.shakeTimer = 0.34;
      state.invulnTimer = 0.75;
      state.bannerText = "擦撞路障 · 连击重置";
      state.bannerTimer = 0.65;
      emitSparks(state, state.skaterX, state.skaterY - 25, "#F43F5E", 10);
    } else if (!obs.hit && !obs.cleared && obs.x + obs.w / 2 < state.skaterX - 26) {
      obs.cleared = true;
      clearedObstacle = true;
      const gain = addScore(state, 15);
      scoreDelta += gain;
      state.popups.push({
        x: state.skaterX + 20,
        y: state.skaterY - 88,
        text: `+${gain} 越障!`,
        color: "#38BDF8",
        timer: 0.7,
        maxTimer: 0.7,
      });
    }

    if (obs.x < -120) state.obstacles.splice(i, 1);
  }

  // Update lightning cans
  for (let i = state.cans.length - 1; i >= 0; i -= 1) {
    const can = state.cans[i]!;
    can.x -= state.speed * dt;
    can.y = can.baseY + Math.sin(state.elapsedSec * 5.2 + can.phaseOffset) * 10;

    if (!can.collected && Math.hypot(can.x - state.skaterX, can.y - (state.skaterY - 46)) <= 50) {
      can.collected = true;
      collectedCan = true;
      state.combo += 1;
      const comboBonus = Math.min(20, (state.combo - 1) * 4);
      const gain = addScore(state, 20 + comboBonus);
      scoreDelta += gain;
      emitSparks(state, can.x, can.y, "#FACC15", 10);
      state.popups.push({
        x: can.x,
        y: can.y - 18,
        text: state.combo >= 2 ? `+${gain} 闪电 x${state.combo}` : `+${gain} 闪电罐`,
        color: "#FDE047",
        timer: 0.75,
        maxTimer: 0.75,
      });
      if (state.combo > 0 && state.combo % 4 === 0) {
        state.bannerText = `${state.combo} 连击狂飙!`;
        state.bannerTimer = 0.7;
      }
    }

    if (can.collected || can.x < -80) state.cans.splice(i, 1);
  }

  // Update popups & sparks
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const p = state.popups[i]!;
    p.timer -= dt;
    p.y -= 50 * dt;
    if (p.timer <= 0) state.popups.splice(i, 1);
  }
  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const sp = state.sparks[i]!;
    sp.timer -= dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 420 * dt;
    if (sp.timer <= 0) state.sparks.splice(i, 1);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, collectedCan, clearedObstacle, hitObstacle, ended: true };
  }

  return { scoreDelta, collectedCan, clearedObstacle, hitObstacle, ended: false };
}
