export type DrumNoteKind = "don" | "ka";
export type DrumJudgeKind = "perfect" | "good" | "wrong" | "miss" | "empty";

export interface DrumNote {
  id: number;
  kind: DrumNoteKind;
  x: number;
  hit: boolean;
  missed: boolean;
}

export interface DrumShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface RhythmDrumState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  elapsedSec: number;
  durationSec: number;
  hitX: number;
  laneY: number;
  scrollSpeed: number;
  notes: DrumNote[];
  nextNoteId: number;
  spawnTimer: number;
  patternCursor: number;
  leftFlashTimer: number;
  rightFlashTimer: number;
  ringPulseTimer: number;
  judgeText: string;
  judgeColor: string;
  judgeTimer: number;
  shockwaves: DrumShockwave[];
}

export interface DrumStrikeResult {
  readonly judge: DrumJudgeKind;
  readonly scoreDelta: number;
}

export interface DrumStepResult {
  readonly scoreDelta: number;
  readonly missedCount: number;
  readonly ended: boolean;
}

export const DRUM_HIT_X = 170;
export const DRUM_LANE_Y = 290;
export const PERFECT_WINDOW = 38;
export const GOOD_WINDOW = 86;
const MAX_SCORE = 2000;

const BEAT_SEQUENCE: readonly { readonly kind: DrumNoteKind; readonly gapSec: number }[] = [
  { kind: "don", gapSec: 0.48 },
  { kind: "don", gapSec: 0.48 },
  { kind: "ka", gapSec: 0.56 },
  { kind: "don", gapSec: 0.44 },
  { kind: "ka", gapSec: 0.44 },
  { kind: "don", gapSec: 0.56 },
  { kind: "ka", gapSec: 0.42 },
  { kind: "ka", gapSec: 0.42 },
  { kind: "don", gapSec: 0.56 },
  { kind: "don", gapSec: 0.4 },
  { kind: "ka", gapSec: 0.4 },
  { kind: "don", gapSec: 0.42 },
  { kind: "ka", gapSec: 0.54 },
  { kind: "don", gapSec: 0.46 },
];

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function createRhythmDrumState(durationSec = 30): RhythmDrumState {
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    goodCount: 0,
    elapsedSec: 0,
    durationSec,
    hitX: DRUM_HIT_X,
    laneY: DRUM_LANE_Y,
    scrollSpeed: 375,
    notes: [],
    nextNoteId: 1,
    spawnTimer: 0.15,
    patternCursor: 0,
    leftFlashTimer: 0,
    rightFlashTimer: 0,
    ringPulseTimer: 0,
    judgeText: "",
    judgeColor: "#FACC15",
    judgeTimer: 0,
    shockwaves: [],
  };
}

export function startRhythmDrum(state: RhythmDrumState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectCount = 0;
  state.goodCount = 0;
  state.elapsedSec = 0;
  state.scrollSpeed = 375;
  state.notes = [];
  state.nextNoteId = 1;
  state.spawnTimer = 0.08;
  state.patternCursor = 0;
  state.leftFlashTimer = 0;
  state.rightFlashTimer = 0;
  state.ringPulseTimer = 0;
  state.judgeText = "";
  state.judgeTimer = 0;
  state.shockwaves = [];
}

export function spawnDrumNote(
  state: RhythmDrumState,
  kind: DrumNoteKind,
  x = 795,
): DrumNote {
  const note: DrumNote = {
    id: state.nextNoteId++,
    kind,
    x,
    hit: false,
    missed: false,
  };
  state.notes.push(note);
  return note;
}

function addShockwave(
  state: RhythmDrumState,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
): void {
  state.shockwaves.push({
    x,
    y,
    radius: 26,
    maxRadius,
    color,
    life: 0.34,
    maxLife: 0.34,
  });
}

export function strikeDrum(
  state: RhythmDrumState,
  kind: DrumNoteKind,
): DrumStrikeResult {
  if (state.phase !== "playing") {
    return { judge: "empty", scoreDelta: 0 };
  }

  if (kind === "don") {
    state.leftFlashTimer = 0.16;
    addShockwave(state, 245, 650, 140, "#F43F5E");
  } else {
    state.rightFlashTimer = 0.16;
    addShockwave(state, 505, 650, 140, "#38BDF8");
  }

  let candidate: DrumNote | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const note of state.notes) {
    if (note.hit || note.missed) continue;
    const dist = Math.abs(note.x - state.hitX);
    if (dist <= GOOD_WINDOW && dist < bestDist) {
      bestDist = dist;
      candidate = note;
    }
  }

  if (!candidate) {
    return { judge: "empty", scoreDelta: 0 };
  }

  if (candidate.kind !== kind) {
    candidate.missed = true;
    state.combo = 0;
    state.judgeText = "敲错颜色!";
    state.judgeColor = "#FB7185";
    state.judgeTimer = 0.52;
    addShockwave(state, state.hitX, state.laneY, 85, "#FB7185");
    return { judge: "wrong", scoreDelta: 0 };
  }

  candidate.hit = true;
  state.ringPulseTimer = 0.2;
  state.combo += 1;
  if (state.combo > state.maxCombo) state.maxCombo = state.combo;

  if (bestDist <= PERFECT_WINDOW) {
    state.perfectCount += 1;
    const points = 25 + Math.min(20, state.combo);
    const nextScore = clampScore(state.score + points);
    const delta = nextScore - state.score;
    state.score = nextScore;
    state.judgeText = `良 PERFECT +${delta}`;
    state.judgeColor = "#FACC15";
    state.judgeTimer = 0.52;
    addShockwave(state, state.hitX, state.laneY, 118, "#FACC15");
    return { judge: "perfect", scoreDelta: delta };
  }

  state.goodCount += 1;
  const nextScore = clampScore(state.score + 12);
  const delta = nextScore - state.score;
  state.score = nextScore;
  state.judgeText = `可 GOOD +${delta}`;
  state.judgeColor = "#38BDF8";
  state.judgeTimer = 0.48;
  addShockwave(state, state.hitX, state.laneY, 96, "#38BDF8");
  return { judge: "good", scoreDelta: delta };
}

export function stepRhythmDrum(state: RhythmDrumState, dt: number): DrumStepResult {
  if (state.phase !== "playing") {
    return { scoreDelta: 0, missedCount: 0, ended: false };
  }

  state.elapsedSec += dt;
  state.leftFlashTimer = Math.max(0, state.leftFlashTimer - dt);
  state.rightFlashTimer = Math.max(0, state.rightFlashTimer - dt);
  state.ringPulseTimer = Math.max(0, state.ringPulseTimer - dt);
  state.judgeTimer = Math.max(0, state.judgeTimer - dt);

  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  state.scrollSpeed = 375 + progress * 95;

  // Spawn rhythmic beats until last 1.2s of track
  if (state.elapsedSec < state.durationSec - 1.1) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const entry = BEAT_SEQUENCE[state.patternCursor % BEAT_SEQUENCE.length] ?? BEAT_SEQUENCE[0]!;
      state.patternCursor += 1;
      spawnDrumNote(state, entry.kind, 795);
      const tempoScale = Math.max(0.76, 1 - progress * 0.22);
      state.spawnTimer = entry.gapSec * tempoScale;
    }
  }

  let missedCount = 0;
  for (const note of state.notes) {
    if (note.hit) continue;
    note.x -= state.scrollSpeed * dt;
    if (!note.missed && note.x < state.hitX - GOOD_WINDOW) {
      note.missed = true;
      missedCount += 1;
      state.combo = 0;
      state.judgeText = "漏拍 MISS";
      state.judgeColor = "#FDA4AF";
      state.judgeTimer = 0.45;
    }
  }

  state.notes = state.notes.filter((note) => !note.hit && note.x > -70);

  state.shockwaves = state.shockwaves.filter((sw) => {
    sw.life -= dt;
    const t = 1 - Math.max(0, sw.life) / sw.maxLife;
    sw.radius = 26 + (sw.maxRadius - 26) * t;
    return sw.life > 0;
  });

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { scoreDelta: 0, missedCount, ended: true };
  }

  return { scoreDelta: 0, missedCount, ended: false };
}
