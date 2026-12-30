export type PitchKind = "fastball" | "curveball";
export type PitchStatus = "windup" | "pitching" | "hit_fly" | "cooldown";
export type SwingOutcome = "none" | "homerun" | "hit" | "strike";

export interface BaseballSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface BaseballPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface BaseballTrailPoint {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly homerun: boolean;
}

export interface BaseballHomerunState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  homerunCount: number;
  elapsedSec: number;
  durationSec: number;
  pitchStatus: PitchStatus;
  pitchKind: PitchKind;
  pitchSeq: number;
  pitchTimer: number;
  pitchSpeed: number;
  curveAmplitude: number;
  ballX: number;
  ballY: number;
  ballScale: number;
  flyVx: number;
  flyVy: number;
  flyGravity: number;
  flyIsHomerun: boolean;
  swingJudged: boolean;
  swingAnimTimer: number;
  swingCooldown: number;
  trail: BaseballTrailPoint[];
  sparks: BaseballSpark[];
  popups: BaseballPopup[];
  bannerText: string;
  bannerTimer: number;
}

export const MOUND_Y = 240;
export const STRIKE_ZONE_Y = 680;
export const PERFECT_WINDOW_PX = 42;
export const GOOD_WINDOW_PX = 95;
export const MAX_SCORE = 2000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: BaseballHomerunState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function emitFireworks(state: BaseballHomerunState, x: number, y: number, count: number, homerun: boolean): void {
  const palette = homerun
    ? ["#FDE047", "#F59E0B", "#38BDF8", "#F43F5E", "#FFFFFF"]
    : ["#34D399", "#FDE047", "#FFFFFF"];
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.15;
    const speed = homerun ? 140 + (i % 4) * 85 : 90 + (i % 3) * 55;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (homerun ? 90 : 40),
      color: palette[i % palette.length]!,
      timer: homerun ? 0.65 : 0.42,
      maxTimer: homerun ? 0.65 : 0.42,
    });
  }
}

function queueWindup(state: BaseballHomerunState): void {
  state.pitchSeq += 1;
  state.pitchStatus = "windup";
  state.pitchTimer = 0.36;
  state.pitchKind = state.pitchSeq % 3 === 0 ? "curveball" : "fastball";
  const paceBoost = Math.min(130, (state.elapsedSec / Math.max(1, state.durationSec)) * 130);
  state.pitchSpeed = (state.pitchKind === "curveball" ? 450 : 540) + paceBoost;
  state.curveAmplitude = state.pitchKind === "curveball" ? (state.pitchSeq % 2 === 0 ? 78 : -78) : 0;
  state.ballX = 375;
  state.ballY = MOUND_Y;
  state.ballScale = 0.35;
  state.swingJudged = false;
  state.flyIsHomerun = false;
  state.trail = [];
}

export function createBaseballHomerunState(durationSec = 30): BaseballHomerunState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    homerunCount: 0,
    elapsedSec: 0,
    durationSec,
    pitchStatus: "windup",
    pitchKind: "fastball",
    pitchSeq: 0,
    pitchTimer: 0.36,
    pitchSpeed: 540,
    curveAmplitude: 0,
    ballX: 375,
    ballY: MOUND_Y,
    ballScale: 0.35,
    flyVx: 0,
    flyVy: 0,
    flyGravity: 0,
    flyIsHomerun: false,
    swingJudged: false,
    swingAnimTimer: 0,
    swingCooldown: 0,
    trail: [],
    sparks: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startBaseballHomerun(state: BaseballHomerunState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.homerunCount = 0;
  state.elapsedSec = 0;
  state.pitchSeq = 0;
  state.swingAnimTimer = 0;
  state.swingCooldown = 0;
  state.sparks = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  queueWindup(state);
}

export interface SwingResult {
  readonly swung: boolean;
  readonly outcome: SwingOutcome;
  readonly scoreDelta: number;
}

export function swingBaseballBat(state: BaseballHomerunState): SwingResult {
  if (state.phase !== "playing" || state.swingCooldown > 0) {
    return { swung: false, outcome: "none", scoreDelta: 0 };
  }
  state.swingAnimTimer = 0.24;
  state.swingCooldown = 0.22;

  if (state.pitchStatus !== "pitching" || state.swingJudged) {
    return { swung: true, outcome: "none", scoreDelta: 0 };
  }

  state.swingJudged = true;
  const dist = Math.abs(state.ballY - STRIKE_ZONE_Y);

  if (dist < PERFECT_WINDOW_PX) {
    state.combo += 1;
    state.homerunCount += 1;
    const comboBonus = Math.min(25, (state.combo - 1) * 5);
    const gain = addScore(state, 40 + comboBonus);
    state.pitchStatus = "hit_fly";
    state.pitchTimer = 0.56;
    state.flyIsHomerun = true;
    state.flyVx = ((state.pitchSeq % 3) - 1) * 145;
    state.flyVy = -1120;
    state.flyGravity = 420;
    state.bannerText = state.combo >= 2 ? `HOME RUN ${state.combo}连轰!` : "HOME RUN 全垒打!";
    state.bannerTimer = 0.78;
    emitFireworks(state, state.ballX, STRIKE_ZONE_Y, 18, true);
    emitFireworks(state, 375 + state.flyVx * 0.45, 180, 14, true);
    state.popups.push({
      x: 375,
      y: STRIKE_ZONE_Y - 56,
      text: `+${gain} 全垒打!`,
      color: "#FDE047",
      timer: 0.85,
      maxTimer: 0.85,
    });
    return { swung: true, outcome: "homerun", scoreDelta: gain };
  }

  if (dist < GOOD_WINDOW_PX) {
    state.combo += 1;
    const comboBonus = Math.min(12, (state.combo - 1) * 2);
    const gain = addScore(state, 18 + comboBonus);
    state.pitchStatus = "hit_fly";
    state.pitchTimer = 0.46;
    state.flyIsHomerun = false;
    state.flyVx = state.ballY < STRIKE_ZONE_Y ? -230 : 230;
    state.flyVy = -760;
    state.flyGravity = 680;
    state.bannerText = "BASE HIT 安打!";
    state.bannerTimer = 0.55;
    emitFireworks(state, state.ballX, state.ballY, 10, false);
    state.popups.push({
      x: 375,
      y: STRIKE_ZONE_Y - 46,
      text: `+${gain} 安打`,
      color: "#6EE7B7",
      timer: 0.7,
      maxTimer: 0.7,
    });
    return { swung: true, outcome: "hit", scoreDelta: gain };
  }

  // Early or late strike
  state.combo = 0;
  state.bannerText = state.ballY < STRIKE_ZONE_Y ? "挥棒过早 · STRIKE" : "挥棒偏晚 · STRIKE";
  state.bannerTimer = 0.52;
  state.popups.push({
    x: 375,
    y: STRIKE_ZONE_Y - 42,
    text: "STRIKE",
    color: "#FDA4AF",
    timer: 0.6,
    maxTimer: 0.6,
  });
  return { swung: true, outcome: "strike", scoreDelta: 0 };
}

export interface BaseballStepResult {
  readonly missedStrike: boolean;
  readonly ended: boolean;
}

export function stepBaseballHomerun(state: BaseballHomerunState, dt: number): BaseballStepResult {
  if (state.phase !== "playing") {
    return { missedStrike: false, ended: false };
  }

  let missedStrike = false;
  state.elapsedSec += dt;
  state.swingAnimTimer = Math.max(0, state.swingAnimTimer - dt);
  state.swingCooldown = Math.max(0, state.swingCooldown - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const sp = state.sparks[i]!;
    sp.timer -= dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 320 * dt;
    if (sp.timer <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const p = state.popups[i]!;
    p.timer -= dt;
    p.y -= 48 * dt;
    if (p.timer <= 0) state.popups.splice(i, 1);
  }

  if (state.pitchStatus === "windup") {
    state.pitchTimer -= dt;
    state.ballX = 375;
    state.ballY = MOUND_Y;
    state.ballScale = 0.35;
    if (state.pitchTimer <= 0) {
      state.pitchStatus = "pitching";
    }
  } else if (state.pitchStatus === "pitching") {
    state.ballY += state.pitchSpeed * dt;
    const progress = clamp((state.ballY - MOUND_Y) / (STRIKE_ZONE_Y - MOUND_Y), 0, 1.3);
    state.ballX = 375 + Math.sin(clamp(progress, 0, 1) * Math.PI) * state.curveAmplitude;
    state.ballScale = 0.34 + progress * 0.72;
    state.trail.push({ x: state.ballX, y: state.ballY, r: 24 * state.ballScale, homerun: false });
    if (state.trail.length > 8) state.trail.shift();

    if (state.ballY > 770) {
      if (!state.swingJudged) {
        missedStrike = true;
        state.combo = 0;
        state.bannerText = "漏击好球 · STRIKE";
        state.bannerTimer = 0.5;
      }
      state.pitchStatus = "cooldown";
      state.pitchTimer = 0.28;
    }
  } else if (state.pitchStatus === "hit_fly") {
    state.pitchTimer -= dt;
    state.ballX += state.flyVx * dt;
    state.ballY += state.flyVy * dt;
    state.flyVy += state.flyGravity * dt;
    state.ballScale = Math.max(0.24, state.ballScale - 1.15 * dt);
    state.trail.push({ x: state.ballX, y: state.ballY, r: 26 * state.ballScale, homerun: state.flyIsHomerun });
    if (state.trail.length > 14) state.trail.shift();

    if (state.pitchTimer <= 0) {
      queueWindup(state);
    }
  } else if (state.pitchStatus === "cooldown") {
    state.pitchTimer -= dt;
    if (state.pitchTimer <= 0) {
      queueWindup(state);
    }
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { missedStrike, ended: true };
  }

  return { missedStrike, ended: false };
}
