export interface LilyPad {
  readonly id: number;
  readonly row: number;
  x: number;
  readonly y: number;
  readonly radiusX: number;
  readonly vx: number;
  readonly notchAngle: number;
}

export interface PondFirefly {
  readonly id: number;
  readonly row: number;
  x: number;
  readonly baseY: number;
  y: number;
  readonly phase: number;
  collected: boolean;
}

export interface WaterRipple {
  x: number;
  y: number;
  radius: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface PondSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface PondPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface FrogCrossState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  wave: number;
  elapsedSec: number;
  durationSec: number;
  frogRow: number;
  highestRowThisRun: number;
  frogX: number;
  frogY: number;
  hopActive: boolean;
  hopTimer: number;
  hopDuration: number;
  hopStartX: number;
  hopStartY: number;
  hopTargetX: number;
  hopTargetY: number;
  hopTargetRow: number;
  attachedPadId: number | null;
  respawnTimer: number;
  respawnMode: "none" | "splash" | "goal";
  shakeTimer: number;
  pads: LilyPad[];
  fireflies: PondFirefly[];
  ripples: WaterRipple[];
  sparks: PondSpark[];
  popups: PondPopup[];
  bannerText: string;
  bannerTimer: number;
}

/** Row 0 = bottom start bank, rows 1..5 = 5 river lanes, row 6 = top golden lotus goal bank */
export const FROG_LANE_Y = [762, 660, 558, 456, 354, 252, 150] as const;
export const FROG_START_X = 375;
export const FROG_MIN_X = 56;
export const FROG_MAX_X = 694;
export const MAX_SCORE = 2000;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: FrogCrossState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function emitSparks(
  state: FrogCrossState,
  x: number,
  y: number,
  color: string,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.25;
    const spd = 80 + (i % 4) * 55;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 35,
      color,
      timer: 0.42,
      maxTimer: 0.42,
    });
  }
}

export function buildPondWave(wave: number): { pads: LilyPad[]; fireflies: PondFirefly[] } {
  const speedScale = 1 + Math.min(0.65, (wave - 1) * 0.12);
  const pads: LilyPad[] = [];
  const fireflies: PondFirefly[] = [];
  const laneSpecs = [
    { row: 1, dir: 1, baseSpeed: 88, radiusX: 68, offset: 60 },
    { row: 2, dir: -1, baseSpeed: 108, radiusX: 64, offset: 145 },
    { row: 3, dir: 1, baseSpeed: 122, radiusX: 62, offset: 40 },
    { row: 4, dir: -1, baseSpeed: 136, radiusX: 60, offset: 180 },
    { row: 5, dir: 1, baseSpeed: 112, radiusX: 64, offset: 105 },
  ];

  let padId = wave * 100;
  let flyId = wave * 100;
  for (const spec of laneSpecs) {
    const y = FROG_LANE_Y[spec.row]!;
    const vx = spec.dir * spec.baseSpeed * speedScale;
    const spacing = 310;
    for (let j = 0; j < 3; j += 1) {
      padId += 1;
      const x = ((spec.offset + j * spacing) % 930) - 90;
      pads.push({
        id: padId,
        row: spec.row,
        x,
        y,
        radiusX: spec.radiusX,
        vx,
        notchAngle: (spec.row * 1.1 + j * 2.0) % (Math.PI * 2),
      });
    }
    // Add glowing firefly on alternating lanes
    if ((spec.row + wave) % 2 === 0 || spec.row === 3) {
      flyId += 1;
      const fx = 165 + ((spec.row * 149 + wave * 83) % 420);
      fireflies.push({
        id: flyId,
        row: spec.row,
        x: fx,
        baseY: y - 14,
        y: y - 14,
        phase: spec.row * 1.3 + wave,
        collected: false,
      });
    }
  }
  return { pads, fireflies };
}

function resetFrogToBottomBank(state: FrogCrossState): void {
  state.frogRow = 0;
  state.highestRowThisRun = 0;
  state.frogX = FROG_START_X;
  state.frogY = FROG_LANE_Y[0];
  state.hopActive = false;
  state.hopTimer = 0;
  state.attachedPadId = null;
}

export function createFrogCrossState(durationSec = 35): FrogCrossState {
  const initial = buildPondWave(1);
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    wave: 1,
    elapsedSec: 0,
    durationSec,
    frogRow: 0,
    highestRowThisRun: 0,
    frogX: FROG_START_X,
    frogY: FROG_LANE_Y[0],
    hopActive: false,
    hopTimer: 0,
    hopDuration: 0.14,
    hopStartX: FROG_START_X,
    hopStartY: FROG_LANE_Y[0],
    hopTargetX: FROG_START_X,
    hopTargetY: FROG_LANE_Y[0],
    hopTargetRow: 0,
    attachedPadId: null,
    respawnTimer: 0,
    respawnMode: "none",
    shakeTimer: 0,
    pads: initial.pads,
    fireflies: initial.fireflies,
    ripples: [],
    sparks: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startFrogCross(state: FrogCrossState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.wave = 1;
  state.elapsedSec = 0;
  state.respawnTimer = 0;
  state.respawnMode = "none";
  state.shakeTimer = 0;
  const fresh = buildPondWave(1);
  state.pads = fresh.pads;
  state.fireflies = fresh.fireflies;
  state.ripples = [];
  state.sparks = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  resetFrogToBottomBank(state);
}

export function hopFrogForward(state: FrogCrossState): boolean {
  if (state.phase !== "playing" || state.hopActive || state.respawnTimer > 0) {
    return false;
  }
  const nextRow = Math.min(6, state.frogRow + 1);
  if (nextRow === state.frogRow) return false;
  state.hopActive = true;
  state.hopDuration = 0.14;
  state.hopTimer = state.hopDuration;
  state.hopStartX = state.frogX;
  state.hopStartY = state.frogY;
  state.hopTargetX = clamp(state.frogX, FROG_MIN_X, FROG_MAX_X);
  state.hopTargetY = FROG_LANE_Y[nextRow]!;
  state.hopTargetRow = nextRow;
  state.attachedPadId = null;
  state.ripples.push({
    x: state.frogX,
    y: state.frogY + 12,
    radius: 16,
    color: "rgba(167, 243, 208, 0.72)",
    timer: 0.36,
    maxTimer: 0.36,
  });
  return true;
}

export function shiftFrogHorizontal(state: FrogCrossState, dir: -1 | 1): boolean {
  if (state.phase !== "playing" || state.hopActive || state.respawnTimer > 0) {
    return false;
  }
  const stepPx = 68;
  const nextX = clamp(state.frogX + dir * stepPx, FROG_MIN_X, FROG_MAX_X);
  if (state.frogRow >= 1 && state.frogRow <= 5) {
    const pad = state.pads.find((p) => p.id === state.attachedPadId);
    if (pad) {
      const clampedOnPad = clamp(nextX, pad.x - pad.radiusX + 12, pad.x + pad.radiusX - 12);
      state.frogX = clamp(clampedOnPad, FROG_MIN_X, FROG_MAX_X);
      return true;
    }
  }
  state.frogX = nextX;
  return true;
}

export interface FrogCrossStepResult {
  readonly scoreDelta: number;
  readonly landedPad: boolean;
  readonly caughtFirefly: boolean;
  readonly reachedGoal: boolean;
  readonly splashed: boolean;
  readonly ended: boolean;
}

export function stepFrogCross(state: FrogCrossState, dt: number): FrogCrossStepResult {
  if (state.phase !== "playing") {
    return {
      scoreDelta: 0,
      landedPad: false,
      caughtFirefly: false,
      reachedGoal: false,
      splashed: false,
      ended: false,
    };
  }

  let scoreDelta = 0;
  let landedPad = false;
  let caughtFirefly = false;
  let reachedGoal = false;
  let splashed = false;

  state.elapsedSec += dt;
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  // Drift lily pads horizontally with seamless wrap
  for (const pad of state.pads) {
    pad.x += pad.vx * dt;
    if (pad.vx > 0 && pad.x > 840) pad.x -= 930;
    else if (pad.vx < 0 && pad.x < -90) pad.x += 930;
  }

  // Float fireflies softly
  for (const fly of state.fireflies) {
    if (!fly.collected) {
      fly.y = fly.baseY + Math.sin(state.elapsedSec * 4.2 + fly.phase) * 9;
    }
  }

  // Handle splash / goal respawn cooldown
  if (state.respawnTimer > 0) {
    state.respawnTimer = Math.max(0, state.respawnTimer - dt);
    if (state.respawnTimer === 0) {
      if (state.respawnMode === "goal") {
        const nextWave = buildPondWave(state.wave);
        state.pads = nextWave.pads;
        state.fireflies = nextWave.fireflies;
      }
      state.respawnMode = "none";
      resetFrogToBottomBank(state);
    }
  } else if (state.hopActive) {
    state.hopTimer = Math.max(0, state.hopTimer - dt);
    const t = 1 - state.hopTimer / Math.max(0.001, state.hopDuration);
    state.frogX = state.hopStartX + (state.hopTargetX - state.hopStartX) * t;
    state.frogY = state.hopStartY + (state.hopTargetY - state.hopStartY) * t;

    if (state.hopTimer === 0) {
      state.hopActive = false;
      state.frogRow = state.hopTargetRow;
      state.frogX = state.hopTargetX;
      state.frogY = state.hopTargetY;

      if (state.frogRow === 6) {
        // Reached top golden lotus goal bank!
        reachedGoal = true;
        state.combo += 1;
        state.wave += 1;
        const comboBonus = Math.min(30, (state.combo - 1) * 6);
        const gain = addScore(state, 40 + comboBonus);
        scoreDelta += gain;
        state.respawnMode = "goal";
        state.respawnTimer = 0.36;
        state.bannerText = `登岸夺宝! 第 ${state.wave} 轮`;
        state.bannerTimer = 0.8;
        emitSparks(state, state.frogX, state.frogY, "#FDE047", 14);
        state.ripples.push({
          x: state.frogX,
          y: state.frogY,
          radius: 20,
          color: "#FDE047",
          timer: 0.45,
          maxTimer: 0.45,
        });
        state.popups.push({
          x: state.frogX,
          y: state.frogY - 26,
          text: state.combo >= 2 ? `+${gain} 金莲登岸 x${state.combo}` : `+${gain} 金莲登岸!`,
          color: "#FEF08A",
          timer: 0.85,
          maxTimer: 0.85,
        });
      } else if (state.frogRow >= 1 && state.frogRow <= 5) {
        // Check lily pad landing
        const pad = state.pads.find(
          (p) => p.row === state.frogRow && Math.abs(state.frogX - p.x) <= p.radiusX + 18,
        );
        if (pad) {
          landedPad = true;
          state.attachedPadId = pad.id;
          state.ripples.push({
            x: state.frogX,
            y: state.frogY + 10,
            radius: 18,
            color: "#6EE7B7",
            timer: 0.38,
            maxTimer: 0.38,
          });
          if (state.frogRow > state.highestRowThisRun) {
            state.highestRowThisRun = state.frogRow;
            const gain = addScore(state, 10);
            scoreDelta += gain;
            state.popups.push({
              x: state.frogX,
              y: state.frogY - 38,
              text: `+${gain} 荷叶稳落`,
              color: "#A7F3D0",
              timer: 0.65,
              maxTimer: 0.65,
            });
          }
        } else {
          // Splash into pond water -> reset combo & respawn cleanly
          splashed = true;
          state.combo = 0;
          state.shakeTimer = 0.28;
          state.respawnMode = "splash";
          state.respawnTimer = 0.3;
          state.bannerText = "落水重来 · 连击重置";
          state.bannerTimer = 0.65;
          emitSparks(state, state.frogX, state.frogY, "#67E8F9", 12);
          state.ripples.push({
            x: state.frogX,
            y: state.frogY,
            radius: 22,
            color: "#67E8F9",
            timer: 0.45,
            maxTimer: 0.45,
          });
        }
      }
    }
  } else if (state.frogRow >= 1 && state.frogRow <= 5) {
    // Ride attached drifting lily pad
    const pad = state.pads.find((p) => p.id === state.attachedPadId);
    if (pad) {
      state.frogX += pad.vx * dt;
      if (state.frogX < 18 || state.frogX > 732) {
        splashed = true;
        state.combo = 0;
        state.shakeTimer = 0.28;
        state.respawnMode = "splash";
        state.respawnTimer = 0.3;
        state.bannerText = "漂出河岸 · 连击重置";
        state.bannerTimer = 0.65;
        emitSparks(state, clamp(state.frogX, 24, 726), state.frogY, "#67E8F9", 10);
      }
    }
  }

  // Catch fireflies whenever frog passes near one (unless respawning from splash)
  if (state.respawnMode !== "splash") {
    for (const fly of state.fireflies) {
      if (!fly.collected && Math.hypot(fly.x - state.frogX, fly.y - state.frogY) <= 56) {
        fly.collected = true;
        caughtFirefly = true;
        const gain = addScore(state, 20);
        scoreDelta += gain;
        emitSparks(state, fly.x, fly.y, "#FDE047", 10);
        state.popups.push({
          x: fly.x,
          y: fly.y - 22,
          text: `+${gain} 萤火虫!`,
          color: "#FDE047",
          timer: 0.75,
          maxTimer: 0.75,
        });
      }
    }
  }

  // Update visual effects
  for (let i = state.ripples.length - 1; i >= 0; i -= 1) {
    const r = state.ripples[i]!;
    r.timer -= dt;
    r.radius += 110 * dt;
    if (r.timer <= 0) state.ripples.splice(i, 1);
  }
  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const sp = state.sparks[i]!;
    sp.timer -= dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 260 * dt;
    if (sp.timer <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i]!;
    pop.timer -= dt;
    pop.y -= 50 * dt;
    if (pop.timer <= 0) state.popups.splice(i, 1);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, landedPad, caughtFirefly, reachedGoal, splashed, ended: true };
  }

  return { scoreDelta, landedPad, caughtFirefly, reachedGoal, splashed, ended: false };
}
