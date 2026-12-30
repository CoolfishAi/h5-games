import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export interface FruitTierSpec {
  readonly tier: number;
  readonly name: string;
  readonly radius: number;
  readonly color: string;
  readonly highlight: string;
  readonly leafColor: string;
  readonly mergeScore: number;
}

export const FRUIT_TIERS: readonly FruitTierSpec[] = [
  { tier: 0, name: "樱桃", radius: 24, color: "#E11D48", highlight: "#FDA4AF", leafColor: "#22C55E", mergeScore: 10 },
  { tier: 1, name: "草莓", radius: 32, color: "#F43F5E", highlight: "#FECDD3", leafColor: "#4ADE80", mergeScore: 20 },
  { tier: 2, name: "葡萄", radius: 42, color: "#8B5CF6", highlight: "#DDD6FE", leafColor: "#22C55E", mergeScore: 35 },
  { tier: 3, name: "甜橙", radius: 52, color: "#F97316", highlight: "#FED7AA", leafColor: "#16A34A", mergeScore: 55 },
  { tier: 4, name: "苹果", radius: 64, color: "#EF4444", highlight: "#FCA5A5", leafColor: "#22C55E", mergeScore: 80 },
  { tier: 5, name: "蜜桃", radius: 78, color: "#FB7185", highlight: "#FDE68A", leafColor: "#4ADE80", mergeScore: 150 },
  { tier: 6, name: "金西瓜", radius: 94, color: "#16A34A", highlight: "#FACC15", leafColor: "#FDE047", mergeScore: 200 },
];

export interface MelonFruit {
  readonly id: number;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle?: number;
  age: number;
  merged: boolean;
}

export interface MelonPopRing {
  x: number;
  y: number;
  baseRadius: number;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface MelonPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface MelonMergeState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  comboTimer: number;
  elapsedSec: number;
  durationSec: number;
  dropperX: number;
  currentTier: number;
  nextTier: number;
  dropCooldown: number;
  nextFruitId: number;
  dropSeq: number;
  overflowTimer: number;
  melonsCreated: number;
  fruits: MelonFruit[];
  popRings: MelonPopRing[];
  popups: MelonPopup[];
  bannerText: string;
  bannerTimer: number;
}

export const JAR_LEFT = 95;
export const JAR_RIGHT = 655;
export const JAR_TOP = 195;
export const JAR_BOTTOM = 830;
export const DROP_Y = 132;
export const DROP_COOLDOWN_SEC = 0.35;
export const GRAVITY = 1380;
export const MAX_SCORE = 2000;

const DROP_TIER_PATTERN: readonly number[] = [0, 0, 1, 0, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1];
const VELOCITY_SCALE = 1 / 60;

interface PhysicsRuntimeBinding {
  readonly world: PhysicsWorld2D;
  readonly bodyIdByFruitId: Map<number, number>;
  readonly fruitIdByBodyId: Map<number, number>;
  readonly pendingCollisions: Array<readonly [number, number]>;
}

const physicsBindings = new WeakMap<MelonMergeState, PhysicsRuntimeBinding>();

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function addScore(state: MelonMergeState, points: number): number {
  const gain = Math.max(0, Math.min(MAX_SCORE - state.score, Math.round(points)));
  state.score = clamp(state.score + gain, 0, MAX_SCORE);
  return gain;
}

function pickDropTier(seq: number): number {
  return DROP_TIER_PATTERN[seq % DROP_TIER_PATTERN.length] ?? 0;
}

export function getFruitTierSpec(tier: number): FruitTierSpec {
  const clamped = clamp(Math.floor(tier), 0, FRUIT_TIERS.length - 1);
  return FRUIT_TIERS[clamped]!;
}

function createJarPhysicsBinding(): PhysicsRuntimeBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 1.55,
    gravityScale: 0.0012,
  });
  const wallThickness = 48;
  const jarW = JAR_RIGHT - JAR_LEFT;
  const jarH = JAR_BOTTOM - JAR_TOP + 220;

  world.addRect({
    x: JAR_LEFT + jarW / 2,
    y: JAR_BOTTOM + wallThickness / 2,
    width: jarW + wallThickness * 2,
    height: wallThickness,
    label: "jar-bottom",
    isStatic: true,
    restitution: 0.2,
    friction: 0.25,
  });
  world.addRect({
    x: JAR_LEFT - wallThickness / 2,
    y: JAR_BOTTOM - jarH / 2,
    width: wallThickness,
    height: jarH + wallThickness,
    label: "jar-left",
    isStatic: true,
    restitution: 0.22,
    friction: 0.12,
  });
  world.addRect({
    x: JAR_RIGHT + wallThickness / 2,
    y: JAR_BOTTOM - jarH / 2,
    width: wallThickness,
    height: jarH + wallThickness,
    label: "jar-right",
    isStatic: true,
    restitution: 0.22,
    friction: 0.12,
  });

  const bodyIdByFruitId = new Map<number, number>();
  const fruitIdByBodyId = new Map<number, number>();
  const pendingCollisions: Array<readonly [number, number]> = [];

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      const fruitA = fruitIdByBodyId.get(pair.bodyAId);
      const fruitB = fruitIdByBodyId.get(pair.bodyBId);
      if (fruitA !== undefined && fruitB !== undefined && fruitA !== fruitB) {
        pendingCollisions.push([fruitA, fruitB]);
      }
    }
  });

  return {
    world,
    bodyIdByFruitId,
    fruitIdByBodyId,
    pendingCollisions,
  };
}

function ensureBinding(state: MelonMergeState): PhysicsRuntimeBinding {
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createJarPhysicsBinding();
    physicsBindings.set(state, binding);
  }
  return binding;
}

function resetBinding(state: MelonMergeState): PhysicsRuntimeBinding {
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    physicsBindings.delete(state);
  }
  const next = createJarPhysicsBinding();
  physicsBindings.set(state, next);
  return next;
}

function registerFruitBody(
  binding: PhysicsRuntimeBinding,
  fruit: MelonFruit,
): number {
  const bodyId = binding.world.addCircle({
    x: fruit.x,
    y: fruit.y,
    radius: fruit.r,
    label: `fruit-${fruit.tier}`,
    restitution: 0.2,
    friction: 0.16,
    frictionAir: 0.008,
    density: 0.0012,
  });
  binding.world.setVelocity(
    bodyId,
    fruit.vx * VELOCITY_SCALE,
    fruit.vy * VELOCITY_SCALE,
  );
  binding.bodyIdByFruitId.set(fruit.id, bodyId);
  binding.fruitIdByBodyId.set(bodyId, fruit.id);
  return bodyId;
}

function removeFruitBody(
  binding: PhysicsRuntimeBinding,
  fruitId: number,
): void {
  const bodyId = binding.bodyIdByFruitId.get(fruitId);
  if (bodyId === undefined) {
    return;
  }
  binding.bodyIdByFruitId.delete(fruitId);
  binding.fruitIdByBodyId.delete(bodyId);
  binding.world.removeBody(bodyId);
}

function syncFruitsIntoWorld(
  state: MelonMergeState,
  binding: PhysicsRuntimeBinding,
): void {
  const activeIds = new Set<number>();
  for (const fruit of state.fruits) {
    if (fruit.merged) {
      continue;
    }
    activeIds.add(fruit.id);
    if (!binding.bodyIdByFruitId.has(fruit.id)) {
      registerFruitBody(binding, fruit);
    }
  }
  for (const trackedId of [...binding.bodyIdByFruitId.keys()]) {
    if (!activeIds.has(trackedId)) {
      removeFruitBody(binding, trackedId);
    }
  }
}

export function createMelonMergeState(durationSec = 45): MelonMergeState {
  const state: MelonMergeState = {
    phase: "idle",
    score: 0,
    combo: 0,
    comboTimer: 0,
    elapsedSec: 0,
    durationSec,
    dropperX: 375,
    currentTier: 0,
    nextTier: 1,
    dropCooldown: 0,
    nextFruitId: 1,
    dropSeq: 2,
    overflowTimer: 0,
    melonsCreated: 0,
    fruits: [],
    popRings: [],
    popups: [],
    bannerText: "",
    bannerTimer: 0,
  };
  ensureBinding(state);
  return state;
}

export function destroyMelonMerge(state: MelonMergeState): void {
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    physicsBindings.delete(state);
  }
}

export function startMelonMerge(state: MelonMergeState): void {
  resetBinding(state);
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.elapsedSec = 0;
  state.dropperX = 375;
  state.dropSeq = 2;
  state.currentTier = pickDropTier(0);
  state.nextTier = pickDropTier(1);
  state.dropCooldown = 0;
  state.nextFruitId = 1;
  state.overflowTimer = 0;
  state.melonsCreated = 0;
  state.fruits = [];
  state.popRings = [];
  state.popups = [];
  state.bannerText = "";
  state.bannerTimer = 0;
}

export function setMelonDropperX(state: MelonMergeState, logicalX: number): void {
  const spec = getFruitTierSpec(state.currentTier);
  state.dropperX = clamp(
    logicalX,
    JAR_LEFT + spec.radius + 4,
    JAR_RIGHT - spec.radius - 4,
  );
}

export function dropMelonFruit(
  state: MelonMergeState,
  xOverride?: number,
): MelonFruit | null {
  if (state.phase !== "playing" || state.dropCooldown > 0) return null;
  const spec = getFruitTierSpec(state.currentTier);
  const dropX = clamp(
    xOverride !== undefined ? xOverride : state.dropperX,
    JAR_LEFT + spec.radius + 4,
    JAR_RIGHT - spec.radius - 4,
  );
  state.dropperX = dropX;

  const fruit: MelonFruit = {
    id: state.nextFruitId,
    tier: spec.tier,
    x: dropX,
    y: DROP_Y + spec.radius * 0.25,
    vx: ((state.dropSeq % 3) - 1) * 12,
    vy: 90,
    r: spec.radius,
    angle: 0,
    age: 0,
    merged: false,
  };
  state.nextFruitId += 1;
  state.fruits.push(fruit);
  const binding = ensureBinding(state);
  registerFruitBody(binding, fruit);

  state.currentTier = state.nextTier;
  state.nextTier = pickDropTier(state.dropSeq);
  state.dropSeq += 1;
  state.dropCooldown = DROP_COOLDOWN_SEC;
  const nextSpec = getFruitTierSpec(state.currentTier);
  state.dropperX = clamp(
    state.dropperX,
    JAR_LEFT + nextSpec.radius + 4,
    JAR_RIGHT - nextSpec.radius - 4,
  );
  return fruit;
}

export interface MelonStepResult {
  readonly scoreDelta: number;
  readonly mergeCount: number;
  readonly melonSynthesized: boolean;
  readonly overflowCleared: boolean;
  readonly ended: boolean;
  readonly mergePoints: readonly {
    readonly x: number;
    readonly y: number;
    readonly color: string;
    readonly major: boolean;
  }[];
}

export function stepMelonMerge(state: MelonMergeState, dt: number): MelonStepResult {
  if (state.phase !== "playing") {
    return {
      scoreDelta: 0,
      mergeCount: 0,
      melonSynthesized: false,
      overflowCleared: false,
      ended: false,
      mergePoints: [],
    };
  }

  let scoreDelta = 0;
  let mergeCount = 0;
  let melonSynthesized = false;
  let overflowCleared = false;
  const mergePoints: Array<{
    readonly x: number;
    readonly y: number;
    readonly color: string;
    readonly major: boolean;
  }> = [];

  state.elapsedSec += dt;
  state.dropCooldown = Math.max(0, state.dropCooldown - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.combo = 0;
  }

  for (let i = state.popRings.length - 1; i >= 0; i -= 1) {
    const r = state.popRings[i]!;
    r.timer -= dt;
    if (r.timer <= 0) state.popRings.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const p = state.popups[i]!;
    p.timer -= dt;
    p.y -= 48 * dt;
    if (p.timer <= 0) state.popups.splice(i, 1);
  }

  const binding = ensureBinding(state);
  syncFruitsIntoWorld(state, binding);

  const substeps = dt > 1 / 45 ? 2 : 1;
  const subDt = dt / substeps;

  for (let step = 0; step < substeps; step += 1) {
    binding.pendingCollisions.length = 0;
    binding.world.step(subDt);

    for (const fruit of state.fruits) {
      if (fruit.merged) continue;
      fruit.age += subDt;
      const bodyId = binding.bodyIdByFruitId.get(fruit.id);
      if (bodyId !== undefined) {
        const snap = binding.world.getBody(bodyId);
        if (snap) {
          fruit.x = clamp(snap.x, JAR_LEFT + fruit.r, JAR_RIGHT - fruit.r);
          fruit.y = Math.min(snap.y, JAR_BOTTOM - fruit.r);
          fruit.vx = snap.vx / VELOCITY_SCALE;
          fruit.vy = snap.vy / VELOCITY_SCALE;
          fruit.angle = snap.angle;
        }
      }
    }

    const fruitById = new Map<number, MelonFruit>();
    for (const fruit of state.fruits) {
      if (!fruit.merged) {
        fruitById.set(fruit.id, fruit);
      }
    }

    const candidatePairs: Array<readonly [MelonFruit, MelonFruit]> = [];
    for (const [idA, idB] of binding.pendingCollisions) {
      const a = fruitById.get(idA);
      const b = fruitById.get(idB);
      if (a && b && a.tier === b.tier) {
        candidatePairs.push([a, b]);
      }
    }

    for (let i = 0; i < state.fruits.length; i += 1) {
      const a = state.fruits[i]!;
      if (a.merged) continue;
      for (let j = i + 1; j < state.fruits.length; j += 1) {
        const b = state.fruits[j]!;
        if (b.merged || a.tier !== b.tier) continue;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (dist <= a.r + b.r + 2) {
          candidatePairs.push([a, b]);
        }
      }
    }

    const spawned: MelonFruit[] = [];
    for (const [a, b] of candidatePairs) {
      if (a.merged || b.merged || a.tier !== b.tier) {
        continue;
      }
      a.merged = true;
      b.merged = true;
      removeFruitBody(binding, a.id);
      removeFruitBody(binding, b.id);
      mergeCount += 1;
      state.combo += 1;
      state.comboTimer = 2.0;

      const currentSpec = getFruitTierSpec(a.tier);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const chainBonus = Math.min(20, (state.combo - 1) * 4);
      const gain = addScore(state, currentSpec.mergeScore + chainBonus);
      scoreDelta += gain;

      if (a.tier < FRUIT_TIERS.length - 1) {
        const nextSpec = getFruitTierSpec(a.tier + 1);
        const nx = clamp(
          mx,
          JAR_LEFT + nextSpec.radius + 2,
          JAR_RIGHT - nextSpec.radius - 2,
        );
        const ny = Math.min(my, JAR_BOTTOM - nextSpec.radius);
        const nextFruit: MelonFruit = {
          id: state.nextFruitId,
          tier: nextSpec.tier,
          x: nx,
          y: ny,
          vx: (a.vx + b.vx) * 0.25,
          vy: -130,
          r: nextSpec.radius,
          angle: 0,
          age: 0.2,
          merged: false,
        };
        state.nextFruitId += 1;
        spawned.push(nextFruit);
        registerFruitBody(binding, nextFruit);

        const isMelon = nextSpec.tier === 6;
        mergePoints.push({
          x: nx,
          y: ny,
          color: isMelon ? "#FACC15" : nextSpec.color,
          major: isMelon,
        });
        state.popRings.push({
          x: nx,
          y: ny,
          baseRadius: nextSpec.radius,
          color: isMelon ? "#FACC15" : nextSpec.highlight,
          timer: 0.42,
          maxTimer: 0.42,
        });
        state.popups.push({
          x: clamp(nx, 150, 600),
          y: clamp(ny - 18, 220, 770),
          text: isMelon ? `+${gain} 金西瓜!` : `+${gain} ${nextSpec.name}`,
          color: isMelon ? "#FDE047" : "#FEF08A",
          timer: 0.8,
          maxTimer: 0.8,
        });
        if (isMelon) {
          melonSynthesized = true;
          state.melonsCreated += 1;
          state.bannerText = "大西瓜合成! +150";
          state.bannerTimer = 1.0;
        }
      } else {
        melonSynthesized = true;
        mergePoints.push({ x: mx, y: my, color: "#FDE047", major: true });
        state.popRings.push({
          x: mx,
          y: my,
          baseRadius: 110,
          color: "#FDE047",
          timer: 0.55,
          maxTimer: 0.55,
        });
        state.popups.push({
          x: clamp(mx, 160, 590),
          y: clamp(my, 240, 750),
          text: `+${gain} 双瓜爆裂!`,
          color: "#FDE047",
          timer: 0.95,
          maxTimer: 0.95,
        });
        state.bannerText = "超级金西瓜连爆!";
        state.bannerTimer = 1.0;
      }
    }

    if (spawned.length > 0 || state.fruits.some((f) => f.merged)) {
      state.fruits = state.fruits.filter((f) => !f.merged);
      state.fruits.push(...spawned);
    }
  }

  const hasHighSettled = state.fruits.some(
    (f) => f.age > 0.85 && f.y - f.r < JAR_TOP + 6,
  );
  if (hasHighSettled || state.fruits.length > 26) {
    state.overflowTimer += dt;
    if (state.overflowTimer >= 1.35 || state.fruits.length > 28) {
      overflowCleared = true;
      state.overflowTimer = 0;
      state.combo = 0;
      const sorted = [...state.fruits].sort(
        (a, b) => a.tier - b.tier || a.y - b.y,
      );
      const removeIds = new Set(sorted.slice(0, 4).map((f) => f.id));
      for (const f of state.fruits) {
        if (removeIds.has(f.id)) {
          removeFruitBody(binding, f.id);
          state.popRings.push({
            x: f.x,
            y: f.y,
            baseRadius: f.r,
            color: "#FDE047",
            timer: 0.35,
            maxTimer: 0.35,
          });
        }
      }
      state.fruits = state.fruits.filter((f) => !removeIds.has(f.id));
      state.bannerText = "果篮腾空 · 继续合成!";
      state.bannerTimer = 0.8;
    }
  } else {
    state.overflowTimer = Math.max(0, state.overflowTimer - dt * 1.5);
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return {
      scoreDelta,
      mergeCount,
      melonSynthesized,
      overflowCleared,
      ended: true,
      mergePoints,
    };
  }

  return {
    scoreDelta,
    mergeCount,
    melonSynthesized,
    overflowCleared,
    ended: false,
    mergePoints,
  };
}
