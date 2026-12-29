import { aabbIntersects, type Rect } from "@h5-games/canvas-kit";

export type FallingItemKind = "good" | "bonus" | "hazard";

export interface FallingItem {
  id: number;
  kind: FallingItemKind;
  x: number;
  y: number;
  width: number;
  height: number;
  vy: number;
  rotation: number;
  vr: number;
}

export interface SimulationConfig {
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly catcherWidth: number;
  readonly catcherHeight: number;
  readonly catcherY: number;
  readonly catcherSpeedPxPerSec: number;
  readonly goodPoints: number;
  readonly bonusPoints: number;
  readonly hazardPenalty: number;
  readonly initialSpawnIntervalSec: number;
  readonly minSpawnIntervalSec: number;
  readonly baseFallSpeed: number;
  readonly maxFallSpeed: number;
}

export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  logicalWidth: 750,
  logicalHeight: 1120,
  durationSec: 25,
  catcherWidth: 174,
  catcherHeight: 72,
  catcherY: 965,
  catcherSpeedPxPerSec: 720,
  goodPoints: 10,
  bonusPoints: 25,
  hazardPenalty: 15,
  initialSpawnIntervalSec: 0.56,
  minSpawnIntervalSec: 0.27,
  baseFallSpeed: 310,
  maxFallSpeed: 540,
};

export interface SimulationInput {
  readonly targetX: number | null;
  readonly moveDir: -1 | 0 | 1;
}

export type SimulationStatus = "idle" | "running" | "finished";

export interface SimulationState {
  status: SimulationStatus;
  readonly config: SimulationConfig;
  elapsedSec: number;
  score: number;
  combo: number;
  maxCombo: number;
  catcherX: number;
  spawnCooldownSec: number;
  nextItemId: number;
  caughtGood: number;
  caughtBonus: number;
  hitHazard: number;
  readonly items: FallingItem[];
}

export interface FallingCatchMetrics {
  readonly caughtGood: number;
  readonly caughtBonus: number;
  readonly hitHazard: number;
  readonly maxCombo: number;
}

export type SimulationStepEvent =
  | {
      readonly kind: "caught";
      readonly itemKind: FallingItemKind;
      readonly rawDelta: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "finished";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: FallingCatchMetrics;
    };

export interface SimulationHooks {
  readonly rng?: () => number;
  readonly acquireItem?: () => FallingItem;
  readonly releaseItem?: (item: FallingItem) => void;
}

export function createBlankFallingItem(): FallingItem {
  return {
    id: 0,
    kind: "good",
    x: 0,
    y: 0,
    width: 78,
    height: 92,
    vy: 300,
    rotation: 0,
    vr: 0,
  };
}

export function resetFallingItem(item: FallingItem): void {
  item.id = 0;
  item.kind = "good";
  item.x = 0;
  item.y = 0;
  item.width = 78;
  item.height = 92;
  item.vy = 300;
  item.rotation = 0;
  item.vr = 0;
}

export function createSimulationConfig(
  overrides: Partial<SimulationConfig> = {},
): SimulationConfig {
  return {
    ...DEFAULT_SIMULATION_CONFIG,
    ...overrides,
  };
}

export function createInitialSimulationState(
  config: SimulationConfig = DEFAULT_SIMULATION_CONFIG,
): SimulationState {
  return {
    status: "idle",
    config,
    elapsedSec: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    catcherX: config.logicalWidth / 2,
    spawnCooldownSec: 0.12,
    nextItemId: 1,
    caughtGood: 0,
    caughtBonus: 0,
    hitHazard: 0,
    items: [],
  };
}

export function resetSimulationState(
  state: SimulationState,
  releaseItem?: (item: FallingItem) => void,
): void {
  if (releaseItem) {
    for (const item of state.items) {
      releaseItem(item);
    }
  }
  state.items.length = 0;
  state.status = "idle";
  state.elapsedSec = 0;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.catcherX = state.config.logicalWidth / 2;
  state.spawnCooldownSec = 0.12;
  state.nextItemId = 1;
  state.caughtGood = 0;
  state.caughtBonus = 0;
  state.hitHazard = 0;
}

export function startSimulationState(
  state: SimulationState,
  releaseItem?: (item: FallingItem) => void,
): void {
  resetSimulationState(state, releaseItem);
  state.status = "running";
}

export function clampCatcherX(x: number, config: SimulationConfig): number {
  const margin = config.catcherWidth / 2 + 16;
  return Math.min(config.logicalWidth - margin, Math.max(margin, x));
}

export function getCatcherHitbox(state: SimulationState): Rect {
  const { catcherWidth, catcherHeight, catcherY } = state.config;
  return {
    x: state.catcherX - catcherWidth * 0.48,
    y: catcherY - catcherHeight * 0.45,
    width: catcherWidth * 0.96,
    height: catcherHeight * 0.85,
  };
}

export function getItemHitbox(item: FallingItem): Rect {
  return {
    x: item.x - item.width * 0.45,
    y: item.y - item.height * 0.45,
    width: item.width * 0.9,
    height: item.height * 0.9,
  };
}

function chooseItemKind(roll: number): FallingItemKind {
  if (roll < 0.62) {
    return "good";
  }
  if (roll < 0.8) {
    return "bonus";
  }
  return "hazard";
}

function spawnFallingItem(
  state: SimulationState,
  progress: number,
  rng: () => number,
  acquireItem: () => FallingItem,
): void {
  const item = acquireItem();
  const kind = chooseItemKind(rng());
  const width = kind === "bonus" ? 86 : kind === "hazard" ? 78 : 76;
  const height = kind === "good" ? 94 : 84;
  const horizontalMargin = Math.max(64, width / 2 + 24);
  const spawnSpan = Math.max(1, state.config.logicalWidth - horizontalMargin * 2);

  const speedBand =
    state.config.baseFallSpeed +
    (state.config.maxFallSpeed - state.config.baseFallSpeed) * progress;
  const speedMultiplier =
    kind === "bonus" ? 1.18 : kind === "hazard" ? 1.06 : 1;
  const speedVariance = 0.88 + rng() * 0.28;

  item.id = state.nextItemId;
  state.nextItemId += 1;
  item.kind = kind;
  item.x = horizontalMargin + rng() * spawnSpan;
  item.y = -height * 0.6;
  item.width = width;
  item.height = height;
  item.vy = speedBand * speedMultiplier * speedVariance;
  item.rotation = (rng() - 0.5) * 0.35;
  item.vr = (rng() - 0.5) * (kind === "hazard" ? 2.4 : 1.1);

  state.items.push(item);
}

/**
 * Pure deterministic simulation step for falling-catch gameplay.
 * Advances timer, moves catcher, spawns items, resolves AABB collisions, and emits events.
 */
export function stepFallingCatchSimulation(
  state: SimulationState,
  input: SimulationInput,
  dtSec: number,
  hooks: SimulationHooks = {},
): readonly SimulationStepEvent[] {
  if (state.status !== "running") {
    return [];
  }

  const safeDt = Math.max(0, dtSec);
  if (safeDt === 0) {
    return [];
  }

  const rng = hooks.rng ?? Math.random;
  const acquireItem = hooks.acquireItem ?? createBlankFallingItem;
  const releaseItem = hooks.releaseItem;
  const events: SimulationStepEvent[] = [];

  // Move catcher via pointer target or keyboard direction
  if (input.targetX !== null && Number.isFinite(input.targetX)) {
    state.catcherX = clampCatcherX(input.targetX, state.config);
  } else if (input.moveDir !== 0) {
    state.catcherX = clampCatcherX(
      state.catcherX + input.moveDir * state.config.catcherSpeedPxPerSec * safeDt,
      state.config,
    );
  }

  // Advance round timer
  state.elapsedSec = Math.min(state.config.durationSec, state.elapsedSec + safeDt);
  const progress =
    state.config.durationSec > 0
      ? Math.min(1, state.elapsedSec / state.config.durationSec)
      : 1;

  // Spawn items if round is still active
  if (state.elapsedSec < state.config.durationSec) {
    state.spawnCooldownSec -= safeDt;
    if (state.spawnCooldownSec <= 0) {
      spawnFallingItem(state, progress, rng, acquireItem);
      const interval =
        state.config.initialSpawnIntervalSec -
        (state.config.initialSpawnIntervalSec - state.config.minSpawnIntervalSec) *
          progress;
      state.spawnCooldownSec = Math.max(state.config.minSpawnIntervalSec, interval);
    }
  }

  // Advance items and check collisions
  const catcherRect = getCatcherHitbox(state);
  let writeIdx = 0;

  for (let i = 0; i < state.items.length; i += 1) {
    const item = state.items[i];
    if (!item) {
      continue;
    }

    item.y += item.vy * safeDt;
    item.rotation += item.vr * safeDt;

    if (aabbIntersects(catcherRect, getItemHitbox(item))) {
      const prevScore = state.score;
      let rawDelta: number;

      if (item.kind === "good") {
        rawDelta = state.config.goodPoints;
        state.score = prevScore + rawDelta;
        state.combo += 1;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.caughtGood += 1;
      } else if (item.kind === "bonus") {
        rawDelta = state.config.bonusPoints;
        state.score = prevScore + rawDelta;
        state.combo += 1;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.caughtBonus += 1;
      } else {
        rawDelta = -state.config.hazardPenalty;
        state.score = Math.max(0, prevScore + rawDelta);
        state.combo = 0;
        state.hitHazard += 1;
      }

      events.push({
        kind: "caught",
        itemKind: item.kind,
        rawDelta,
        appliedDelta: state.score - prevScore,
        score: state.score,
        combo: state.combo,
        x: item.x,
        y: state.config.catcherY - state.config.catcherHeight * 0.5,
      });

      releaseItem?.(item);
      continue;
    }

    // Drop off-screen items
    if (item.y - item.height > state.config.logicalHeight + 40) {
      releaseItem?.(item);
      continue;
    }

    state.items[writeIdx] = item;
    writeIdx += 1;
  }

  state.items.length = writeIdx;

  // Check round completion
  if (state.elapsedSec >= state.config.durationSec) {
    state.status = "finished";
    if (releaseItem) {
      for (const remaining of state.items) {
        releaseItem(remaining);
      }
    }
    state.items.length = 0;

    events.push({
      kind: "finished",
      score: state.score,
      durationMs: Math.round(state.config.durationSec * 1000),
      metrics: {
        caughtGood: state.caughtGood,
        caughtBonus: state.caughtBonus,
        hitHazard: state.hitHazard,
        maxCombo: state.maxCombo,
      },
    });
  }

  return events;
}
