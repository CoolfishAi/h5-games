import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

const MAX_PLAUSIBLE_SCORE = 2000;

export type PlushKind = "bear" | "koi" | "star";
export type ClawPhase = "sweeping" | "descending" | "retracting";
export type ClawSimulationStatus = "idle" | "running" | "finished";

export interface PlushItem {
  readonly id: number;
  readonly kind: PlushKind;
  x: number;
  y: number;
  angle?: number;
  readonly radius: number;
  readonly bobPhase: number;
}

export interface ClawCraneConfig {
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly bearPoints: number;
  readonly koiPoints: number;
  readonly starPoints: number;
  readonly trolleySpeed: number;
  readonly railY: number;
  readonly minX: number;
  readonly maxX: number;
  readonly floorY: number;
  readonly descendSpeed: number;
  readonly retractSpeed: number;
}

export interface ClawCraneState {
  readonly config: ClawCraneConfig;
  status: ClawSimulationStatus;
  elapsedSec: number;
  score: number;
  combo: number;
  maxCombo: number;
  caughtTotal: number;
  clawX: number;
  clawY: number;
  clawDir: -1 | 1;
  clawPhase: ClawPhase;
  clawOpenRatio: number;
  grabbedPlush: PlushItem | null;
  plushies: PlushItem[];
  nextPlushId: number;
  rngState: number;
}

export type ClawStepEvent =
  | {
      readonly kind: "caught";
      readonly plushKind: PlushKind;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "missed";
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "finished";
      readonly score: number;
      readonly durationMs: number;
      readonly caughtTotal: number;
      readonly maxCombo: number;
    };

interface SyncedPlushRecord {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

interface ClawPhysicsBinding {
  readonly world: PhysicsWorld2D;
  readonly bodyIdByPlushId: Map<number, number>;
  readonly lastSynced: Map<number, SyncedPlushRecord>;
}

const physicsBindings = new WeakMap<ClawCraneState, ClawPhysicsBinding>();

export function createClawCraneConfig(
  overrides: Partial<ClawCraneConfig> = {},
): ClawCraneConfig {
  return {
    logicalWidth: overrides.logicalWidth ?? 750,
    logicalHeight: overrides.logicalHeight ?? 1000,
    durationSec: Math.max(5, overrides.durationSec ?? 30),
    bearPoints: overrides.bearPoints ?? 15,
    koiPoints: overrides.koiPoints ?? 30,
    starPoints: overrides.starPoints ?? 10,
    trolleySpeed: overrides.trolleySpeed ?? 280,
    railY: overrides.railY ?? 220,
    minX: overrides.minX ?? 155,
    maxX: overrides.maxX ?? 595,
    floorY: overrides.floorY ?? 760,
    descendSpeed: overrides.descendSpeed ?? 640,
    retractSpeed: overrides.retractSpeed ?? 560,
  };
}

function createPitPhysicsBinding(config: ClawCraneConfig): ClawPhysicsBinding {
  const world = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 1.4,
  });

  const wallT = 44;
  const pitLeft = config.minX - 58;
  const pitRight = config.maxX + 58;
  const pitTop = Math.max(40, config.railY - 20);
  const pitFloor = config.floorY + 54;
  const pitW = pitRight - pitLeft;
  const pitH = pitFloor - pitTop;
  const centerX = (pitLeft + pitRight) / 2;
  const centerY = (pitTop + pitFloor) / 2;

  const wallOpts = {
    isStatic: true,
    restitution: 0.24,
    friction: 0.52,
  };

  world.addRect({
    ...wallOpts,
    label: "pit-floor",
    x: centerX,
    y: pitFloor + wallT / 2,
    width: pitW + wallT * 2,
    height: wallT,
  });
  world.addRect({
    ...wallOpts,
    label: "pit-left",
    x: pitLeft - wallT / 2,
    y: centerY,
    width: wallT,
    height: pitH + wallT * 2,
  });
  world.addRect({
    ...wallOpts,
    label: "pit-right",
    x: pitRight + wallT / 2,
    y: centerY,
    width: wallT,
    height: pitH + wallT * 2,
  });
  world.addRect({
    ...wallOpts,
    label: "pit-top",
    x: centerX,
    y: pitTop - wallT / 2,
    width: pitW + wallT * 2,
    height: wallT,
  });

  return {
    world,
    bodyIdByPlushId: new Map(),
    lastSynced: new Map(),
  };
}

function ensureBinding(state: ClawCraneState): ClawPhysicsBinding {
  let binding = physicsBindings.get(state);
  if (!binding) {
    binding = createPitPhysicsBinding(state.config);
    physicsBindings.set(state, binding);
  }
  return binding;
}

function resetBinding(state: ClawCraneState): ClawPhysicsBinding {
  const existing = physicsBindings.get(state);
  if (existing) {
    existing.world.destroy();
    physicsBindings.delete(state);
  }
  const next = createPitPhysicsBinding(state.config);
  physicsBindings.set(state, next);
  return next;
}

function registerPlushBody(
  binding: ClawPhysicsBinding,
  plush: PlushItem,
  initialVx = 0,
  initialVy = 0,
): number {
  const bodyId = binding.world.addCircle({
    x: plush.x,
    y: plush.y,
    radius: plush.radius,
    label: `plush-${plush.id}`,
    restitution: 0.28,
    friction: 0.45,
    frictionAir: 0.045,
    density: 0.0014,
  });
  if (initialVx !== 0 || initialVy !== 0) {
    binding.world.setVelocity(bodyId, initialVx, initialVy);
  }
  binding.bodyIdByPlushId.set(plush.id, bodyId);
  binding.lastSynced.set(plush.id, {
    x: plush.x,
    y: plush.y,
    radius: plush.radius,
  });
  return bodyId;
}

function removePlushBody(binding: ClawPhysicsBinding, plushId: number): void {
  const bodyId = binding.bodyIdByPlushId.get(plushId);
  if (bodyId !== undefined) {
    binding.world.removeBody(bodyId);
    binding.bodyIdByPlushId.delete(plushId);
  }
  binding.lastSynced.delete(plushId);
}

function syncPlushiesToWorld(
  state: ClawCraneState,
  binding: ClawPhysicsBinding,
): void {
  const activeIds = new Set<number>();
  for (const plush of state.plushies) {
    activeIds.add(plush.id);
    const bodyId = binding.bodyIdByPlushId.get(plush.id);
    const prev = binding.lastSynced.get(plush.id);

    if (bodyId === undefined) {
      registerPlushBody(binding, plush);
      continue;
    }

    if (prev && prev.radius !== plush.radius) {
      removePlushBody(binding, plush.id);
      registerPlushBody(binding, plush);
      continue;
    }

    if (
      !prev ||
      Math.abs(plush.x - prev.x) > 0.05 ||
      Math.abs(plush.y - prev.y) > 0.05
    ) {
      binding.world.setPosition(bodyId, plush.x, plush.y);
      binding.world.setVelocity(bodyId, 0, 0);
      binding.lastSynced.set(plush.id, {
        x: plush.x,
        y: plush.y,
        radius: plush.radius,
      });
    }
  }

  for (const trackedId of [...binding.bodyIdByPlushId.keys()]) {
    if (!activeIds.has(trackedId)) {
      removePlushBody(binding, trackedId);
    }
  }
}

function nextRandom(state: ClawCraneState): number {
  state.rngState = (state.rngState * 1664525 + 1013904223) >>> 0;
  return state.rngState / 0xffffffff;
}

function pickPlushKind(state: ClawCraneState): PlushKind {
  const r = nextRandom(state);
  if (r < 0.25) return "koi";
  if (r < 0.62) return "bear";
  return "star";
}

function pointsForPlush(config: ClawCraneConfig, kind: PlushKind): number {
  if (kind === "koi") return config.koiPoints;
  if (kind === "bear") return config.bearPoints;
  return config.starPoints;
}

function populatePitPlushies(state: ClawCraneState): void {
  const floorRestY = state.config.floorY - 10;
  const upperRowY = floorRestY - 98;
  const slots: readonly {
    readonly x: number;
    readonly y: number;
    readonly kind: PlushKind;
  }[] = [
    { x: 185, y: floorRestY, kind: "bear" },
    { x: 310, y: floorRestY, kind: "koi" },
    { x: 440, y: floorRestY, kind: "bear" },
    { x: 565, y: floorRestY, kind: "star" },
    { x: 248, y: upperRowY, kind: "star" },
    { x: 502, y: upperRowY, kind: "koi" },
  ];
  state.plushies = slots.map((slot, idx) => ({
    id: state.nextPlushId++,
    kind: slot.kind,
    x: slot.x,
    y: slot.y,
    angle: 0,
    radius: 56,
    bobPhase: idx * 1.1,
  }));
}

export function createInitialClawCraneState(
  config: ClawCraneConfig,
): ClawCraneState {
  const state: ClawCraneState = {
    config,
    status: "idle",
    elapsedSec: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    caughtTotal: 0,
    clawX: (config.minX + config.maxX) / 2,
    clawY: config.railY,
    clawDir: 1,
    clawPhase: "sweeping",
    clawOpenRatio: 0.72,
    grabbedPlush: null,
    plushies: [],
    nextPlushId: 1,
    rngState: 20261230,
  };
  populatePitPlushies(state);
  const binding = ensureBinding(state);
  syncPlushiesToWorld(state, binding);
  return state;
}

export function destroyClawCraneSimulation(state: ClawCraneState): void {
  const binding = physicsBindings.get(state);
  if (binding) {
    binding.world.destroy();
    physicsBindings.delete(state);
  }
}

export function startClawCraneSimulation(state: ClawCraneState): void {
  state.status = "running";
  state.elapsedSec = 0;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.caughtTotal = 0;
  state.clawX = (state.config.minX + state.config.maxX) / 2;
  state.clawY = state.config.railY;
  state.clawDir = 1;
  state.clawPhase = "sweeping";
  state.clawOpenRatio = 0.72;
  state.grabbedPlush = null;
  populatePitPlushies(state);
  const binding = resetBinding(state);
  syncPlushiesToWorld(state, binding);
}

export function resetClawCraneSimulation(state: ClawCraneState): void {
  state.status = "idle";
  state.elapsedSec = 0;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.caughtTotal = 0;
  state.clawX = (state.config.minX + state.config.maxX) / 2;
  state.clawY = state.config.railY;
  state.clawDir = 1;
  state.clawPhase = "sweeping";
  state.clawOpenRatio = 0.72;
  state.grabbedPlush = null;
  populatePitPlushies(state);
  const binding = resetBinding(state);
  syncPlushiesToWorld(state, binding);
}

export function triggerClawDrop(state: ClawCraneState): boolean {
  if (state.status !== "running" || state.clawPhase !== "sweeping") {
    return false;
  }
  state.clawPhase = "descending";
  state.clawOpenRatio = 1;
  return true;
}

function findIntersectingPlush(state: ClawCraneState): number {
  const grabTipY = state.clawY + 56;
  let bestIndex = -1;
  let bestDist = Infinity;
  for (let i = 0; i < state.plushies.length; i += 1) {
    const p = state.plushies[i]!;
    const dx = Math.abs(p.x - state.clawX);
    const dy = Math.abs(p.y - grabTipY);
    if (dx <= p.radius + 14 && dy <= p.radius + 12) {
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
      }
    }
  }
  return bestIndex;
}

function jostleNeighborsAfterGrab(
  state: ClawCraneState,
  binding: ClawPhysicsBinding,
  originX: number,
  originY: number,
  radius: number,
): void {
  const reach = radius * 2.8;
  for (const neighbor of state.plushies) {
    const dx = neighbor.x - originX;
    const dy = neighbor.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001 && dist < reach) {
      const bodyId = binding.bodyIdByPlushId.get(neighbor.id);
      if (bodyId !== undefined) {
        const strength = (1 - dist / reach) * 0.045;
        binding.world.applyForce(
          bodyId,
          (dx / dist) * strength,
          -Math.abs(strength) * 0.55,
        );
      }
    }
  }
}

function respawnSinglePlush(
  state: ClawCraneState,
  binding: ClawPhysicsBinding,
): void {
  const x =
    state.config.minX +
    30 +
    nextRandom(state) * (state.config.maxX - state.config.minX - 60);
  const dropY =
    Math.max(state.config.railY + 140, 420) + nextRandom(state) * 56;
  const plush: PlushItem = {
    id: state.nextPlushId++,
    kind: pickPlushKind(state),
    x,
    y: dropY,
    angle: (nextRandom(state) - 0.5) * 0.5,
    radius: 56,
    bobPhase: nextRandom(state) * Math.PI * 2,
  };
  state.plushies.push(plush);
  const initialVx = (nextRandom(state) - 0.5) * 3.2;
  registerPlushBody(binding, plush, initialVx, 0.8);
}

export function stepClawCraneSimulation(
  state: ClawCraneState,
  dtSec: number,
): ClawStepEvent[] {
  if (state.status !== "running") {
    return [];
  }
  const dt = Math.max(0, Math.min(0.1, dtSec));
  const events: ClawStepEvent[] = [];

  state.elapsedSec = Math.min(state.config.durationSec, state.elapsedSec + dt);

  const binding = ensureBinding(state);
  syncPlushiesToWorld(state, binding);

  // Step the Matter.js plushie pit so plushies settle, rotate, and tumble into gaps
  const substeps = dt > 1 / 45 ? 2 : 1;
  const subDt = dt / substeps;
  for (let s = 0; s < substeps; s += 1) {
    binding.world.step(subDt);
  }
  for (const plush of state.plushies) {
    const bodyId = binding.bodyIdByPlushId.get(plush.id);
    if (bodyId === undefined) continue;
    const snap = binding.world.getBody(bodyId);
    if (!snap) continue;
    plush.x = snap.x;
    plush.y = snap.y;
    plush.angle = snap.angle;
    binding.lastSynced.set(plush.id, {
      x: plush.x,
      y: plush.y,
      radius: plush.radius,
    });
  }

  if (state.clawPhase === "sweeping") {
    state.clawOpenRatio = 0.72;
    state.clawX += state.clawDir * state.config.trolleySpeed * dt;
    if (state.clawX >= state.config.maxX) {
      state.clawX = state.config.maxX;
      state.clawDir = -1;
    } else if (state.clawX <= state.config.minX) {
      state.clawX = state.config.minX;
      state.clawDir = 1;
    }
  } else if (state.clawPhase === "descending") {
    state.clawY += state.config.descendSpeed * dt;
    const hitIdx = findIntersectingPlush(state);
    if (hitIdx >= 0) {
      const [caught] = state.plushies.splice(hitIdx, 1);
      if (caught) {
        removePlushBody(binding, caught.id);
        jostleNeighborsAfterGrab(
          state,
          binding,
          caught.x,
          caught.y,
          caught.radius,
        );
      }
      state.grabbedPlush = caught ?? null;
      state.clawPhase = "retracting";
      state.clawOpenRatio = 0.28;
    } else if (state.clawY >= state.config.floorY - 56) {
      state.clawY = state.config.floorY - 56;
      state.clawPhase = "retracting";
      state.clawOpenRatio = 0.22;
    }
  } else if (state.clawPhase === "retracting") {
    state.clawY -= state.config.retractSpeed * dt;
    if (state.grabbedPlush) {
      state.grabbedPlush.x = state.clawX;
      state.grabbedPlush.y = state.clawY + 56;
      const curAngle = state.grabbedPlush.angle ?? 0;
      state.grabbedPlush.angle = curAngle * Math.max(0, 1 - dt * 5);
    }
    if (state.clawY <= state.config.railY) {
      state.clawY = state.config.railY;
      state.clawPhase = "sweeping";
      state.clawOpenRatio = 0.72;
      if (state.grabbedPlush) {
        const caught = state.grabbedPlush;
        state.grabbedPlush = null;
        const pts = pointsForPlush(state.config, caught.kind);
        const nextScore = Math.min(MAX_PLAUSIBLE_SCORE, state.score + pts);
        const appliedDelta = nextScore - state.score;
        state.score = nextScore;
        state.combo += 1;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.caughtTotal += 1;
        respawnSinglePlush(state, binding);
        events.push({
          kind: "caught",
          plushKind: caught.kind,
          points: pts,
          appliedDelta,
          score: state.score,
          combo: state.combo,
          x: state.clawX,
          y: state.config.railY + 70,
        });
      } else {
        state.combo = 0;
        events.push({
          kind: "missed",
          x: state.clawX,
          y: state.config.railY + 70,
        });
      }
    }
  }

  if (state.elapsedSec >= state.config.durationSec) {
    state.status = "finished";
    events.push({
      kind: "finished",
      score: state.score,
      durationMs: Math.max(1500, Math.round(state.elapsedSec * 1000)),
      caughtTotal: state.caughtTotal,
      maxCombo: state.maxCombo,
    });
  }

  return events;
}
