export type ShuttlePhase = "waiting" | "incoming" | "smashed" | "returned";

export interface Shuttlecock {
  phase: ShuttlePhase;
  x: number;
  y: number;
  vx: number;
  vy: number;
  blazing: boolean;
  trail: { x: number; y: number; alpha: number }[];
}

export interface SmashSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SmashRingEffect {
  x: number;
  y: number;
  radius: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SmashPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface BadmintonSmashState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  rallyIndex: number;
  serveCooldown: number;
  swingTimer: number;
  swingCooldown: number;
  aiSwingTimer: number;
  shakeTimer: number;
  shuttle: Shuttlecock;
  sparks: SmashSpark[];
  rings: SmashRingEffect[];
  popups: SmashPopup[];
  bannerText: string;
  bannerTimer: number;
}

export const COURT_FLOOR_Y = 740;
export const NET_X = 375;
export const NET_TOP_Y = 535;
export const AI_X = 132;
export const PLAYER_X = 595;
export const SMASH_ZONE_X = 556;
export const SMASH_ZONE_Y = 445;
export const SMASH_PERFECT_R = 56;
export const SMASH_GOOD_R = 122;
export const SHUTTLE_GRAVITY = 720;
export const MAX_SCORE = 2000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: BadmintonSmashState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function emitSparks(
  state: BadmintonSmashState,
  x: number,
  y: number,
  color: string,
  count: number,
  speedScale = 1,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.15;
    const spd = (110 + (i % 4) * 65) * speedScale;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      size: 3.5 + (i % 3) * 1.4,
      color,
      timer: 0.42,
      maxTimer: 0.42,
    });
  }
}

export function launchBadmintonServe(state: BadmintonSmashState): void {
  state.rallyIndex += 1;
  state.aiSwingTimer = 0.24;
  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  const flightSec = Math.max(0.76, 1.04 - progress * 0.22 - (state.rallyIndex % 3) * 0.04);
  const startX = AI_X + 34;
  const startY = 515;
  const targetX = SMASH_ZONE_X + ((state.rallyIndex % 3) - 1) * 14;
  const targetY = SMASH_ZONE_Y + (((state.rallyIndex + 1) % 3) - 1) * 12;

  const vx = (targetX - startX) / flightSec;
  const vy = (targetY - startY - 0.5 * SHUTTLE_GRAVITY * flightSec * flightSec) / flightSec;

  state.shuttle = {
    phase: "incoming",
    x: startX,
    y: startY,
    vx,
    vy,
    blazing: false,
    trail: [{ x: startX, y: startY, alpha: 0.9 }],
  };
}

export function createBadmintonSmashState(durationSec = 30): BadmintonSmashState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    rallyIndex: 0,
    serveCooldown: 0,
    swingTimer: 0,
    swingCooldown: 0,
    aiSwingTimer: 0,
    shakeTimer: 0,
    shuttle: {
      phase: "waiting",
      x: AI_X + 34,
      y: 515,
      vx: 0,
      vy: 0,
      blazing: false,
      trail: [],
    },
    sparks: [],
    rings: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startBadmintonSmash(state: BadmintonSmashState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.rallyIndex = 0;
  state.serveCooldown = 0;
  state.swingTimer = 0;
  state.swingCooldown = 0;
  state.aiSwingTimer = 0;
  state.shakeTimer = 0;
  state.sparks = [];
  state.rings = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  launchBadmintonServe(state);
}

export interface BadmintonSmashActionResult {
  readonly outcome: "perfect" | "good" | "whiff";
  readonly scoreDelta: number;
}

export function triggerBadmintonSmash(state: BadmintonSmashState): BadmintonSmashActionResult {
  if (state.phase !== "playing" || state.swingCooldown > 0) {
    return { outcome: "whiff", scoreDelta: 0 };
  }

  state.swingTimer = 0.25;
  state.swingCooldown = 0.16;

  if (state.shuttle.phase !== "incoming") {
    return { outcome: "whiff", scoreDelta: 0 };
  }

  const dist = Math.hypot(state.shuttle.x - SMASH_ZONE_X, state.shuttle.y - SMASH_ZONE_Y);
  if (dist <= SMASH_PERFECT_R) {
    state.combo += 1;
    const comboBonus = Math.min(24, (state.combo - 1) * 4);
    const gain = addScore(state, 30 + comboBonus);
    state.shuttle.phase = "smashed";
    state.shuttle.blazing = true;
    state.shuttle.vx = -1140;
    state.shuttle.vy = 480;
    state.shakeTimer = 0.24;
    state.rings.push({
      x: state.shuttle.x,
      y: state.shuttle.y,
      radius: 26,
      color: "#FACC15",
      timer: 0.36,
      maxTimer: 0.36,
    });
    emitSparks(state, state.shuttle.x, state.shuttle.y, "#FACC15", 14, 1.3);
    emitSparks(state, state.shuttle.x, state.shuttle.y, "#F97316", 8, 1.0);
    state.popups.push({
      x: SMASH_ZONE_X - 10,
      y: SMASH_ZONE_Y - 58,
      text: state.combo >= 2 ? `+${gain} 烈焰暴扣 x${state.combo}` : `+${gain} 烈焰暴扣!`,
      color: "#FEF08A",
      timer: 0.78,
      maxTimer: 0.78,
    });
    if (state.combo >= 3) {
      state.bannerText = `${state.combo} 连击 · 黄金暴扣!`;
      state.bannerTimer = 0.68;
    }
    return { outcome: "perfect", scoreDelta: gain };
  }

  if (dist <= SMASH_GOOD_R) {
    state.combo += 1;
    const comboBonus = Math.min(12, (state.combo - 1) * 2);
    const gain = addScore(state, 14 + comboBonus);
    state.shuttle.phase = "returned";
    state.shuttle.blazing = false;
    state.shuttle.vx = -760;
    state.shuttle.vy = -190;
    state.rings.push({
      x: state.shuttle.x,
      y: state.shuttle.y,
      radius: 22,
      color: "#38BDF8",
      timer: 0.3,
      maxTimer: 0.3,
    });
    emitSparks(state, state.shuttle.x, state.shuttle.y, "#38BDF8", 10, 0.9);
    state.popups.push({
      x: SMASH_ZONE_X - 10,
      y: SMASH_ZONE_Y - 52,
      text: `+${gain} 精准回球`,
      color: "#BAE6FD",
      timer: 0.7,
      maxTimer: 0.7,
    });
    return { outcome: "good", scoreDelta: gain };
  }

  state.popups.push({
    x: SMASH_ZONE_X,
    y: SMASH_ZONE_Y - 46,
    text: "挥拍时机偏早",
    color: "#CBD5E1",
    timer: 0.45,
    maxTimer: 0.45,
  });
  return { outcome: "whiff", scoreDelta: 0 };
}

export interface BadmintonStepResult {
  readonly missed: boolean;
  readonly landedAiSide: boolean;
  readonly ended: boolean;
}

export function stepBadmintonSmash(state: BadmintonSmashState, dt: number): BadmintonStepResult {
  if (state.phase !== "playing") {
    return { missed: false, landedAiSide: false, ended: false };
  }

  let missed = false;
  let landedAiSide = false;

  state.elapsedSec += dt;
  state.swingTimer = Math.max(0, state.swingTimer - dt);
  state.swingCooldown = Math.max(0, state.swingCooldown - dt);
  state.aiSwingTimer = Math.max(0, state.aiSwingTimer - dt);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  // Serve next rally ball when waiting
  if (state.shuttle.phase === "waiting") {
    state.serveCooldown -= dt;
    if (state.serveCooldown <= 0) {
      launchBadmintonServe(state);
    }
  } else {
    const sh = state.shuttle;
    const gravity = sh.phase === "smashed" ? 180 : SHUTTLE_GRAVITY;
    sh.vy += gravity * dt;
    sh.x += sh.vx * dt;
    sh.y += sh.vy * dt;

    sh.trail.push({ x: sh.x, y: sh.y, alpha: 0.95 });
    if (sh.trail.length > 18) sh.trail.shift();
    for (const pt of sh.trail) {
      pt.alpha = Math.max(0, pt.alpha - dt * 2.4);
    }

    if (sh.phase === "incoming") {
      if (sh.y >= COURT_FLOOR_Y - 12 || sh.x > 745) {
        missed = true;
        state.combo = 0;
        state.shakeTimer = 0.24;
        state.bannerText = "漏球 · 连击重置";
        state.bannerTimer = 0.6;
        emitSparks(state, clamp(sh.x, 420, 720), COURT_FLOOR_Y - 12, "#F43F5E", 10, 0.9);
        sh.phase = "waiting";
        sh.trail = [];
        state.serveCooldown = 0.36;
      }
    } else if (sh.phase === "smashed" || sh.phase === "returned") {
      if (sh.y >= COURT_FLOOR_Y - 12 || sh.x <= 155) {
        landedAiSide = true;
        const impactX = clamp(sh.x, 120, 340);
        const impactY = Math.min(sh.y, COURT_FLOOR_Y - 12);
        emitSparks(
          state,
          impactX,
          impactY,
          sh.blazing ? "#FACC15" : "#38BDF8",
          sh.blazing ? 14 : 8,
          sh.blazing ? 1.2 : 0.85,
        );
        if (sh.blazing) {
          state.rings.push({
            x: impactX,
            y: impactY,
            radius: 18,
            color: "#F97316",
            timer: 0.32,
            maxTimer: 0.32,
          });
        }
        sh.phase = "waiting";
        sh.trail = [];
        state.serveCooldown = 0.32;
      }
    }
  }

  // Update effects
  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const sp = state.sparks[i]!;
    sp.timer -= dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 280 * dt;
    if (sp.timer <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i -= 1) {
    const r = state.rings[i]!;
    r.timer -= dt;
    r.radius += 260 * dt;
    if (r.timer <= 0) state.rings.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i]!;
    pop.timer -= dt;
    pop.y -= 52 * dt;
    if (pop.timer <= 0) state.popups.splice(i, 1);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { missed, landedAiSide, ended: true };
  }

  return { missed, landedAiSide, ended: false };
}
