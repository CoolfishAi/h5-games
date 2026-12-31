import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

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
  angle?: number;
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

export interface BilliardsBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface BilliardsStepResult {
  readonly scoreDelta: number;
  readonly pocketedCount: number;
  readonly scratched: boolean;
  readonly collided: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly BilliardsBurstPoint[];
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

const VELOCITY_SCALE = 1 / 60;

interface SyncedKinematic {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface BilliardsPhysicsBinding {
  readonly world: PhysicsWorld2D;
  readonly bodyIdByBallId: Map<number, number>;
  readonly lastSynced: Map<number, SyncedKinematic>;
  collidedThisStep: boolean;
}

const physicsBindings = new WeakMap<BilliardsShotState, BilliardsPhysicsBinding>();

function createCueBall(): BilliardsBall {
  return {
    id: 0,
    x: 375,
    y: 648,
    vx: 0,
    vy: 0,
    angle: 0,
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
    angle: 0,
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

function createTablePhysicsBinding(): BilliardsPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
  });

  const wallThickness = 36;
  const cornerGap = 40;
  const sidePocketGap = 36;
  const midY = (TABLE_TOP + TABLE_BOTTOM) / 2;
  const horizLen = TABLE_RIGHT - TABLE_LEFT - cornerGap * 2;
  const halfSideLen = midY - sidePocketGap - (TABLE_TOP + cornerGap);

  const railOpts = {
    isStatic: true,
    restitution: 0.88,
    friction: 0.03,
  };

  // Top & bottom cushion rails (leaving corner pocket mouths open)
  world.addRect({
    ...railOpts,
    label: "cushion-top",
    x: (TABLE_LEFT + TABLE_RIGHT) / 2,
    y: TABLE_TOP - wallThickness / 2,
    width: horizLen,
    height: wallThickness,
  });
  world.addRect({
    ...railOpts,
    label: "cushion-bottom",
    x: (TABLE_LEFT + TABLE_RIGHT) / 2,
    y: TABLE_BOTTOM + wallThickness / 2,
    width: horizLen,
    height: wallThickness,
  });

  // Left & right cushion rails split around side pockets
  const upperRailCenterY = TABLE_TOP + cornerGap + halfSideLen / 2;
  const lowerRailCenterY = midY + sidePocketGap + halfSideLen / 2;
  for (const [sideLabel, railX] of [
    ["left", TABLE_LEFT - wallThickness / 2],
    ["right", TABLE_RIGHT + wallThickness / 2],
  ] as const) {
    world.addRect({
      ...railOpts,
      label: `cushion-${sideLabel}-upper`,
      x: railX,
      y: upperRailCenterY,
      width: wallThickness,
      height: halfSideLen,
    });
    world.addRect({
      ...railOpts,
      label: `cushion-${sideLabel}-lower`,
      x: railX,
      y: lowerRailCenterY,
      width: wallThickness,
      height: halfSideLen,
    });
  }

  // Outer pocket backstop enclosure so high-speed pocket shots never tunnel off-table
  const outerPad = 34;
  const outerW = TABLE_RIGHT - TABLE_LEFT + outerPad * 2;
  const outerH = TABLE_BOTTOM - TABLE_TOP + outerPad * 2;
  world.addRect({
    isStatic: true,
    restitution: 0.3,
    friction: 0.1,
    label: "backstop-top",
    x: (TABLE_LEFT + TABLE_RIGHT) / 2,
    y: TABLE_TOP - outerPad - wallThickness / 2,
    width: outerW + wallThickness * 2,
    height: wallThickness,
  });
  world.addRect({
    isStatic: true,
    restitution: 0.3,
    friction: 0.1,
    label: "backstop-bottom",
    x: (TABLE_LEFT + TABLE_RIGHT) / 2,
    y: TABLE_BOTTOM + outerPad + wallThickness / 2,
    width: outerW + wallThickness * 2,
    height: wallThickness,
  });
  world.addRect({
    isStatic: true,
    restitution: 0.3,
    friction: 0.1,
    label: "backstop-left",
    x: TABLE_LEFT - outerPad - wallThickness / 2,
    y: midY,
    width: wallThickness,
    height: outerH + wallThickness * 2,
  });
  world.addRect({
    isStatic: true,
    restitution: 0.3,
    friction: 0.1,
    label: "backstop-right",
    x: TABLE_RIGHT + outerPad + wallThickness / 2,
    y: midY,
    width: wallThickness,
    height: outerH + wallThickness * 2,
  });

  const binding: BilliardsPhysicsBinding = {
    world,
    bodyIdByBallId: new Map<number, number>(),
    lastSynced: new Map<number, SyncedKinematic>(),
    collidedThisStep: false,
  };

  world.onCollisionStart(() => {
    binding.collidedThisStep = true;
  });

  return binding;
}

function ensureBinding(state: BilliardsShotState): BilliardsPhysicsBinding {
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createTablePhysicsBinding();
    physicsBindings.set(state, binding);
  }
  return binding;
}

function resetBinding(state: BilliardsShotState): BilliardsPhysicsBinding {
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    physicsBindings.delete(state);
  }
  const next = createTablePhysicsBinding();
  physicsBindings.set(state, next);
  return next;
}

function registerBallBody(
  binding: BilliardsPhysicsBinding,
  ball: BilliardsBall,
): number {
  const bodyId = binding.world.addCircle({
    x: ball.x,
    y: ball.y,
    radius: ball.r,
    label: ball.isCue ? "ball-cue" : `ball-${ball.id}`,
    restitution: 0.94,
    friction: 0.02,
    frictionAir: 0.026,
    density: ball.isCue ? 0.0022 : 0.002,
  });
  binding.world.setVelocity(
    bodyId,
    ball.vx * VELOCITY_SCALE,
    ball.vy * VELOCITY_SCALE,
  );
  binding.bodyIdByBallId.set(ball.id, bodyId);
  binding.lastSynced.set(ball.id, {
    x: ball.x,
    y: ball.y,
    vx: ball.vx,
    vy: ball.vy,
  });
  return bodyId;
}

function removeBallBody(
  binding: BilliardsPhysicsBinding,
  ballId: number,
): void {
  const bodyId = binding.bodyIdByBallId.get(ballId);
  if (bodyId !== undefined) {
    binding.world.removeBody(bodyId);
    binding.bodyIdByBallId.delete(ballId);
  }
  binding.lastSynced.delete(ballId);
}

function syncBallsToWorld(
  state: BilliardsShotState,
  binding: BilliardsPhysicsBinding,
): void {
  const activeIds = new Set<number>();
  for (const ball of state.balls) {
    if (ball.pocketed) {
      removeBallBody(binding, ball.id);
      continue;
    }
    activeIds.add(ball.id);
    const bodyId = binding.bodyIdByBallId.get(ball.id);
    if (bodyId === undefined) {
      registerBallBody(binding, ball);
      continue;
    }
    const prev = binding.lastSynced.get(ball.id);
    if (
      !prev ||
      Math.abs(ball.x - prev.x) > 0.01 ||
      Math.abs(ball.y - prev.y) > 0.01
    ) {
      binding.world.setPosition(bodyId, ball.x, ball.y);
    }
    if (
      !prev ||
      Math.abs(ball.vx - prev.vx) > 0.01 ||
      Math.abs(ball.vy - prev.vy) > 0.01
    ) {
      binding.world.setVelocity(
        bodyId,
        ball.vx * VELOCITY_SCALE,
        ball.vy * VELOCITY_SCALE,
      );
    }
  }
  for (const trackedId of [...binding.bodyIdByBallId.keys()]) {
    if (!activeIds.has(trackedId)) {
      removeBallBody(binding, trackedId);
    }
  }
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
  const state: BilliardsShotState = {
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
  const binding = ensureBinding(state);
  syncBallsToWorld(state, binding);
  return state;
}

export function destroyBilliardsShot(state: BilliardsShotState): void {
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    physicsBindings.delete(state);
  }
}

export function startBilliardsShot(state: BilliardsShotState): void {
  const binding = resetBinding(state);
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
  syncBallsToWorld(state, binding);
}

export function aimBilliardsCue(
  state: BilliardsShotState,
  targetX: number,
  targetY: number,
): void {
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
  const power = clamp(
    powerOverride !== undefined ? powerOverride : state.aimPower,
    0.35,
    1,
  );
  const speed = 560 + power * 680;
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;
  state.aiming = false;
  state.aimAngle = angle;
  state.aimPower = power;
  state.shotInProgress = true;
  state.shotPocketedCount = 0;

  const binding = ensureBinding(state);
  syncBallsToWorld(state, binding);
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
  const angle = nearest
    ? Math.atan2(nearest.y - cue.y, nearest.x - cue.x)
    : -Math.PI / 2;
  return shootBilliardsCue(state, angle, 0.85);
}

function respawnCueBallSafely(
  state: BilliardsShotState,
  binding: BilliardsPhysicsBinding,
): void {
  const cue = getCueBall(state);
  cue.pocketed = false;
  cue.vx = 0;
  cue.vy = 0;
  cue.angle = 0;
  const candidates: readonly [number, number][] = [
    [375, 648],
    [300, 648],
    [450, 648],
    [375, 575],
  ];
  let chosenX = 375;
  let chosenY = 648;
  for (const [cx, cy] of candidates) {
    const clear = state.balls.every(
      (b) =>
        b.isCue ||
        b.pocketed ||
        Math.hypot(b.x - cx, b.y - cy) > BALL_RADIUS * 2.4,
    );
    if (clear) {
      chosenX = cx;
      chosenY = cy;
      break;
    }
  }
  cue.x = chosenX;
  cue.y = chosenY;
  removeBallBody(binding, cue.id);
  registerBallBody(binding, cue);
}

function respawnTargetRack(
  state: BilliardsShotState,
  binding: BilliardsPhysicsBinding,
): void {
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
  for (const b of state.balls) {
    removeBallBody(binding, b.id);
  }
  state.balls = [cue, ...nextRack];
  syncBallsToWorld(state, binding);
}

export function stepBilliardsShot(
  state: BilliardsShotState,
  dt: number,
): BilliardsStepResult {
  if (state.phase !== "playing") {
    return {
      scoreDelta: 0,
      pocketedCount: 0,
      scratched: false,
      collided: false,
      ended: false,
      burstPoints: [],
    };
  }

  let scoreDelta = 0;
  let pocketedCount = 0;
  let scratched = false;
  let collided = false;
  const burstPoints: BilliardsBurstPoint[] = [];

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

  const binding = ensureBinding(state);
  syncBallsToWorld(state, binding);

  const substeps = dt > 1 / 45 ? 3 : 2;
  const subDt = dt / substeps;

  for (let step = 0; step < substeps; step += 1) {
    binding.collidedThisStep = false;
    binding.world.step(subDt);
    if (binding.collidedThisStep) {
      collided = true;
    }

    for (const ball of state.balls) {
      if (ball.pocketed) continue;
      const bodyId = binding.bodyIdByBallId.get(ball.id);
      if (bodyId === undefined) continue;
      const snap = binding.world.getBody(bodyId);
      if (!snap) continue;

      ball.x = snap.x;
      ball.y = snap.y;
      ball.vx = snap.vx / VELOCITY_SCALE;
      ball.vy = snap.vy / VELOCITY_SCALE;
      ball.angle = snap.angle;

      let inPocket: BilliardsPocket | undefined;
      for (const pocket of BILLIARDS_POCKETS) {
        if (Math.hypot(ball.x - pocket.x, ball.y - pocket.y) <= pocket.r + 5) {
          inPocket = pocket;
          break;
        }
      }

      if (inPocket) {
        ball.pocketed = true;
        ball.vx = 0;
        ball.vy = 0;
        removeBallBody(binding, ball.id);

        if (ball.isCue) {
          scratched = true;
          state.combo = 0;
          state.cueFlashTimer = 0.45;
          state.bannerText = "母球落袋 · 复位";
          state.bannerTimer = 0.65;
          state.rings.push({
            x: inPocket.x,
            y: inPocket.y,
            color: "#F43F5E",
            timer: 0.38,
            maxTimer: 0.38,
          });
          burstPoints.push({
            x: inPocket.x,
            y: inPocket.y,
            color: "#F43F5E",
            major: false,
          });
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
          burstPoints.push({
            x: inPocket.x,
            y: inPocket.y,
            color: ball.golden ? "#FACC15" : ball.color,
            major: ball.golden,
          });
          state.popups.push({
            x: clamp(inPocket.x, 150, 600),
            y: clamp(inPocket.y, 155, 745),
            text: ball.golden
              ? `+${gain} 黄金8号!`
              : state.combo >= 2
                ? `+${gain} ${state.combo}连袋!`
                : `+${gain}`,
            color: ball.golden ? "#FDE047" : "#67E8F9",
            timer: 0.78,
            maxTimer: 0.78,
          });
        }
        continue;
      }

      binding.lastSynced.set(ball.id, {
        x: ball.x,
        y: ball.y,
        vx: ball.vx,
        vy: ball.vy,
      });
    }
  }

  let anyMoving = false;
  for (const ball of state.balls) {
    if (ball.pocketed) continue;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 22) {
      ball.vx = 0;
      ball.vy = 0;
      const bodyId = binding.bodyIdByBallId.get(ball.id);
      if (bodyId !== undefined) {
        binding.world.setVelocity(bodyId, 0, 0);
      }
      binding.lastSynced.set(ball.id, {
        x: ball.x,
        y: ball.y,
        vx: 0,
        vy: 0,
      });
    } else {
      anyMoving = true;
    }
  }

  const cue = getCueBall(state);
  if (cue.pocketed && !anyMoving) {
    respawnCueBallSafely(state, binding);
  }

  if (state.shotInProgress && !anyMoving) {
    state.shotInProgress = false;
    if (state.shotPocketedCount === 0) {
      state.combo = 0;
    }
    const remainingTargets = state.balls
      .slice(1)
      .filter((b) => !b.pocketed).length;
    if (remainingTargets === 0) {
      state.racksCleared += 1;
      const bonus = addScore(state, 30);
      scoreDelta += bonus;
      state.bannerText = `一杆清台! +${bonus}`;
      state.bannerTimer = 0.95;
      burstPoints.push({ x: 375, y: 450, color: "#FACC15", major: true });
      respawnTargetRack(state, binding);
    }
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return {
      scoreDelta,
      pocketedCount,
      scratched,
      collided,
      ended: true,
      burstPoints,
    };
  }

  return {
    scoreDelta,
    pocketedCount,
    scratched,
    collided,
    ended: false,
    burstPoints,
  };
}
