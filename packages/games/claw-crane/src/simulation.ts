const MAX_PLAUSIBLE_SCORE = 2000;

export type PlushKind = "bear" | "koi" | "star";
export type ClawPhase = "sweeping" | "descending" | "retracting";
export type ClawSimulationStatus = "idle" | "running" | "finished";

export interface PlushItem {
  readonly id: number;
  readonly kind: PlushKind;
  x: number;
  y: number;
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
  const slots: readonly { readonly x: number; readonly y: number; readonly kind: PlushKind }[] = [
    { x: 185, y: 742, kind: "bear" },
    { x: 278, y: 696, kind: "star" },
    { x: 375, y: 736, kind: "koi" },
    { x: 472, y: 698, kind: "bear" },
    { x: 565, y: 742, kind: "star" },
    { x: 325, y: 758, kind: "koi" },
  ];
  state.plushies = slots.map((slot, idx) => ({
    id: state.nextPlushId++,
    kind: slot.kind,
    x: slot.x,
    y: slot.y,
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
  return state;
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

function respawnSinglePlush(state: ClawCraneState): void {
  const x =
    state.config.minX +
    30 +
    nextRandom(state) * (state.config.maxX - state.config.minX - 60);
  const y = 694 + nextRandom(state) * 62;
  state.plushies.push({
    id: state.nextPlushId++,
    kind: pickPlushKind(state),
    x,
    y,
    radius: 56,
    bobPhase: nextRandom(state) * Math.PI * 2,
  });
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
        respawnSinglePlush(state);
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
