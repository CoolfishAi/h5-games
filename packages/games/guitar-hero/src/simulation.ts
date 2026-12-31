export type GuitarLaneIndex = 0 | 1 | 2 | 3;
export type GuitarJudgeKind = "perfect" | "great" | "miss";

export interface GuitarNote {
  id: number;
  lane: GuitarLaneIndex;
  y: number;
  hit: boolean;
  missed: boolean;
}

export interface GuitarShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface GuitarHeroState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  greatCount: number;
  missCount: number;
  elapsedSec: number;
  durationSec: number;
  judgeY: number;
  scrollSpeed: number;
  notes: GuitarNote[];
  nextNoteId: number;
  spawnTimer: number;
  chartCursor: number;
  laneFlashTimers: [number, number, number, number];
  stringVibeTimers: [number, number, number, number];
  fretGlowTimer: number;
  judgeText: string;
  judgeColor: string;
  judgeTimer: number;
  shockwaves: GuitarShockwave[];
}

export interface GuitarStrikeResult {
  readonly judge: GuitarJudgeKind;
  readonly scoreDelta: number;
  readonly multiplier: number;
}

export interface GuitarStepResult {
  readonly missedCount: number;
  readonly ended: boolean;
}

export const GUITAR_LANE_CENTERS: readonly [number, number, number, number] = [135, 295, 455, 615];
export const GUITAR_LANE_KEYS: readonly [string, string, string, string] = ["D", "F", "J", "K"];
export const GUITAR_STRING_NAMES: readonly [string, string, string, string] = ["E", "A", "D", "G"];
export const GUITAR_JUDGE_Y = 720;
export const GUITAR_PERFECT_WINDOW = 44;
export const GUITAR_GREAT_WINDOW = 96;
export const GUITAR_PERFECT_POINTS = 20;
export const GUITAR_GREAT_POINTS = 10;

const MAX_SCORE = 2000;
const SPAWN_START_Y = 126;

const ROCK_CHART: readonly { readonly lane: GuitarLaneIndex; readonly gapSec: number }[] = [
  { lane: 0, gapSec: 0.44 },
  { lane: 1, gapSec: 0.42 },
  { lane: 2, gapSec: 0.44 },
  { lane: 3, gapSec: 0.46 },
  { lane: 2, gapSec: 0.38 },
  { lane: 1, gapSec: 0.38 },
  { lane: 0, gapSec: 0.44 },
  { lane: 2, gapSec: 0.4 },
  { lane: 3, gapSec: 0.4 },
  { lane: 1, gapSec: 0.42 },
  { lane: 0, gapSec: 0.38 },
  { lane: 3, gapSec: 0.44 },
  { lane: 2, gapSec: 0.38 },
  { lane: 1, gapSec: 0.42 },
  { lane: 3, gapSec: 0.42 },
  { lane: 0, gapSec: 0.46 },
];

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function getGuitarComboMultiplier(combo: number): number {
  if (combo >= 10) return 3;
  if (combo >= 5) return 2;
  return 1;
}

export function mapLogicalXToGuitarLane(lx: number): GuitarLaneIndex {
  if (lx < 215) return 0;
  if (lx < 375) return 1;
  if (lx < 535) return 2;
  return 3;
}

export function createGuitarHeroState(durationSec = 30): GuitarHeroState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    greatCount: 0,
    missCount: 0,
    elapsedSec: 0,
    durationSec,
    judgeY: GUITAR_JUDGE_Y,
    scrollSpeed: 400,
    notes: [],
    nextNoteId: 1,
    spawnTimer: 0.12,
    chartCursor: 0,
    laneFlashTimers: [0, 0, 0, 0],
    stringVibeTimers: [0, 0, 0, 0],
    fretGlowTimer: 0,
    judgeText: "",
    judgeColor: "#22D3EE",
    judgeTimer: 0,
    shockwaves: [],
  };
}

export function startGuitarHero(state: GuitarHeroState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectCount = 0;
  state.greatCount = 0;
  state.missCount = 0;
  state.elapsedSec = 0;
  state.scrollSpeed = 400;
  state.notes = [];
  state.nextNoteId = 1;
  state.spawnTimer = 0.08;
  state.chartCursor = 0;
  state.laneFlashTimers = [0, 0, 0, 0];
  state.stringVibeTimers = [0, 0, 0, 0];
  state.fretGlowTimer = 0;
  state.judgeText = "";
  state.judgeTimer = 0;
  state.shockwaves = [];
}

export function spawnGuitarNote(
  state: GuitarHeroState,
  lane: GuitarLaneIndex,
  y = SPAWN_START_Y,
): GuitarNote {
  const note: GuitarNote = {
    id: state.nextNoteId++,
    lane,
    y,
    hit: false,
    missed: false,
  };
  state.notes.push(note);
  return note;
}

function pushShockwave(
  state: GuitarHeroState,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
): void {
  state.shockwaves.push({
    x,
    y,
    radius: 20,
    maxRadius,
    color,
    life: 0.34,
    maxLife: 0.34,
  });
}

export function strumGuitarLane(
  state: GuitarHeroState,
  lane: GuitarLaneIndex,
): GuitarStrikeResult {
  if (state.phase !== "playing") {
    return { judge: "miss", scoreDelta: 0, multiplier: 1 };
  }

  state.laneFlashTimers[lane] = 0.2;
  state.stringVibeTimers[lane] = 0.28;
  const laneX = GUITAR_LANE_CENTERS[lane];

  let candidate: GuitarNote | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const note of state.notes) {
    if (note.hit || note.missed || note.lane !== lane) continue;
    const dist = Math.abs(note.y - state.judgeY);
    if (dist <= GUITAR_GREAT_WINDOW && dist < bestDist) {
      bestDist = dist;
      candidate = note;
    }
  }

  if (!candidate) {
    state.combo = 0;
    state.missCount += 1;
    state.judgeText = "MISS 走音";
    state.judgeColor = "#FB7185";
    state.judgeTimer = 0.46;
    pushShockwave(state, laneX, state.judgeY, 74, "#FB7185");
    return { judge: "miss", scoreDelta: 0, multiplier: 1 };
  }

  candidate.hit = true;
  state.fretGlowTimer = 0.24;
  state.combo += 1;
  if (state.combo > state.maxCombo) state.maxCombo = state.combo;
  const multiplier = getGuitarComboMultiplier(state.combo);

  if (bestDist <= GUITAR_PERFECT_WINDOW) {
    state.perfectCount += 1;
    const points = GUITAR_PERFECT_POINTS * multiplier;
    const nextScore = clampScore(state.score + points);
    const delta = nextScore - state.score;
    state.score = nextScore;
    state.judgeText =
      multiplier > 1 ? `PERFECT ×${multiplier} +${delta}` : `PERFECT +${delta}`;
    state.judgeColor = "#22D3EE";
    state.judgeTimer = 0.52;
    pushShockwave(state, laneX, state.judgeY, 124, "#22D3EE");
    return { judge: "perfect", scoreDelta: delta, multiplier };
  }

  state.greatCount += 1;
  const points = GUITAR_GREAT_POINTS * multiplier;
  const nextScore = clampScore(state.score + points);
  const delta = nextScore - state.score;
  state.score = nextScore;
  state.judgeText = multiplier > 1 ? `GREAT ×${multiplier} +${delta}` : `GREAT +${delta}`;
  state.judgeColor = "#FACC15";
  state.judgeTimer = 0.48;
  pushShockwave(state, laneX, state.judgeY, 98, "#FACC15");
  return { judge: "great", scoreDelta: delta, multiplier };
}

export function stepGuitarHero(state: GuitarHeroState, dt: number): GuitarStepResult {
  if (state.phase !== "playing" || !Number.isFinite(dt) || dt <= 0) {
    return { missedCount: 0, ended: false };
  }

  state.elapsedSec += dt;
  for (let i = 0; i < 4; i += 1) {
    const idx = i as GuitarLaneIndex;
    state.laneFlashTimers[idx] = Math.max(0, state.laneFlashTimers[idx] - dt);
    state.stringVibeTimers[idx] = Math.max(0, state.stringVibeTimers[idx] - dt);
  }
  state.fretGlowTimer = Math.max(0, state.fretGlowTimer - dt);
  state.judgeTimer = Math.max(0, state.judgeTimer - dt);

  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.scrollSpeed = 400 + progress * 110;

  if (state.elapsedSec < state.durationSec - 1.1) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const entry = ROCK_CHART[state.chartCursor % ROCK_CHART.length] ?? ROCK_CHART[0]!;
      state.chartCursor += 1;
      spawnGuitarNote(state, entry.lane, SPAWN_START_Y);
      const tempoScale = Math.max(0.75, 1 - progress * 0.24);
      state.spawnTimer = entry.gapSec * tempoScale;
    }
  }

  let missedCount = 0;
  for (const note of state.notes) {
    if (note.hit) continue;
    note.y += state.scrollSpeed * dt;
    if (!note.missed && note.y > state.judgeY + GUITAR_GREAT_WINDOW) {
      note.missed = true;
      missedCount += 1;
      state.missCount += 1;
      state.combo = 0;
      state.judgeText = "MISS 漏弦";
      state.judgeColor = "#FB7185";
      state.judgeTimer = 0.46;
    }
  }

  state.notes = state.notes.filter((n) => !n.hit && n.y < 920);

  state.shockwaves = state.shockwaves.filter((sw) => {
    sw.life -= dt;
    const t = 1 - Math.max(0, sw.life) / sw.maxLife;
    sw.radius = 20 + (sw.maxRadius - 20) * t;
    return sw.life > 0;
  });

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { missedCount, ended: true };
  }

  return { missedCount, ended: false };
}
