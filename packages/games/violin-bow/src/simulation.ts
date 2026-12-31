export type ViolinLaneIndex = 0 | 1 | 2 | 3;
export type ViolinJudgeKind = "perfect" | "good" | "miss";

export interface ViolinNote {
  id: number;
  lane: ViolinLaneIndex;
  y: number;
  holdLength: number;
  hit: boolean;
  holding: boolean;
  holdCompleted: boolean;
  missed: boolean;
  sustainProgress: number;
}

export interface ViolinRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ViolinBowState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  sustainCount: number;
  missCount: number;
  elapsedSec: number;
  durationSec: number;
  bridgeY: number;
  scrollSpeed: number;
  notes: ViolinNote[];
  nextNoteId: number;
  spawnTimer: number;
  chartCursor: number;
  heldLanes: [boolean, boolean, boolean, boolean];
  laneFlashTimers: [number, number, number, number];
  stringShimmerTimers: [number, number, number, number];
  bridgeGlowTimer: number;
  bowPhase: number;
  judgeText: string;
  judgeColor: string;
  judgeTimer: number;
  ripples: ViolinRipple[];
}

export interface ViolinStrikeResult {
  readonly judge: ViolinJudgeKind;
  readonly scoreDelta: number;
  readonly multiplier: number;
  readonly startedHold: boolean;
}

export interface ViolinStepResult {
  readonly missedCount: number;
  readonly sustainScoreDelta: number;
  readonly sustainCompletedLanes: readonly ViolinLaneIndex[];
  readonly ended: boolean;
}

export const VIOLIN_LANE_CENTERS: readonly [number, number, number, number] = [135, 295, 455, 615];
export const VIOLIN_LANE_KEYS: readonly [string, string, string, string] = ["D", "F", "J", "K"];
export const VIOLIN_STRING_NAMES: readonly [string, string, string, string] = ["G", "D", "A", "E"];
export const VIOLIN_STRING_FREQS_HZ: readonly [number, number, number, number] = [
  196.0,
  293.66,
  440.0,
  659.25,
];
export const VIOLIN_BRIDGE_Y = 720;
export const VIOLIN_PERFECT_WINDOW = 44;
export const VIOLIN_GOOD_WINDOW = 98;
export const VIOLIN_PERFECT_POINTS = 20;
export const VIOLIN_GOOD_POINTS = 10;
export const VIOLIN_SUSTAIN_BONUS = 15;

const MAX_SCORE = 2000;
const SPAWN_START_Y = 128;

const SYMPHONY_CHART: readonly {
  readonly lane: ViolinLaneIndex;
  readonly gapSec: number;
  readonly holdLength: number;
}[] = [
  { lane: 0, gapSec: 0.48, holdLength: 0 },
  { lane: 1, gapSec: 0.46, holdLength: 0 },
  { lane: 2, gapSec: 0.62, holdLength: 130 },
  { lane: 3, gapSec: 0.46, holdLength: 0 },
  { lane: 2, gapSec: 0.42, holdLength: 0 },
  { lane: 1, gapSec: 0.62, holdLength: 120 },
  { lane: 0, gapSec: 0.44, holdLength: 0 },
  { lane: 2, gapSec: 0.44, holdLength: 0 },
  { lane: 3, gapSec: 0.66, holdLength: 140 },
  { lane: 1, gapSec: 0.44, holdLength: 0 },
  { lane: 0, gapSec: 0.42, holdLength: 0 },
  { lane: 2, gapSec: 0.42, holdLength: 0 },
  { lane: 3, gapSec: 0.44, holdLength: 0 },
  { lane: 1, gapSec: 0.62, holdLength: 125 },
  { lane: 0, gapSec: 0.44, holdLength: 0 },
  { lane: 3, gapSec: 0.48, holdLength: 0 },
];

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function getViolinComboMultiplier(combo: number): number {
  if (combo >= 10) return 3;
  if (combo >= 5) return 2;
  return 1;
}

export function mapLogicalXToViolinLane(lx: number): ViolinLaneIndex {
  if (lx < 215) return 0;
  if (lx < 375) return 1;
  if (lx < 535) return 2;
  return 3;
}

export function createViolinBowState(durationSec = 35): ViolinBowState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    goodCount: 0,
    sustainCount: 0,
    missCount: 0,
    elapsedSec: 0,
    durationSec,
    bridgeY: VIOLIN_BRIDGE_Y,
    scrollSpeed: 375,
    notes: [],
    nextNoteId: 1,
    spawnTimer: 0.14,
    chartCursor: 0,
    heldLanes: [false, false, false, false],
    laneFlashTimers: [0, 0, 0, 0],
    stringShimmerTimers: [0, 0, 0, 0],
    bridgeGlowTimer: 0,
    bowPhase: 0,
    judgeText: "",
    judgeColor: "#FDE047",
    judgeTimer: 0,
    ripples: [],
  };
}

export function startViolinBow(state: ViolinBowState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectCount = 0;
  state.goodCount = 0;
  state.sustainCount = 0;
  state.missCount = 0;
  state.elapsedSec = 0;
  state.scrollSpeed = 375;
  state.notes = [];
  state.nextNoteId = 1;
  state.spawnTimer = 0.1;
  state.chartCursor = 0;
  state.heldLanes = [false, false, false, false];
  state.laneFlashTimers = [0, 0, 0, 0];
  state.stringShimmerTimers = [0, 0, 0, 0];
  state.bridgeGlowTimer = 0;
  state.bowPhase = 0;
  state.judgeText = "";
  state.judgeTimer = 0;
  state.ripples = [];
}

export function spawnViolinNote(
  state: ViolinBowState,
  lane: ViolinLaneIndex,
  y = SPAWN_START_Y,
  holdLength = 0,
): ViolinNote {
  const note: ViolinNote = {
    id: state.nextNoteId++,
    lane,
    y,
    holdLength: Math.max(0, holdLength),
    hit: false,
    holding: false,
    holdCompleted: false,
    missed: false,
    sustainProgress: 0,
  };
  state.notes.push(note);
  return note;
}

function pushRipple(
  state: ViolinBowState,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
): void {
  state.ripples.push({
    x,
    y,
    radius: 20,
    maxRadius,
    color,
    life: 0.36,
    maxLife: 0.36,
  });
}

export function pressViolinLane(
  state: ViolinBowState,
  lane: ViolinLaneIndex,
): ViolinStrikeResult {
  if (state.phase !== "playing") {
    return { judge: "miss", scoreDelta: 0, multiplier: 1, startedHold: false };
  }

  state.heldLanes[lane] = true;
  state.laneFlashTimers[lane] = 0.22;
  state.stringShimmerTimers[lane] = 0.3;
  const laneX = VIOLIN_LANE_CENTERS[lane];

  let candidate: ViolinNote | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const note of state.notes) {
    if (note.hit || note.missed || note.lane !== lane) continue;
    const dist = Math.abs(note.y - state.bridgeY);
    if (dist <= VIOLIN_GOOD_WINDOW && dist < bestDist) {
      bestDist = dist;
      candidate = note;
    }
  }

  if (!candidate) {
    state.combo = 0;
    state.missCount += 1;
    state.judgeText = "MISS 断弦";
    state.judgeColor = "#FB7185";
    state.judgeTimer = 0.46;
    pushRipple(state, laneX, state.bridgeY, 72, "#FB7185");
    return { judge: "miss", scoreDelta: 0, multiplier: 1, startedHold: false };
  }

  candidate.hit = true;
  const startedHold = candidate.holdLength > 0;
  if (startedHold) {
    candidate.holding = true;
  }

  state.bridgeGlowTimer = 0.26;
  state.combo += 1;
  if (state.combo > state.maxCombo) state.maxCombo = state.combo;
  const multiplier = getViolinComboMultiplier(state.combo);

  if (bestDist <= VIOLIN_PERFECT_WINDOW) {
    state.perfectCount += 1;
    const points = VIOLIN_PERFECT_POINTS * multiplier;
    const nextScore = clampScore(state.score + points);
    const delta = nextScore - state.score;
    state.score = nextScore;
    state.judgeText =
      multiplier > 1 ? `PERFECT ×${multiplier} +${delta}` : `PERFECT +${delta}`;
    state.judgeColor = "#FDE047";
    state.judgeTimer = 0.52;
    pushRipple(state, laneX, state.bridgeY, 128, "#FDE047");
    return { judge: "perfect", scoreDelta: delta, multiplier, startedHold };
  }

  state.goodCount += 1;
  const points = VIOLIN_GOOD_POINTS * multiplier;
  const nextScore = clampScore(state.score + points);
  const delta = nextScore - state.score;
  state.score = nextScore;
  state.judgeText = multiplier > 1 ? `GOOD ×${multiplier} +${delta}` : `GOOD +${delta}`;
  state.judgeColor = "#38BDF8";
  state.judgeTimer = 0.48;
  pushRipple(state, laneX, state.bridgeY, 98, "#38BDF8");
  return { judge: "good", scoreDelta: delta, multiplier, startedHold };
}

export function releaseViolinLane(state: ViolinBowState, lane: ViolinLaneIndex): void {
  state.heldLanes[lane] = false;
  for (const note of state.notes) {
    if (note.lane === lane && note.holding) {
      note.holding = false;
    }
  }
}

export function releaseAllViolinLanes(state: ViolinBowState): void {
  for (let i = 0; i < 4; i += 1) {
    releaseViolinLane(state, i as ViolinLaneIndex);
  }
}

export function stepViolinBow(state: ViolinBowState, dt: number): ViolinStepResult {
  if (state.phase !== "playing" || !Number.isFinite(dt) || dt <= 0) {
    return { missedCount: 0, sustainScoreDelta: 0, sustainCompletedLanes: [], ended: false };
  }

  state.elapsedSec += dt;
  const anyHeld = state.heldLanes.some(Boolean);
  state.bowPhase += dt * (anyHeld ? 6.5 : 2.2);

  for (let i = 0; i < 4; i += 1) {
    const idx = i as ViolinLaneIndex;
    state.laneFlashTimers[idx] = Math.max(0, state.laneFlashTimers[idx] - dt);
    state.stringShimmerTimers[idx] = Math.max(
      state.heldLanes[idx] ? 0.2 : 0,
      state.stringShimmerTimers[idx] - dt,
    );
  }
  state.bridgeGlowTimer = Math.max(0, state.bridgeGlowTimer - dt);
  state.judgeTimer = Math.max(0, state.judgeTimer - dt);

  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.scrollSpeed = 375 + progress * 105;

  if (state.elapsedSec < state.durationSec - 1.2) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const entry = SYMPHONY_CHART[state.chartCursor % SYMPHONY_CHART.length] ?? SYMPHONY_CHART[0]!;
      state.chartCursor += 1;
      spawnViolinNote(state, entry.lane, SPAWN_START_Y, entry.holdLength);
      const tempoScale = Math.max(0.76, 1 - progress * 0.22);
      state.spawnTimer = entry.gapSec * tempoScale;
    }
  }

  let missedCount = 0;
  let sustainScoreDelta = 0;
  const sustainCompletedLanes: ViolinLaneIndex[] = [];

  for (const note of state.notes) {
    if (note.holdCompleted) continue;

    if (note.holding) {
      if (!state.heldLanes[note.lane]) {
        note.holding = false;
        continue;
      }
      note.y += state.scrollSpeed * dt;
      const tailY = note.y - note.holdLength;
      note.sustainProgress = Math.min(
        1,
        Math.max(0, (note.y - state.bridgeY) / Math.max(1, note.holdLength)),
      );
      state.bridgeGlowTimer = Math.max(state.bridgeGlowTimer, 0.14);

      if (tailY >= state.bridgeY - 12) {
        note.holding = false;
        note.holdCompleted = true;
        state.sustainCount += 1;
        const mult = getViolinComboMultiplier(state.combo);
        const nextScore = clampScore(state.score + VIOLIN_SUSTAIN_BONUS * mult);
        const applied = nextScore - state.score;
        state.score = nextScore;
        sustainScoreDelta += applied;
        sustainCompletedLanes.push(note.lane);
        state.judgeText = `长弓华彩 +${applied}`;
        state.judgeColor = "#FDE047";
        state.judgeTimer = 0.5;
        pushRipple(state, VIOLIN_LANE_CENTERS[note.lane], state.bridgeY, 134, "#FDE047");
      }
      continue;
    }

    if (note.hit) continue;

    note.y += state.scrollSpeed * dt;
    if (!note.missed && note.y > state.bridgeY + VIOLIN_GOOD_WINDOW) {
      note.missed = true;
      missedCount += 1;
      state.missCount += 1;
      state.combo = 0;
      state.judgeText = "MISS 漏音";
      state.judgeColor = "#FB7185";
      state.judgeTimer = 0.46;
    }
  }

  state.notes = state.notes.filter((n) => {
    if (n.holdCompleted) return false;
    if (n.hit && !n.holding) return false;
    return n.y - n.holdLength < 930;
  });

  state.ripples = state.ripples.filter((r) => {
    r.life -= dt;
    const t = 1 - Math.max(0, r.life) / r.maxLife;
    r.radius = 20 + (r.maxRadius - 20) * t;
    return r.life > 0;
  });

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    releaseAllViolinLanes(state);
    return { missedCount, sustainScoreDelta, sustainCompletedLanes, ended: true };
  }

  return { missedCount, sustainScoreDelta, sustainCompletedLanes, ended: false };
}
