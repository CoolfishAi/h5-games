export interface PizzaCutLine {
  readonly angleOffset: number;
  sliced: boolean;
}

export interface PizzaSlashEffect {
  angle: number;
  life: number;
  maxLife: number;
}

export interface PizzaSparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface PizzaSliceState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  pizzasServed: number;
  elapsedSec: number;
  durationSec: number;
  centerX: number;
  centerY: number;
  pizzaRadius: number;
  pizzaAngle: number;
  pizzaRotSpeed: number;
  chiliAngle: number;
  chiliCount: number;
  cuts: PizzaCutLine[];
  serveTimer: number;
  hazardTimer: number;
  slashes: PizzaSlashEffect[];
  particles: PizzaSparkParticle[];
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
}

export interface PizzaActionResult {
  readonly scoreDelta: number;
  readonly outcome: "sliced" | "served" | "hazard" | "miss";
}

export interface PizzaStepResult {
  readonly scoreDelta: number;
  readonly ended: boolean;
}

const MAX_SCORE = 2000;
const BLADE_ANGLE = Math.PI / 2;
const SLICE_POINTS = 15;
const PIZZA_SERVE_BONUS = 30;

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function normalizeDiameterAngle(angle: number): number {
  const mod = angle % Math.PI;
  return mod < 0 ? mod + Math.PI : mod;
}

export function diameterAngleDistance(a: number, b: number): number {
  const na = normalizeDiameterAngle(a);
  const nb = normalizeDiameterAngle(b);
  const diff = Math.abs(na - nb);
  return Math.min(diff, Math.PI - diff);
}

function buildPizzaCuts(pizzasServed: number): PizzaCutLine[] {
  const count = pizzasServed === 0 ? 2 : pizzasServed === 1 ? 3 : 4;
  const cuts: PizzaCutLine[] = [];
  for (let i = 0; i < count; i += 1) {
    cuts.push({ angleOffset: (Math.PI * i) / count, sliced: false });
  }
  return cuts;
}

function spawnNextPizza(state: PizzaSliceState): void {
  state.cuts = buildPizzaCuts(state.pizzasServed);
  state.pizzaAngle = 0.32;
  state.pizzaRotSpeed = Math.min(1.58, 0.88 + state.pizzasServed * 0.12);
  state.chiliCount = state.pizzasServed >= 2 ? 2 : 1;
  state.chiliAngle = 0.15;
  state.serveTimer = 0;
}

export function getChiliSparkPositions(
  state: PizzaSliceState,
): readonly { x: number; y: number; angle: number }[] {
  const orbitR = state.pizzaRadius + 16;
  const sparks: { x: number; y: number; angle: number }[] = [];
  for (let i = 0; i < state.chiliCount; i += 1) {
    const a = state.chiliAngle + (Math.PI * 2 * i) / state.chiliCount;
    sparks.push({
      angle: a,
      x: state.centerX + Math.cos(a) * orbitR,
      y: state.centerY + Math.sin(a) * orbitR,
    });
  }
  return sparks;
}

export function hasAlignedUncutLine(state: PizzaSliceState, tolerance = 0.28): boolean {
  return state.cuts.some(
    (cut) => !cut.sliced && diameterAngleDistance(state.pizzaAngle + cut.angleOffset, BLADE_ANGLE) <= tolerance,
  );
}

export function createPizzaSliceState(durationSec = 30): PizzaSliceState {
  const state: PizzaSliceState = {
    phase: "idle",
    score: 0,
    combo: 0,
    pizzasServed: 0,
    elapsedSec: 0,
    durationSec,
    centerX: 375,
    centerY: 468,
    pizzaRadius: 210,
    pizzaAngle: 0.32,
    pizzaRotSpeed: 0.88,
    chiliAngle: 0.15,
    chiliCount: 1,
    cuts: buildPizzaCuts(0),
    serveTimer: 0,
    hazardTimer: 0,
    slashes: [],
    particles: [],
    bannerText: "",
    bannerColor: "#FACC15",
    bannerTimer: 0,
  };
  return state;
}

export function startPizzaSlice(state: PizzaSliceState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.pizzasServed = 0;
  state.elapsedSec = 0;
  state.hazardTimer = 0;
  state.slashes = [];
  state.particles = [];
  state.bannerText = "";
  state.bannerTimer = 0;
  spawnNextPizza(state);
}

function addSliceParticles(state: PizzaSliceState, cutAngle: number): void {
  const dx = Math.cos(cutAngle);
  const dy = Math.sin(cutAngle);
  for (let i = -3; i <= 3; i += 1) {
    const dist = i * 52;
    const px = state.centerX + dx * dist;
    const py = state.centerY + dy * dist;
    state.particles.push({
      x: px,
      y: py,
      vx: -dy * (i % 2 === 0 ? 115 : -115) + dx * 24,
      vy: dx * (i % 2 === 0 ? 115 : -115) + dy * 24,
      size: 6 + Math.abs(i % 2) * 3,
      color: i % 2 === 0 ? "#FACC15" : "#FEF08A",
      life: 0.42,
      maxLife: 0.42,
    });
  }
}

function commitSlice(state: PizzaSliceState, cut: PizzaCutLine): PizzaActionResult {
  cut.sliced = true;
  const worldAngle = state.pizzaAngle + cut.angleOffset;
  state.slashes.push({ angle: worldAngle, life: 0.34, maxLife: 0.34 });
  addSliceParticles(state, worldAngle);

  let totalDelta = 0;
  const afterSlice = clampScore(state.score + SLICE_POINTS);
  totalDelta += afterSlice - state.score;
  state.score = afterSlice;

  const allSliced = state.cuts.every((c) => c.sliced);
  if (allSliced) {
    state.combo += 1;
    state.pizzasServed += 1;
    const serveBonus = PIZZA_SERVE_BONUS + Math.min(20, (state.combo - 1) * 5);
    const afterBonus = clampScore(state.score + serveBonus);
    const bonusDelta = afterBonus - state.score;
    state.score = afterBonus;
    totalDelta += bonusDelta;
    state.serveTimer = 0.42;
    state.bannerText = `窑烤出炉! +${serveBonus}`;
    state.bannerColor = "#FACC15";
    state.bannerTimer = 0.78;
    return { scoreDelta: totalDelta, outcome: "served" };
  }

  state.bannerText = `利落分切 +${SLICE_POINTS}`;
  state.bannerColor = "#FEF08A";
  state.bannerTimer = 0.45;
  return { scoreDelta: totalDelta, outcome: "sliced" };
}

function triggerHazard(state: PizzaSliceState): PizzaActionResult {
  state.combo = 0;
  state.hazardTimer = 0.42;
  state.bannerText = "碰上辣油火花! 连击清零";
  state.bannerColor = "#FB7185";
  state.bannerTimer = 0.65;
  return { scoreDelta: 0, outcome: "hazard" };
}

export function slicePizza(
  state: PizzaSliceState,
  tapX?: number,
  tapY?: number,
): PizzaActionResult {
  if (state.phase !== "playing" || state.serveTimer > 0) {
    return { scoreDelta: 0, outcome: "miss" };
  }

  const sparks = getChiliSparkPositions(state);

  // 1. Direct tap hazard check & direct tap near uncut dashed line
  if (tapX !== undefined && tapY !== undefined) {
    for (const sp of sparks) {
      if (Math.hypot(tapX - sp.x, tapY - sp.y) <= 44) {
        return triggerHazard(state);
      }
    }

    const dx = tapX - state.centerX;
    const dy = tapY - state.centerY;
    const distFromCenter = Math.hypot(dx, dy);
    if (distFromCenter <= state.pizzaRadius + 24 && distFromCenter >= 22) {
      let closestCut: PizzaCutLine | null = null;
      let closestPerp = Number.POSITIVE_INFINITY;
      for (const cut of state.cuts) {
        if (cut.sliced) continue;
        const a = state.pizzaAngle + cut.angleOffset;
        const perp = Math.abs(dx * Math.sin(a) - dy * Math.cos(a));
        if (perp <= 42 && perp < closestPerp) {
          closestPerp = perp;
          closestCut = cut;
        }
      }
      if (closestCut) {
        return commitSlice(state, closestCut);
      }
    }
  }

  // 2. Timing alignment sweep across vertical golden blade
  for (const sp of sparks) {
    if (diameterAngleDistance(sp.angle, BLADE_ANGLE) <= 0.16) {
      return triggerHazard(state);
    }
  }

  let bestCut: PizzaCutLine | null = null;
  let bestAngleDiff = Number.POSITIVE_INFINITY;
  for (const cut of state.cuts) {
    if (cut.sliced) continue;
    const diff = diameterAngleDistance(state.pizzaAngle + cut.angleOffset, BLADE_ANGLE);
    if (diff <= 0.3 && diff < bestAngleDiff) {
      bestAngleDiff = diff;
      bestCut = cut;
    }
  }

  if (bestCut) {
    return commitSlice(state, bestCut);
  }

  state.combo = 0;
  state.bannerText = "再准一点! 对准黄金虚线";
  state.bannerColor = "#FDA4AF";
  state.bannerTimer = 0.48;
  return { scoreDelta: 0, outcome: "miss" };
}

export function slicePizzaBySwipe(
  state: PizzaSliceState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): PizzaActionResult {
  if (state.phase !== "playing" || state.serveTimer > 0) {
    return { scoreDelta: 0, outcome: "miss" };
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.hypot(dx, dy) < 36) {
    return slicePizza(state, x2, y2);
  }

  const swipeAngle = Math.atan2(dy, dx);
  let bestCut: PizzaCutLine | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const cut of state.cuts) {
    if (cut.sliced) continue;
    const diff = diameterAngleDistance(state.pizzaAngle + cut.angleOffset, swipeAngle);
    if (diff <= 0.36 && diff < bestDiff) {
      bestDiff = diff;
      bestCut = cut;
    }
  }
  if (bestCut) {
    return commitSlice(state, bestCut);
  }
  return slicePizza(state, (x1 + x2) / 2, (y1 + y2) / 2);
}

export function stepPizzaSlice(state: PizzaSliceState, dt: number): PizzaStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, ended: false };
  }

  state.elapsedSec += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.hazardTimer = Math.max(0, state.hazardTimer - dt);

  if (state.serveTimer > 0) {
    state.serveTimer -= dt;
    if (state.serveTimer <= 0) {
      spawnNextPizza(state);
    }
  } else {
    state.pizzaAngle += state.pizzaRotSpeed * dt;
    state.chiliAngle -= (1.35 + Math.min(0.8, state.pizzasServed * 0.1)) * dt;
  }

  state.slashes = state.slashes.filter((sl) => {
    sl.life -= dt;
    return sl.life > 0;
  });

  state.particles = state.particles.filter((pt) => {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    return pt.life > 0;
  });

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta: 0, ended: true };
  }

  return { scoreDelta: 0, ended: false };
}
