export interface BilliardsPocket {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface BilliardsBall {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly r: number;
  readonly isCue: boolean;
  readonly golden: boolean;
  readonly numberLabel: string;
  readonly color: string;
  pocketed: boolean;
}

export interface BilliardsPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface BilliardsRing {
  x: number;
  y: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface BilliardsShotState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  elapsedSec: number;
  durationSec: number;
  balls: BilliardsBall[];
  aiming: boolean;
  aimAngle: number;
  aimPower: number;
  shotInProgress: boolean;
  shotPocketedCount: number;
  racksCleared: number;
  cueFlashTimer: number;
  bannerText: string;
  bannerTimer: number;
  popups: BilliardsPopup[];
  rings: BilliardsRing[];
}

export const TABLE_LEFT = 100;
export const TABLE_RIGHT = 650;
export const TABLE_TOP = 115;
export const TABLE_BOTTOM = 785;
export const BALL_RADIUS = 18;
export const POCKET_RADIUS = 30;
export const MAX_SCORE = 2000;

export const BILLIARDS_POCKETS: readonly BilliardsPocket[] = [
  { x: TABLE_LEFT + 8, y: TABLE_TOP + 8, r: POCKET_RADIUS },
  { x: TABLE_RIGHT - 8, y: TABLE_TOP + 8, r: POCKET_RADIUS },
  { x: TABLE_LEFT + 2, y: (TABLE_TOP + TABLE_BOTTOM) / 2, r: POCKET_RADIUS },
  { x: TABLE_RIGHT - 2, y: (TABLE_TOP + TABLE_BOTTOM) / 2, r: POCKET_RADIUS },
  { x: TABLE_LEFT + 8, y: TABLE_BOTTOM - 8, r: POCKET_RADIUS },
  { x: TABLE_RIGHT - 8, y: TABLE_BOTTOM - 8, r: POCKET_RADIUS },
];

const TARGET_BALL_SPECS: readonly {
  readonly dx: number;
  readonly dy: number;
  readonly golden: boolean;
  readonly label: string;
  readonly color: string;
}[] = [
  { dx: 0, dy: 74, golden: false, label: "1", color: "#38BDF8" },
  { dx: -22, dy: 37, golden: false, label: "2", color: "#F43F5E" },
  { dx: 22, dy: 37, golden: true, label: "8", color: "#FACC15" },
  { dx: -44, dy: 0, golden: false, label: "3", color: "#A855F7" },
  { dx: 0, dy: 0, golden: false, label: "4", color: "#FB923C" },
  { dx: 44, dy: 0, golden: false, label: "5", color: "#2DD4BF" },
];

function createCueBall(): BilliardsBall {
  return {
    id: 0,
    x: 375,
    y: 648,
    vx: 0,
    vy: 0,
    r: BALL_RADIUS,
    isCue: true,
    golden: false,
    numberLabel: "",
    color: "#F8FAFC",
    pocketed: false,
  };
}

function createTargetRack(offsetY = 265): BilliardsBall[] {
  return TARGET_BALL_SPECS.map((spec, idx) => ({
    id: idx + 1,
    x: 375 + spec.dx,
    y: offsetY + spec.dy,
    vx: 0,
    vy: 0,
    r: BALL_RADIUS,
    isCue: false,
    golden: spec.golden,
    numberLabel: spec.label,
    color: spec.color,
    pocketed: false,
  }));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: BilliardsShotState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function getCueBall(state: BilliardsShotState): BilliardsBall {
  return state.balls[0]!;
}

export function isBilliardsTableSettled(state: BilliardsShotState): boolean {
  for (const ball of state.balls) {
    if (!ball.pocketed && Math.hypot(ball.vx, ball.vy) > 1) {
      return false;
    }
  }
  return true;
}

export function createBilliardsShotState(durationSec = 30): BilliardsShotState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    elapsedSec: 0,
    durationSec,
    balls: [createCueBall(), ...createTargetRack()],
    aiming: false,
    aimAngle: -Math.PI / 2,
    aimPower: 0.72,
    shotInProgress: false,
    shotPocketedCount: 0,
    racksCleared: 0,
    cueFlashTimer: 0,
    bannerText: "",
    bannerTimer: 0,
    popups: [],
    rings: [],
  };
}

export function startBilliardsShot(state: BilliardsShotState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.elapsedSec = 0;
  state.balls = [createCueBall(), ...createTargetRack()];
  state.aiming = false;
  state.aimAngle = -Math.PI / 2;
  state.aimPower = 0.72;
  state.shotInProgress = false;
  state.shotPocketedCount = 0;
  state.racksCleared = 0;
  state.cueFlashTimer = 0;
  state.bannerText = "";
  state.bannerTimer = 0;
  state.popups = [];
  state.rings = [];
}

export function aimBilliardsCue(state: BilliardsShotState, targetX: number, targetY: number): void {
  if (state.phase !== "playing" || state.shotInProgress) return;
  const cue = getCueBall(state);
  const dx = targetX - cue.x;
  const dy = targetY - cue.y;
  const dist = Math.hypot(dx, dy);
  state.aiming = true;
  if (dist > 4) {
    state.aimAngle = Math.atan2(dy, dx);
  }
  state.aimPower = clamp(dist / 260, 0.45, 1);
}

export function shootBilliardsCue(
  state: BilliardsShotState,
  angleOverride?: number,
  powerOverride?: number,
): boolean {
  if (state.phase !== "playing" || state.shotInProgress) return false;
  const cue = getCueBall(state);
  if (cue.pocketed) return false;
  const angle = angleOverride !== undefined ? angleOverride : state.aimAngle;
  const power = clamp(powerOverride !== undefined ? powerOverride : state.aimPower, 0.35, 1);
  const speed = 520 + power * 640;
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;
  state.aiming = false;
  state.aimAngle = angle;
  state.aimPower = power;
  state.shotInProgress = true;
  state.shotPocketedCount = 0;
  return true;
}

export function shootBilliardsTowardNearest(state: BilliardsShotState): boolean {
  if (state.phase !== "playing" || state.shotInProgress) return false;
  const cue = getCueBall(state);
  let nearest: BilliardsBall | undefined;
  let bestDist = Infinity;
  for (let i = 1; i < state.balls.length; i += 1) {
    const b = state.balls[i]!;
    if (b.pocketed) continue;
    const d = Math.hypot(b.x - cue.x, b.y - cue.y);
    if (d < bestDist) {
      bestDist = d;
      nearest = b;
    }
  }
  const angle = nearest ? Math.atan2(nearest.y - cue.y, nearest.x - cue.x) : -Math.PI / 2;
  return shootBilliardsCue(state, angle, 0.85);
}

function respawnCueBallSafely(state: BilliardsShotState): void {
  const cue = getCueBall(state);
  cue.pocketed = false;
  cue.vx = 0;
  cue.vy = 0;
  const candidates: readonly [number, number][] = [
    [375, 648],
    [300, 648],
    [450, 648],
    [375, 575],
  ];
  for (const [cx, cy] of candidates) {
    const clear = state.balls.every(
      (b) => b.isCue || b.pocketed || Math.hypot(b.x - cx, b.y - cy) > BALL_RADIUS * 2.4,
    );
    if (clear) {
      cue.x = cx;
      cue.y = cy;
      return;
    }
  }
  cue.x = 375;
  cue.y = 648;
}

function respawnTargetRack(state: BilliardsShotState): void {
  const cue = getCueBall(state);
  const offsetY = cue.y < 390 ? 520 : 265;
  const nextRack = createTargetRack(offsetY);
  for (const b of nextRack) {
    if (Math.hypot(b.x - cue.x, b.y - cue.y) < BALL_RADIUS * 2.4) {
      cue.y = offsetY < 400 ? 648 : 220;
      cue.x = 375;
      cue.vx = 0;
      cue.vy = 0;
    }
  }
  state.balls = [cue, ...nextRack];
}

function nearPocket(x: number, y: number): boolean {
  for (const p of BILLIARDS_POCKETS) {
    if (Math.hypot(x - p.x, y - p.y) <= p.r + 12) return true;
  }
  return false;
}

export interface BilliardsStepResult {
  readonly scoreDelta: number;
  readonly pocketedCount: number;
  readonly scratched: boolean;
  readonly collided: boolean;
  readonly ended: boolean;
}

export function stepBilliardsShot(state: BilliardsShotState, dt: number): BilliardsStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, pocketedCount: 0, scratched: false, collided: false, ended: false };
  }

  let scoreDelta = 0;
  let pocketedCount = 0;
  let scratched = false;
  let collided = false;

  state.elapsedSec += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.cueFlashTimer = Math.max(0, state.cueFlashTimer - dt);

  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const p = state.popups[i]!;
    p.timer -= dt;
    p.y -= 42 * dt;
    if (p.timer <= 0) state.popups.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i -= 1) {
    const r = state.rings[i]!;
    r.timer -= dt;
    if (r.timer <= 0) state.rings.splice(i, 1);
  }

  const substeps = 3;
  const subDt = dt / substeps;
  const damping = Math.exp(-1.72 * subDt);

  for (let step = 0; step < substeps; step += 1) {
    for (const ball of state.balls) {
      if (ball.pocketed) continue;
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;
      ball.vx *= damping;
      ball.vy *= damping;

      // Pocket capture check
      let inPocket: BilliardsPocket | undefined;
      for (const pocket of BILLIARDS_POCKETS) {
        if (Math.hypot(ball.x - pocket.x, ball.y - pocket.y) <= pocket.r + 4) {
          inPocket = pocket;
          break;
        }
      }

      if (inPocket) {
        ball.pocketed = true;
        ball.vx = 0;
        ball.vy = 0;
        if (ball.isCue) {
          scratched = true;
          state.combo = 0;
          state.cueFlashTimer = 0.45;
          state.bannerText = "母球落袋 · 复位";
          state.bannerTimer = 0.65;
          state.rings.push({ x: inPocket.x, y: inPocket.y, color: "#F43F5E", timer: 0.38, maxTimer: 0.38 });
        } else {
          pocketedCount += 1;
          state.shotPocketedCount += 1;
          state.combo += 1;
          const base = ball.golden ? 40 : 20;
          const comboBonus = Math.min(25, (state.combo - 1) * 5);
          const gain = addScore(state, base + comboBonus);
          scoreDelta += gain;
          state.rings.push({
            x: inPocket.x,
            y: inPocket.y,
            color: ball.golden ? "#FACC15" : "#22D3EE",
            timer: 0.42,
            maxTimer: 0.42,
          });
          state.popups.push({
            x: clamp(inPocket.x, 150, 600),
            y: clamp(inPocket.y, 155, 745),
            text: ball.golden ? `+${gain} 黄金8号!` : state.combo >= 2 ? `+${gain} ${state.combo}连袋!` : `+${gain}`,
            color: ball.golden ? "#FDE047" : "#67E8F9",
            timer: 0.78,
            maxTimer: 0.78,
          });
        }
        continue;
      }

      // Cushion bounces (skip clamping right inside pocket openings)
      if (!nearPocket(ball.x, ball.y)) {
        if (ball.x - ball.r < TABLE_LEFT) {
          ball.x = TABLE_LEFT + ball.r;
          ball.vx = Math.abs(ball.vx) * 0.86;
          collided = true;
        } else if (ball.x + ball.r > TABLE_RIGHT) {
          ball.x = TABLE_RIGHT - ball.r;
          ball.vx = -Math.abs(ball.vx) * 0.86;
          collided = true;
        }
        if (ball.y - ball.r < TABLE_TOP) {
          ball.y = TABLE_TOP + ball.r;
          ball.vy = Math.abs(ball.vy) * 0.86;
          collided = true;
        } else if (ball.y + ball.r > TABLE_BOTTOM) {
          ball.y = TABLE_BOTTOM - ball.r;
          ball.vy = -Math.abs(ball.vy) * 0.86;
          collided = true;
        }
      } else {
        ball.x = clamp(ball.x, TABLE_LEFT + 2, TABLE_RIGHT - 2);
        ball.y = clamp(ball.y, TABLE_TOP + 2, TABLE_BOTTOM - 2);
      }
    }

    // Ball-to-ball elastic collisions
    for (let i = 0; i < state.balls.length; i += 1) {
      const a = state.balls[i]!;
      if (a.pocketed) continue;
      for (let j = i + 1; j < state.balls.length; j += 1) {
        const b = state.balls[j]!;
        if (b.pocketed) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const restitution = 0.94;
            const impulse = (-(1 + restitution) * velAlongNormal) * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            collided = true;
          }
        }
      }
    }
  }

  // Snap low speeds to 0 for crisp arcade turn rhythm
  let anyMoving = false;
  for (const ball of state.balls) {
    if (ball.pocketed) continue;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 20) {
      ball.vx = 0;
      ball.vy = 0;
    } else {
      anyMoving = true;
    }
  }

  const cue = getCueBall(state);
  if (cue.pocketed && !anyMoving) {
    respawnCueBallSafely(state);
  }

  if (state.shotInProgress && !anyMoving) {
    state.shotInProgress = false;
    if (state.shotPocketedCount === 0) {
      state.combo = 0;
    }
    const remainingTargets = state.balls.slice(1).filter((b) => !b.pocketed).length;
    if (remainingTargets === 0) {
      state.racksCleared += 1;
      const bonus = addScore(state, 30);
      scoreDelta += bonus;
      state.bannerText = `一杆清台! +${bonus}`;
      state.bannerTimer = 0.95;
      respawnTargetRack(state);
    }
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta, pocketedCount, scratched, collided, ended: true };
  }

  return { scoreDelta, pocketedCount, scratched, collided, ended: false };
}
