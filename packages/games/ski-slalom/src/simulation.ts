export type SkiGateColor = "red" | "blue";
export type SkiHazardKind = "pine" | "snowball";

export interface SkiGate {
  readonly id: number;
  readonly color: SkiGateColor;
  x: number;
  y: number;
  readonly width: number;
  passed: boolean;
  missed: boolean;
}

export interface SkiHazard {
  readonly id: number;
  readonly kind: SkiHazardKind;
  x: number;
  y: number;
  vx: number;
  readonly radius: number;
  hit: boolean;
}

export interface SkiTrailPoint {
  x: number;
  y: number;
  alpha: number;
}

export interface SkiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SkiPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SkiSlalomState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  scrollY: number;
  speed: number;
  skierX: number;
  skierVx: number;
  targetX: number | null;
  steerDir: -1 | 0 | 1;
  invulnTimer: number;
  shakeTimer: number;
  nextGateTimer: number;
  nextHazardTimer: number;
  spawnSeq: number;
  trailAccum: number;
  gates: SkiGate[];
  hazards: SkiHazard[];
  trail: SkiTrailPoint[];
  particles: SkiParticle[];
  popups: SkiPopup[];
  bannerText: string;
  bannerTimer: number;
}

export const SKIER_Y = 690;
export const SKI_MIN_X = 76;
export const SKI_MAX_X = 674;
export const MAX_SCORE = 2000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: SkiSlalomState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function emitParticles(
  state: SkiSlalomState,
  x: number,
  y: number,
  color: string,
  count: number,
  spread = 180,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.25;
    const spd = 70 + (i % 4) * (spread / 4);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      size: 3.5 + (i % 3) * 1.5,
      color,
      timer: 0.42,
      maxTimer: 0.42,
    });
  }
}

export function createSkiSlalomState(durationSec = 30): SkiSlalomState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    scrollY: 0,
    speed: 370,
    skierX: 375,
    skierVx: 0,
    targetX: null,
    steerDir: 0,
    invulnTimer: 0,
    shakeTimer: 0,
    nextGateTimer: 0.85,
    nextHazardTimer: 0.65,
    spawnSeq: 1,
    trailAccum: 0,
    gates: [],
    hazards: [],
    trail: [],
    particles: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startSkiSlalom(state: SkiSlalomState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.scrollY = 0;
  state.speed = 370;
  state.skierX = 375;
  state.skierVx = 0;
  state.targetX = null;
  state.steerDir = 0;
  state.invulnTimer = 0;
  state.shakeTimer = 0;
  state.nextGateTimer = 0.95;
  state.nextHazardTimer = 0.72;
  state.spawnSeq = 2;
  state.trailAccum = 0;
  state.gates = [
    { id: 1, color: "red", x: 375, y: 260, width: 176, passed: false, missed: false },
    { id: 2, color: "blue", x: 255, y: -40, width: 172, passed: false, missed: false },
  ];
  state.hazards = [
    { id: 101, kind: "pine", x: 560, y: 120, vx: 0, radius: 28, hit: false },
  ];
  state.trail = [];
  state.particles = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
}

export function setSkiTargetX(state: SkiSlalomState, x: number | null): void {
  state.targetX = x === null ? null : clamp(x, SKI_MIN_X, SKI_MAX_X);
}

export function setSkiSteerDir(state: SkiSlalomState, dir: -1 | 0 | 1): void {
  state.steerDir = dir;
  if (dir !== 0) {
    state.targetX = null;
  }
}

export interface SkiSlalomStepResult {
  readonly scoreDelta: number;
  readonly passedGate: boolean;
  readonly hitHazard: boolean;
  readonly ended: boolean;
}

export function stepSkiSlalom(state: SkiSlalomState, dt: number): SkiSlalomStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, passedGate: false, hitHazard: false, ended: false };
  }

  let scoreDelta = 0;
  let passedGate = false;
  let hitHazard = false;

  state.elapsedSec += dt;
  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.speed = 370 + progress * 170;
  state.scrollY += state.speed * dt;
  state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  // Smooth horizontal steering
  const prevX = state.skierX;
  if (state.steerDir !== 0) {
    state.skierX = clamp(state.skierX + state.steerDir * 560 * dt, SKI_MIN_X, SKI_MAX_X);
  } else if (state.targetX !== null) {
    const diff = state.targetX - state.skierX;
    state.skierX = clamp(state.skierX + diff * Math.min(1, 14 * dt), SKI_MIN_X, SKI_MAX_X);
  }
  state.skierVx = dt > 0 ? (state.skierX - prevX) / dt : 0;

  // Record ski carving trail & powder spray
  state.trailAccum += dt;
  if (state.trailAccum >= 0.028) {
    state.trailAccum = 0;
    state.trail.push({ x: state.skierX, y: SKIER_Y + 26, alpha: 0.85 });
    if (Math.abs(state.skierVx) > 130) {
      state.particles.push({
        x: state.skierX - Math.sign(state.skierVx) * 16,
        y: SKIER_Y + 22,
        vx: -state.skierVx * 0.28,
        vy: 90,
        size: 3.5,
        color: "#E0F2FE",
        timer: 0.28,
        maxTimer: 0.28,
      });
    }
  }
  for (let i = state.trail.length - 1; i >= 0; i -= 1) {
    const pt = state.trail[i]!;
    pt.y += state.speed * dt;
    pt.alpha -= dt * 1.45;
    if (pt.alpha <= 0 || pt.y > 930) state.trail.splice(i, 1);
  }

  // Spawn alternating red/blue slalom gates
  state.nextGateTimer -= dt;
  if (state.nextGateTimer <= 0) {
    state.spawnSeq += 1;
    const isRed = state.spawnSeq % 2 === 1;
    const pattern = [215, 535, 290, 485, 195, 555, 375];
    const gx = pattern[state.spawnSeq % pattern.length]!;
    const width = Math.max(146, 178 - Math.round(progress * 28));
    state.gates.push({
      id: state.spawnSeq,
      color: isRed ? "red" : "blue",
      x: gx,
      y: -60,
      width,
      passed: false,
      missed: false,
    });
    // Place flanking pine outside the gate corridor
    const flankX = gx < 375 ? clamp(gx + width / 2 + 115, 110, 660) : clamp(gx - width / 2 - 115, 90, 640);
    state.hazards.push({
      id: state.spawnSeq * 10 + 1,
      kind: "pine",
      x: flankX,
      y: -78,
      vx: 0,
      radius: 28,
      hit: false,
    });
    state.nextGateTimer = Math.max(0.76, 1.08 - progress * 0.24);
  }

  // Spawn independent pine trees & rolling snowballs
  state.nextHazardTimer -= dt;
  if (state.nextHazardTimer <= 0) {
    state.spawnSeq += 1;
    const isSnowball = state.spawnSeq % 3 === 0;
    const hx = 120 + ((state.spawnSeq * 137) % 510);
    const blockedByGate = state.gates.some((g) => g.y < 140 && Math.abs(g.x - hx) < g.width * 0.62);
    if (!blockedByGate) {
      state.hazards.push({
        id: state.spawnSeq * 10 + 2,
        kind: isSnowball ? "snowball" : "pine",
        x: hx,
        y: -55,
        vx: isSnowball ? (state.spawnSeq % 2 === 0 ? 78 : -78) : 0,
        radius: isSnowball ? 24 : 28,
        hit: false,
      });
    }
    state.nextHazardTimer = Math.max(0.68, 0.96 - progress * 0.2);
  }

  // Update gates
  for (let i = state.gates.length - 1; i >= 0; i -= 1) {
    const gate = state.gates[i]!;
    gate.y += state.speed * dt;
    if (!gate.passed && !gate.missed && gate.y >= SKIER_Y - 12 && gate.y <= SKIER_Y + 34) {
      if (Math.abs(state.skierX - gate.x) <= gate.width / 2 + 12) {
        gate.passed = true;
        passedGate = true;
        state.combo += 1;
        const comboBonus = Math.min(18, (state.combo - 1) * 3);
        const gain = addScore(state, 18 + comboBonus);
        scoreDelta += gain;
        const tint = gate.color === "red" ? "#F97316" : "#38BDF8";
        emitParticles(state, gate.x, SKIER_Y - 12, tint, 10, 210);
        state.popups.push({
          x: state.skierX,
          y: SKIER_Y - 72,
          text: state.combo >= 2 ? `+${gain} 回转 x${state.combo}` : `+${gain} 穿越旗门`,
          color: "#FEF08A",
          timer: 0.72,
          maxTimer: 0.72,
        });
        if (state.combo > 0 && state.combo % 4 === 0) {
          state.bannerText = `${state.combo} 连穿旗门 · 极速俯冲!`;
          state.bannerTimer = 0.72;
        }
      }
    } else if (!gate.passed && !gate.missed && gate.y > SKIER_Y + 34) {
      gate.missed = true;
    }
    if (gate.y > 960) state.gates.splice(i, 1);
  }

  // Update hazards
  for (let i = state.hazards.length - 1; i >= 0; i -= 1) {
    const hz = state.hazards[i]!;
    hz.y += state.speed * dt;
    hz.x += hz.vx * dt;
    if (hz.x < 70 || hz.x > 680) {
      hz.vx = -hz.vx;
      hz.x = clamp(hz.x, 70, 680);
    }

    if (
      !hz.hit &&
      state.invulnTimer <= 0 &&
      Math.hypot(hz.x - state.skierX, hz.y - SKIER_Y) < hz.radius + 22
    ) {
      hz.hit = true;
      hitHazard = true;
      state.combo = 0;
      state.shakeTimer = 0.34;
      state.invulnTimer = 0.78;
      state.bannerText = hz.kind === "pine" ? "擦撞松树 · 连击重置" : "滚雪球冲击 · 连击重置";
      state.bannerTimer = 0.65;
      emitParticles(state, hz.x, hz.y, "#F8FAFC", 12, 220);
    }

    if (hz.y > 960) state.hazards.splice(i, 1);
  }

  // Update particles & popups
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i]!;
    p.timer -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.timer <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i]!;
    pop.timer -= dt;
    pop.y -= 52 * dt;
    if (pop.timer <= 0) state.popups.splice(i, 1);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, passedGate, hitHazard, ended: true };
  }

  return { scoreDelta, passedGate, hitHazard, ended: false };
}
