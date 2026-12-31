export interface SurfShell {
  readonly id: number;
  x: number;
  y: number;
  readonly baseY: number;
  readonly phaseOffset: number;
  collected: boolean;
}

export interface SurfRamp {
  readonly id: number;
  x: number;
  y: number;
  triggered: boolean;
}

export interface SurfCoral {
  readonly id: number;
  x: number;
  y: number;
  readonly radius: number;
  hit: boolean;
}

export interface SurfSpray {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SurfPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SurfWaveState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  scrollX: number;
  speed: number;
  surferY: number;
  surferVy: number;
  targetY: number | null;
  steerDir: -1 | 0 | 1;
  trickTimer: number;
  trickAngle: number;
  airLift: number;
  invulnTimer: number;
  shakeTimer: number;
  nextShellTimer: number;
  nextRampTimer: number;
  nextCoralTimer: number;
  spawnSeq: number;
  wakeAccum: number;
  shells: SurfShell[];
  ramps: SurfRamp[];
  corals: SurfCoral[];
  sprays: SurfSpray[];
  popups: SurfPopup[];
  bannerText: string;
  bannerTimer: number;
}

export const SURFER_X = 185;
export const WAVE_TOP_Y = 275;
export const WAVE_BOTTOM_Y = 715;
export const SURF_LANES = [325, 435, 545, 655] as const;
export const MAX_SCORE = 2000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: SurfWaveState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function emitSpray(
  state: SurfWaveState,
  x: number,
  y: number,
  color: string,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.2;
    const spd = 85 + (i % 4) * 55;
    state.sprays.push({
      x,
      y,
      vx: Math.cos(angle) * spd - 45,
      vy: Math.sin(angle) * spd - 35,
      size: 3.5 + (i % 3) * 1.5,
      color,
      timer: 0.4,
      maxTimer: 0.4,
    });
  }
}

export function createSurfWaveState(durationSec = 30): SurfWaveState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    scrollX: 0,
    speed: 380,
    surferY: 495,
    surferVy: 0,
    targetY: null,
    steerDir: 0,
    trickTimer: 0,
    trickAngle: 0,
    airLift: 0,
    invulnTimer: 0,
    shakeTimer: 0,
    nextShellTimer: 0.55,
    nextRampTimer: 1.9,
    nextCoralTimer: 1.15,
    spawnSeq: 1,
    wakeAccum: 0,
    shells: [],
    ramps: [],
    corals: [],
    sprays: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startSurfWave(state: SurfWaveState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.scrollX = 0;
  state.speed = 380;
  state.surferY = 495;
  state.surferVy = 0;
  state.targetY = null;
  state.steerDir = 0;
  state.trickTimer = 0;
  state.trickAngle = 0;
  state.airLift = 0;
  state.invulnTimer = 0;
  state.shakeTimer = 0;
  state.nextShellTimer = 0.65;
  state.nextRampTimer = 1.75;
  state.nextCoralTimer = 1.1;
  state.spawnSeq = 2;
  state.wakeAccum = 0;
  state.shells = [
    { id: 1001, x: 520, y: 495, baseY: 495, phaseOffset: 0, collected: false },
    { id: 1002, x: 660, y: 410, baseY: 410, phaseOffset: 1.1, collected: false },
  ];
  state.ramps = [
    { id: 2001, x: 780, y: 545, triggered: false },
  ];
  state.corals = [];
  state.sprays = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
}

export function setSurfTargetY(state: SurfWaveState, y: number | null): void {
  state.targetY = y === null ? null : clamp(y, WAVE_TOP_Y, WAVE_BOTTOM_Y);
}

export function setSurfSteerDir(state: SurfWaveState, dir: -1 | 0 | 1): void {
  state.steerDir = dir;
  if (dir !== 0) {
    state.targetY = null;
  }
}

export interface SurfWaveStepResult {
  readonly scoreDelta: number;
  readonly collectedShell: boolean;
  readonly hitRamp: boolean;
  readonly hitCoral: boolean;
  readonly ended: boolean;
}

export function stepSurfWave(state: SurfWaveState, dt: number): SurfWaveStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, collectedShell: false, hitRamp: false, hitCoral: false, ended: false };
  }

  let scoreDelta = 0;
  let collectedShell = false;
  let hitRamp = false;
  let hitCoral = false;

  state.elapsedSec += dt;
  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.speed = 380 + progress * 175;
  state.scrollX += state.speed * dt;
  state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  // Smooth vertical steering across wave lanes
  const prevY = state.surferY;
  if (state.steerDir !== 0) {
    state.surferY = clamp(state.surferY + state.steerDir * 490 * dt, WAVE_TOP_Y, WAVE_BOTTOM_Y);
  } else if (state.targetY !== null) {
    const diff = state.targetY - state.surferY;
    state.surferY = clamp(state.surferY + diff * Math.min(1, 13 * dt), WAVE_TOP_Y, WAVE_BOTTOM_Y);
  }
  state.surferVy = dt > 0 ? (state.surferY - prevY) / dt : 0;

  // Air trick spin arc after hitting a ramp buoy
  if (state.trickTimer > 0) {
    state.trickTimer = Math.max(0, state.trickTimer - dt);
    const t = 1 - state.trickTimer / 0.68;
    state.trickAngle = t * Math.PI * 2;
    state.airLift = Math.sin(t * Math.PI) * 76;
  } else {
    state.trickAngle = 0;
    state.airLift = 0;
  }

  // Wake foam spray
  state.wakeAccum += dt;
  if (state.wakeAccum >= 0.045 && state.airLift < 10) {
    state.wakeAccum = 0;
    state.sprays.push({
      x: SURFER_X - 34,
      y: state.surferY + 12,
      vx: -state.speed * 0.42,
      vy: (Math.sin(state.elapsedSec * 12) * 28) - state.surferVy * 0.15,
      size: 4.5,
      color: "#CFFAFE",
      timer: 0.3,
      maxTimer: 0.3,
    });
  }

  // Spawn golden shells
  state.nextShellTimer -= dt;
  if (state.nextShellTimer <= 0) {
    state.spawnSeq += 1;
    const laneY = SURF_LANES[state.spawnSeq % SURF_LANES.length]!;
    state.shells.push({
      id: state.spawnSeq * 10 + 1,
      x: 825,
      y: laneY,
      baseY: laneY,
      phaseOffset: state.spawnSeq * 0.8,
      collected: false,
    });
    state.nextShellTimer = Math.max(0.56, 0.78 - progress * 0.16);
  }

  // Spawn glowing ramp buoys
  state.nextRampTimer -= dt;
  if (state.nextRampTimer <= 0) {
    state.spawnSeq += 1;
    const laneY = SURF_LANES[(state.spawnSeq + 1) % SURF_LANES.length]!;
    state.ramps.push({
      id: state.spawnSeq * 10 + 2,
      x: 840,
      y: laneY,
      triggered: false,
    });
    state.nextRampTimer = Math.max(1.85, 2.5 - progress * 0.45);
  }

  // Spawn coral rocks avoiding ramp/shell overlap
  state.nextCoralTimer -= dt;
  if (state.nextCoralTimer <= 0) {
    state.spawnSeq += 1;
    const laneY = SURF_LANES[(state.spawnSeq + 2) % SURF_LANES.length]!;
    const crowded =
      state.ramps.some((r) => r.x > 640 && Math.abs(r.y - laneY) < 75) ||
      state.shells.some((s) => s.x > 680 && Math.abs(s.y - laneY) < 60);
    if (!crowded) {
      state.corals.push({
        id: state.spawnSeq * 10 + 3,
        x: 830,
        y: laneY,
        radius: 30,
        hit: false,
      });
    }
    state.nextCoralTimer = Math.max(0.76, 1.18 - progress * 0.3);
  }

  // Update golden shells
  for (let i = state.shells.length - 1; i >= 0; i -= 1) {
    const sh = state.shells[i]!;
    sh.x -= state.speed * dt;
    sh.y = sh.baseY + Math.sin(state.elapsedSec * 4.8 + sh.phaseOffset) * 10;

    if (!sh.collected && Math.hypot(sh.x - SURFER_X, sh.y - state.surferY) <= 52) {
      sh.collected = true;
      collectedShell = true;
      state.combo += 1;
      const comboBonus = Math.min(15, (state.combo - 1) * 3);
      const gain = addScore(state, 15 + comboBonus);
      scoreDelta += gain;
      emitSpray(state, sh.x, sh.y, "#FDE047", 10);
      state.popups.push({
        x: sh.x,
        y: sh.y - 24,
        text: state.combo >= 2 ? `+${gain} 金贝 x${state.combo}` : `+${gain} 金贝壳`,
        color: "#FEF08A",
        timer: 0.72,
        maxTimer: 0.72,
      });
    }
    if (sh.collected || sh.x < -80) state.shells.splice(i, 1);
  }

  // Update ramp buoys
  for (let i = state.ramps.length - 1; i >= 0; i -= 1) {
    const ramp = state.ramps[i]!;
    ramp.x -= state.speed * dt;
    if (!ramp.triggered && Math.hypot(ramp.x - SURFER_X, ramp.y - state.surferY) <= 56) {
      ramp.triggered = true;
      hitRamp = true;
      state.combo += 1;
      const comboBonus = Math.min(20, (state.combo - 1) * 4);
      const gain = addScore(state, 28 + comboBonus);
      scoreDelta += gain;
      state.trickTimer = 0.68;
      state.trickAngle = 0;
      emitSpray(state, ramp.x, ramp.y, "#38BDF8", 12);
      emitSpray(state, ramp.x, ramp.y - 12, "#FDE047", 8);
      state.popups.push({
        x: SURFER_X + 20,
        y: state.surferY - 68,
        text: `+${gain} 腾空翻浪!`,
        color: "#FDE047",
        timer: 0.8,
        maxTimer: 0.8,
      });
      if (state.combo >= 3) {
        state.bannerText = `${state.combo} 连击 · 浪尖特技!`;
        state.bannerTimer = 0.72;
      }
    }
    if (ramp.x < -100) state.ramps.splice(i, 1);
  }

  // Update coral rocks
  for (let i = state.corals.length - 1; i >= 0; i -= 1) {
    const coral = state.corals[i]!;
    coral.x -= state.speed * dt;
    if (
      !coral.hit &&
      state.invulnTimer <= 0 &&
      state.airLift < 24 &&
      Math.hypot(coral.x - SURFER_X, coral.y - state.surferY) < coral.radius + 22
    ) {
      coral.hit = true;
      hitCoral = true;
      state.combo = 0;
      state.shakeTimer = 0.34;
      state.invulnTimer = 0.78;
      state.bannerText = "擦撞礁石 · 连击重置";
      state.bannerTimer = 0.65;
      emitSpray(state, coral.x, coral.y, "#FB7185", 12);
    }
    if (coral.x < -100) state.corals.splice(i, 1);
  }

  // Update sprays & popups
  for (let i = state.sprays.length - 1; i >= 0; i -= 1) {
    const sp = state.sprays[i]!;
    sp.timer -= dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    if (sp.timer <= 0) state.sprays.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i]!;
    pop.timer -= dt;
    pop.y -= 50 * dt;
    if (pop.timer <= 0) state.popups.splice(i, 1);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, collectedShell, hitRamp, hitCoral, ended: true };
  }

  return { scoreDelta, collectedShell, hitRamp, hitCoral, ended: false };
}
