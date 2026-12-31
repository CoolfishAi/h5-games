export type DjLaneIndex = 0 | 1 | 2;
export type DjJudgeKind = "perfect" | "good" | "miss";

export interface DjBeatNote {
  id: number;
  lane: DjLaneIndex;
  y: number;
  hit: boolean;
  missed: boolean;
}

export interface DjHitFlash {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface DjScratchState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  elapsedSec: number;
  durationSec: number;
  judgeY: number;
  scrollSpeed: number;
  notes: DjBeatNote[];
  nextNoteId: number;
  spawnTimer: number;
  patternCursor: number;
  laneFlashTimers: [number, number, number];
  laserPulseTimer: number;
  spectrumEnergy: number;
  judgeText: string;
  judgeColor: string;
  judgeTimer: number;
  flashes: DjHitFlash[];
}

export interface DjStrikeResult {
  readonly judge: DjJudgeKind;
  readonly scoreDelta: number;
}

export interface DjStepResult {
  readonly missedCount: number;
  readonly ended: boolean;
}

export const DJ_LANE_CENTERS: readonly [number, number, number] = [185, 375, 565];
export const DJ_LANE_LABELS: readonly [string, string, string] = ["BASS", "SYNTH", "DROP"];
export const DJ_JUDGE_Y = 720;
export const DJ_PERFECT_WINDOW = 44;
export const DJ_GOOD_WINDOW = 96;
export const DJ_PERFECT_BASE = 25;
export const DJ_GOOD_POINTS = 12;

const MAX_SCORE = 2000;
const SPAWN_START_Y = 120;

const CLUB_CHART: readonly { readonly lane: DjLaneIndex; readonly gapSec: number }[] = [
  { lane: 0, gapSec: 0.46 },
  { lane: 1, gapSec: 0.46 },
  { lane: 2, gapSec: 0.5 },
  { lane: 1, gapSec: 0.42 },
  { lane: 0, gapSec: 0.42 },
  { lane: 2, gapSec: 0.48 },
  { lane: 2, gapSec: 0.38 },
  { lane: 1, gapSec: 0.38 },
  { lane: 0, gapSec: 0.46 },
  { lane: 1, gapSec: 0.4 },
  { lane: 2, gapSec: 0.4 },
  { lane: 0, gapSec: 0.46 },
  { lane: 2, gapSec: 0.42 },
  { lane: 1, gapSec: 0.48 },
];

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function createDjScratchState(durationSec = 30): DjScratchState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    goodCount: 0,
    elapsedSec: 0,
    durationSec,
    judgeY: DJ_JUDGE_Y,
    scrollSpeed: 390,
    notes: [],
    nextNoteId: 1,
    spawnTimer: 0.14,
    patternCursor: 0,
    laneFlashTimers: [0, 0, 0],
    laserPulseTimer: 0,
    spectrumEnergy: 0.35,
    judgeText: "",
    judgeColor: "#22D3EE",
    judgeTimer: 0,
    flashes: [],
  };
}

export function startDjScratch(state: DjScratchState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectCount = 0;
  state.goodCount = 0;
  state.elapsedSec = 0;
  state.scrollSpeed = 390;
  state.notes = [];
  state.nextNoteId = 1;
  state.spawnTimer = 0.08;
  state.patternCursor = 0;
  state.laneFlashTimers = [0, 0, 0];
  state.laserPulseTimer = 0;
  state.spectrumEnergy = 0.45;
  state.judgeText = "";
  state.judgeTimer = 0;
  state.flashes = [];
}

export function spawnDjNote(
  state: DjScratchState,
  lane: DjLaneIndex,
  y = SPAWN_START_Y,
): DjBeatNote {
  const note: DjBeatNote = {
    id: state.nextNoteId++,
    lane,
    y,
    hit: false,
    missed: false,
  };
  state.notes.push(note);
  return note;
}

function pushFlash(
  state: DjScratchState,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
): void {
  state.flashes.push({
    x,
    y,
    radius: 22,
    maxRadius,
    color,
    life: 0.32,
    maxLife: 0.32,
  });
}

export function tapDjLane(state: DjScratchState, lane: DjLaneIndex): DjStrikeResult {
  if (state.phase !== "playing") {
    return { judge: "miss", scoreDelta: 0 };
  }

  state.laneFlashTimers[lane] = 0.18;
  const laneX = DJ_LANE_CENTERS[lane];

  let candidate: DjBeatNote | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const note of state.notes) {
    if (note.hit || note.missed || note.lane !== lane) continue;
    const dist = Math.abs(note.y - state.judgeY);
    if (dist <= DJ_GOOD_WINDOW && dist < bestDist) {
      bestDist = dist;
      candidate = note;
    }
  }

  if (!candidate) {
    state.combo = 0;
    state.judgeText = "MISS 空拍";
    state.judgeColor = "#FB7185";
    state.judgeTimer = 0.45;
    pushFlash(state, laneX, state.judgeY, 76, "#FB7185");
    return { judge: "miss", scoreDelta: 0 };
  }

  candidate.hit = true;
  state.laserPulseTimer = 0.22;
  state.spectrumEnergy = 1;
  state.combo += 1;
  if (state.combo > state.maxCombo) state.maxCombo = state.combo;

  if (bestDist <= DJ_PERFECT_WINDOW) {
    state.perfectCount += 1;
    const points = DJ_PERFECT_BASE + Math.min(20, state.combo);
    const nextScore = clampScore(state.score + points);
    const delta = nextScore - state.score;
    state.score = nextScore;
    state.judgeText = `PERFECT +${delta}`;
    state.judgeColor = "#22D3EE";
    state.judgeTimer = 0.5;
    pushFlash(state, laneX, state.judgeY, 118, "#22D3EE");
    return { judge: "perfect", scoreDelta: delta };
  }

  state.goodCount += 1;
  const nextScore = clampScore(state.score + DJ_GOOD_POINTS);
  const delta = nextScore - state.score;
  state.score = nextScore;
  state.judgeText = `GOOD +${delta}`;
  state.judgeColor = "#FACC15";
  state.judgeTimer = 0.46;
  pushFlash(state, laneX, state.judgeY, 94, "#FACC15");
  return { judge: "good", scoreDelta: delta };
}

export function stepDjScratch(state: DjScratchState, dt: number): DjStepResult {
  if (state.phase !== "playing") {
    return { missedCount: 0, ended: false };
  }

  state.elapsedSec += dt;
  state.laneFlashTimers[0] = Math.max(0, state.laneFlashTimers[0] - dt);
  state.laneFlashTimers[1] = Math.max(0, state.laneFlashTimers[1] - dt);
  state.laneFlashTimers[2] = Math.max(0, state.laneFlashTimers[2] - dt);
  state.laserPulseTimer = Math.max(0, state.laserPulseTimer - dt);
  state.judgeTimer = Math.max(0, state.judgeTimer - dt);
  state.spectrumEnergy = Math.max(0.32, state.spectrumEnergy - dt * 1.8);

  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.scrollSpeed = 390 + progress * 105;

  if (state.elapsedSec < state.durationSec - 1.1) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const entry = CLUB_CHART[state.patternCursor % CLUB_CHART.length] ?? CLUB_CHART[0]!;
      state.patternCursor += 1;
      spawnDjNote(state, entry.lane, SPAWN_START_Y);
      const tempoScale = Math.max(0.76, 1 - progress * 0.22);
      state.spawnTimer = entry.gapSec * tempoScale;
    }
  }

  let missedCount = 0;
  for (const note of state.notes) {
    if (note.hit) continue;
    note.y += state.scrollSpeed * dt;
    if (!note.missed && note.y > state.judgeY + DJ_GOOD_WINDOW) {
      note.missed = true;
      missedCount += 1;
      state.combo = 0;
      state.judgeText = "MISS 漏拍";
      state.judgeColor = "#FB7185";
      state.judgeTimer = 0.45;
    }
  }

  state.notes = state.notes.filter((n) => !n.hit && n.y < 920);

  state.flashes = state.flashes.filter((fl) => {
    fl.life -= dt;
    const t = 1 - Math.max(0, fl.life) / fl.maxLife;
    fl.radius = 22 + (fl.maxRadius - 22) * t;
    return fl.life > 0;
  });

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { missedCount, ended: true };
  }

  return { missedCount, ended: false };
}
