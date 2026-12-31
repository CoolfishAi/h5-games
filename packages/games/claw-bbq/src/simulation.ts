export type BbqSlotIndex = 0 | 1 | 2 | 3;
export type BbqJudgeKind = "perfect" | "good" | "raw" | "burnt" | "ignored";

export interface BbqSlotRect {
  readonly index: BbqSlotIndex;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly cx: number;
  readonly cy: number;
  readonly keyHint: string;
}

export interface BbqSkewerSlot {
  readonly index: BbqSlotIndex;
  label: string;
  heat: number;
  cookRate: number;
  respawnTimer: number;
  flashTimer: number;
  flashColor: string;
  sizzlePhase: number;
  lastResult: BbqJudgeKind | null;
}

export interface BbqBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface ClawBbqState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  burntCount: number;
  elapsedSec: number;
  durationSec: number;
  slots: [BbqSkewerSlot, BbqSkewerSlot, BbqSkewerSlot, BbqSkewerSlot];
  dishCursor: number;
  bannerText: string;
  bannerColor: string;
  bannerTimer: number;
}

export interface BbqTapResult {
  readonly judge: BbqJudgeKind;
  readonly scoreDelta: number;
  readonly burst: BbqBurstPoint | null;
}

export interface BbqStepResult {
  readonly burntSlots: readonly BbqSlotIndex[];
  readonly bursts: readonly BbqBurstPoint[];
  readonly ended: boolean;
}

export const BBQ_GOOD_LOW = 0.48;
export const BBQ_PERFECT_LOW = 0.62;
export const BBQ_PERFECT_HIGH = 0.84;
export const BBQ_BURNT_THRESHOLD = 0.98;

export const BBQ_PERFECT_BASE = 20;
export const BBQ_GOOD_POINTS = 10;

const MAX_SCORE = 2000;
const RESPAWN_DELAY_SEC = 0.52;

const SKEWER_DISHES = [
  "孜然羊肉串",
  "蜜汁烤鸡翅",
  "香辣掌中宝",
  "炭烤五花肉",
  "秘制烤大虾",
  "椒盐烤鱿鱼",
] as const;

const INITIAL_OFFSETS: readonly [number, number, number, number] = [0.06, 0.24, 0.14, 0.34];
const BASE_COOK_RATES: readonly [number, number, number, number] = [0.175, 0.195, 0.165, 0.205];

export const BBQ_SLOT_RECTS: readonly [BbqSlotRect, BbqSlotRect, BbqSlotRect, BbqSlotRect] = [
  { index: 0, x: 58, y: 184, width: 304, height: 286, cx: 210, cy: 327, keyHint: "1 / A" },
  { index: 1, x: 388, y: 184, width: 304, height: 286, cx: 540, cy: 327, keyHint: "2 / S" },
  { index: 2, x: 58, y: 492, width: 304, height: 286, cx: 210, cy: 635, keyHint: "3 / D" },
  { index: 3, x: 388, y: 492, width: 304, height: 286, cx: 540, cy: 635, keyHint: "4 / F" },
];

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

function makeSlot(index: BbqSlotIndex, dish: string, heat: number, cookRate: number): BbqSkewerSlot {
  return {
    index,
    label: dish,
    heat,
    cookRate,
    respawnTimer: 0,
    flashTimer: 0,
    flashColor: "#FDE047",
    sizzlePhase: index * 1.4,
    lastResult: null,
  };
}

export function createClawBbqState(durationSec = 30): ClawBbqState {
  const slots: [BbqSkewerSlot, BbqSkewerSlot, BbqSkewerSlot, BbqSkewerSlot] = [
    makeSlot(0, SKEWER_DISHES[0], INITIAL_OFFSETS[0], BASE_COOK_RATES[0]),
    makeSlot(1, SKEWER_DISHES[1], INITIAL_OFFSETS[1], BASE_COOK_RATES[1]),
    makeSlot(2, SKEWER_DISHES[2], INITIAL_OFFSETS[2], BASE_COOK_RATES[2]),
    makeSlot(3, SKEWER_DISHES[3], INITIAL_OFFSETS[3], BASE_COOK_RATES[3]),
  ];
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    goodCount: 0,
    burntCount: 0,
    elapsedSec: 0,
    durationSec,
    slots,
    dishCursor: 4,
    bannerText: "观察火候条，金黄区点击起签得分！",
    bannerColor: "#FDE047",
    bannerTimer: 0,
  };
}

export function startClawBbq(state: ClawBbqState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectCount = 0;
  state.goodCount = 0;
  state.burntCount = 0;
  state.elapsedSec = 0;
  state.dishCursor = 4;
  state.bannerText = "炭火正旺！在金黄完美区点击烤串起签！";
  state.bannerColor = "#FDE047";
  state.bannerTimer = 1.2;

  for (let i = 0; i < 4; i += 1) {
    const idx = i as BbqSlotIndex;
    const slot = state.slots[idx];
    slot.label = SKEWER_DISHES[i % SKEWER_DISHES.length] ?? SKEWER_DISHES[0];
    slot.heat = INITIAL_OFFSETS[idx];
    slot.cookRate = BASE_COOK_RATES[idx];
    slot.respawnTimer = 0;
    slot.flashTimer = 0;
    slot.lastResult = null;
  }
}

function respawnSlot(state: ClawBbqState, slot: BbqSkewerSlot): void {
  const dish = SKEWER_DISHES[state.dishCursor % SKEWER_DISHES.length] ?? SKEWER_DISHES[0];
  state.dishCursor += 1;
  const progress = Math.min(1, state.elapsedSec / Math.max(1, state.durationSec));
  const speedScale = 1 + progress * 0.28;
  slot.label = dish;
  slot.heat = 0.04;
  slot.cookRate = BASE_COOK_RATES[slot.index] * speedScale;
  slot.respawnTimer = RESPAWN_DELAY_SEC;
}

export function hitTestBbqSlot(lx: number, ly: number): BbqSlotIndex | null {
  for (const rect of BBQ_SLOT_RECTS) {
    if (lx >= rect.x && lx <= rect.x + rect.width && ly >= rect.y && ly <= rect.y + rect.height) {
      return rect.index;
    }
  }
  return null;
}

export function tapBbqSlot(state: ClawBbqState, index: BbqSlotIndex): BbqTapResult {
  if (state.phase !== "playing") {
    return { judge: "ignored", scoreDelta: 0, burst: null };
  }
  const slot = state.slots[index];
  const rect = BBQ_SLOT_RECTS[index];
  if (slot.respawnTimer > 0) {
    return { judge: "ignored", scoreDelta: 0, burst: null };
  }

  if (slot.heat < BBQ_GOOD_LOW) {
    slot.flashTimer = 0.22;
    slot.flashColor = "#94A3B8";
    slot.lastResult = "raw";
    state.bannerText = `${slot.label} 火候尚生，再烤一会儿！`;
    state.bannerColor = "#E2E8F0";
    state.bannerTimer = 0.6;
    return { judge: "raw", scoreDelta: 0, burst: null };
  }

  if (slot.heat >= BBQ_BURNT_THRESHOLD) {
    state.combo = 0;
    state.burntCount += 1;
    slot.flashTimer = 0.35;
    slot.flashColor = "#EF4444";
    slot.lastResult = "burnt";
    state.bannerText = `${slot.label} 烤焦了！连击中断，换新签`;
    state.bannerColor = "#FB7185";
    state.bannerTimer = 0.85;
    respawnSlot(state, slot);
    return {
      judge: "burnt",
      scoreDelta: 0,
      burst: { x: rect.cx, y: rect.cy, color: "#64748B", major: false },
    };
  }

  const isPerfect = slot.heat >= BBQ_PERFECT_LOW && slot.heat <= BBQ_PERFECT_HIGH;
  state.combo += 1;
  if (state.combo > state.maxCombo) state.maxCombo = state.combo;

  if (isPerfect) {
    state.perfectCount += 1;
    const bonus = Math.min(15, (state.combo - 1) * 3);
    const nextScore = clampScore(state.score + BBQ_PERFECT_BASE + bonus);
    const delta = nextScore - state.score;
    state.score = nextScore;
    slot.flashTimer = 0.34;
    slot.flashColor = "#FDE047";
    slot.lastResult = "perfect";
    state.bannerText = `PERFECT 金黄出炉 +${delta}（${state.combo}连击）`;
    state.bannerColor = "#FDE047";
    state.bannerTimer = 0.85;
    respawnSlot(state, slot);
    return {
      judge: "perfect",
      scoreDelta: delta,
      burst: { x: rect.cx, y: rect.cy, color: "#FDE047", major: true },
    };
  }

  state.goodCount += 1;
  const nextScore = clampScore(state.score + BBQ_GOOD_POINTS);
  const delta = nextScore - state.score;
  state.score = nextScore;
  slot.flashTimer = 0.28;
  slot.flashColor = "#FB923C";
  slot.lastResult = "good";
  state.bannerText = `GOOD 鲜嫩起签 +${delta}`;
  state.bannerColor = "#FDBA74";
  state.bannerTimer = 0.72;
  respawnSlot(state, slot);
  return {
    judge: "good",
    scoreDelta: delta,
    burst: { x: rect.cx, y: rect.cy, color: "#FB923C", major: false },
  };
}

export function stepClawBbq(state: ClawBbqState, dt: number): BbqStepResult {
  if (state.phase !== "playing" || !Number.isFinite(dt) || dt <= 0) {
    return { burntSlots: [], bursts: [], ended: false };
  }

  state.elapsedSec += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  const burntSlots: BbqSlotIndex[] = [];
  const bursts: BbqBurstPoint[] = [];

  for (const slot of state.slots) {
    slot.flashTimer = Math.max(0, slot.flashTimer - dt);
    slot.sizzlePhase += dt * (4 + slot.heat * 6);

    if (slot.respawnTimer > 0) {
      slot.respawnTimer = Math.max(0, slot.respawnTimer - dt);
      continue;
    }

    slot.heat += slot.cookRate * dt;
    if (slot.heat >= 1) {
      state.combo = 0;
      state.burntCount += 1;
      slot.flashTimer = 0.38;
      slot.flashColor = "#EF4444";
      slot.lastResult = "burnt";
      state.bannerText = `${slot.label} 焦糊啦！连击重置，已换新签`;
      state.bannerColor = "#FB7185";
      state.bannerTimer = 0.85;
      burntSlots.push(slot.index);
      const rect = BBQ_SLOT_RECTS[slot.index];
      bursts.push({ x: rect.cx, y: rect.cy, color: "#64748B", major: false });
      respawnSlot(state, slot);
    }
  }

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    return { burntSlots, bursts, ended: true };
  }

  return { burntSlots, bursts, ended: false };
}
