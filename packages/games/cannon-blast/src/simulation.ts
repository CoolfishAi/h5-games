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
  readonly radius: number;
  readonly hue: number;
  bouncesLeft: number;
  hitStreak: number;
  trail: { x: number; y: number }[];
}

export interface CannonSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface CannonPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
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
  blocks: CannonBlock[];
  balls: CannonBall[];
  sparks: CannonSpark[];
  popups: CannonPopup[];
  bannerText: string;
  bannerTimer: number;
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

const CRATE_COLORS = ["#38BDF8", "#A855F7", "#EC4899", "#22D3EE", "#818CF8"] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: CannonBlastState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function emitSparks(
  state: CannonBlastState,
  x: number,
  y: number,
  color: string,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + 0.2;
    const spd = 100 + (i % 4) * 65;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      size: 3.5 + (i % 3) * 1.5,
      color,
      timer: 0.44,
      maxTimer: 0.44,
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
      // Create varied carnival silhouettes per wave while always leaving golden chests prominent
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
  return {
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
    blocks: buildCannonWave(1),
    balls: [],
    sparks: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startCannonBlast(state: CannonBlastState): void {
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
  state.blocks = buildCannonWave(1);
  state.balls = [];
  state.sparks = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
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
    radius: BALL_RADIUS,
    hue: (state.ballSeq * 65) % 360,
    bouncesLeft: 7,
    hitStreak: 0,
    trail: [{ x: sx, y: sy }],
  });
  state.fireCooldown = 0.24;
  state.recoil = 1;
  emitSparks(state, sx, sy, "#FACC15", 6);
  return true;
}

export interface CannonBlastStepResult {
  readonly scoreDelta: number;
  readonly destroyedCrate: boolean;
  readonly destroyedChest: boolean;
  readonly waveCleared: boolean;
  readonly bouncedWall: boolean;
  readonly ended: boolean;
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
    };
  }

  let scoreDelta = 0;
  let destroyedCrate = false;
  let destroyedChest = false;
  let waveCleared = false;
  let bouncedWall = false;

  state.elapsedSec += dt;
  state.fireCooldown = Math.max(0, state.fireCooldown - dt);
  state.recoil = Math.max(0, state.recoil - dt * 5.2);
  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  if (state.aimTurnDir !== 0) {
    state.aimAngle = clamp(state.aimAngle + state.aimTurnDir * 1.9 * dt, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
  }

  // Sub-step fast energy balls to avoid tunneling
  const substeps = 2;
  const subDt = dt / substeps;

  for (let i = state.balls.length - 1; i >= 0; i -= 1) {
    const ball = state.balls[i]!;
    let expired = false;

    for (let s = 0; s < substeps; s += 1) {
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;

      // Arena walls reflection
      if (ball.x - ball.radius < ARENA_LEFT) {
        ball.x = ARENA_LEFT + ball.radius;
        ball.vx = Math.abs(ball.vx);
        ball.bouncesLeft -= 1;
        bouncedWall = true;
      } else if (ball.x + ball.radius > ARENA_RIGHT) {
        ball.x = ARENA_RIGHT - ball.radius;
        ball.vx = -Math.abs(ball.vx);
        ball.bouncesLeft -= 1;
        bouncedWall = true;
      }
      if (ball.y - ball.radius < ARENA_TOP) {
        ball.y = ARENA_TOP + ball.radius;
        ball.vy = Math.abs(ball.vy);
        ball.bouncesLeft -= 1;
        bouncedWall = true;
      }

      // Check collision with suspended blocks
      for (const blk of state.blocks) {
        if (blk.destroyed) continue;
        const nearestX = clamp(ball.x, blk.x, blk.x + blk.w);
        const nearestY = clamp(ball.y, blk.y, blk.y + blk.h);
        const dx = ball.x - nearestX;
        const dy = ball.y - nearestY;
        if (dx * dx + dy * dy <= ball.radius * ball.radius) {
          blk.destroyed = true;
          ball.hitStreak += 1;
          ball.bouncesLeft -= 1;

          // Reflect along dominant penetration axis
          const cx = blk.x + blk.w / 2;
          const cy = blk.y + blk.h / 2;
          const ox = (ball.x - cx) / (blk.w / 2);
          const oy = (ball.y - cy) / (blk.h / 2);
          if (Math.abs(ox) > Math.abs(oy)) {
            ball.vx = ox >= 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
          } else {
            ball.vy = oy >= 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
          }

          state.combo += 1;
          const base = blk.kind === "chest" ? 35 : 15;
          const comboBonus = Math.min(24, (state.combo - 1) * 3);
          const gain = addScore(state, base + comboBonus);
          scoreDelta += gain;

          if (blk.kind === "chest") {
            destroyedChest = true;
            state.shakeTimer = 0.22;
            emitSparks(state, cx, cy, "#FACC15", 14);
            state.popups.push({
              x: cx,
              y: cy - 12,
              text: ball.hitStreak >= 2 ? `+${gain} 宝箱连爆 x${ball.hitStreak}!` : `+${gain} 黄金宝箱!`,
              color: "#FEF08A",
              timer: 0.8,
              maxTimer: 0.8,
            });
          } else {
            destroyedCrate = true;
            emitSparks(state, cx, cy, blk.color, 10);
            state.popups.push({
              x: cx,
              y: cy - 10,
              text: ball.hitStreak >= 2 ? `+${gain} 弹射 x${ball.hitStreak}` : `+${gain}`,
              color: "#E0E7FF",
              timer: 0.68,
              maxTimer: 0.68,
            });
          }
          break;
        }
      }

      if (ball.bouncesLeft <= 0 || ball.y > ARENA_BOTTOM) {
        expired = true;
        break;
      }
    }

    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 14) ball.trail.shift();

    if (expired) {
      if (ball.hitStreak === 0) {
        state.combo = 0;
      }
      state.balls.splice(i, 1);
    }
  }

  // Auto-respawn fresh target wave when all targets are cleared
  const remainingBlocks = state.blocks.some((b) => !b.destroyed);
  if (!remainingBlocks) {
    waveCleared = true;
    state.wave += 1;
    state.blocks = buildCannonWave(state.wave);
    state.bannerText = `全清连爆! 第 ${state.wave} 波宝箱降临`;
    state.bannerTimer = 0.85;
    emitSparks(state, 375, 290, "#FACC15", 16);
  }

  // Update effects
  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const sp = state.sparks[i]!;
    sp.timer -= dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vy += 320 * dt;
    if (sp.timer <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i]!;
    pop.timer -= dt;
    pop.y -= 52 * dt;
    if (pop.timer <= 0) state.popups.splice(i, 1);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, destroyedCrate, destroyedChest, waveCleared, bouncedWall, ended: true };
  }

  return { scoreDelta, destroyedCrate, destroyedChest, waveCleared, bouncedWall, ended: false };
}
