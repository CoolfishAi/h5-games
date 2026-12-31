export type PotteryBandIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type PotteryButtonAction = "up" | "narrow" | "widen" | "down";

export interface PotteryShapeTemplate {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly targetRadii: readonly [number, number, number, number, number, number, number];
}

export interface PotteryButtonRect {
  readonly action: PotteryButtonAction;
  readonly label: string;
  readonly sub: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PotterySculptResult {
  readonly changed: boolean;
  readonly fired: boolean;
  readonly scoreDelta: number;
  readonly accuracy: number;
  readonly firedVaseName: string | null;
}

export interface PotteryStepResult {
  readonly ended: boolean;
}

export interface PotteryWheelState {
  phase: "idle" | "playing" | "ended";
  score: number;
  combo: number;
  vasesFired: number;
  elapsedSec: number;
  durationSec: number;
  wheelAngle: number;
  shapeIndex: number;
  radii: [number, number, number, number, number, number, number];
  accuracy: number;
  activeBand: PotteryBandIndex;
  isDragging: boolean;
  activePointerId: number | null;
  firingFlashTimer: number;
  bannerText: string;
  bannerTimer: number;
}

export const POTTERY_CENTER_X = 375;
export const POTTERY_BAND_YS: readonly [number, number, number, number, number, number, number] = [
  248, 310, 372, 434, 496, 558, 620,
];
export const POTTERY_MIN_RADIUS = 48;
export const POTTERY_MAX_RADIUS = 220;
export const POTTERY_RING_TOLERANCE = 95;
export const POTTERY_TARGET_ACCURACY = 0.82;
export const POTTERY_BASE_POINTS = 30;
export const POTTERY_COMBO_STEP = 5;
export const POTTERY_MAX_COMBO_BONUS = 25;

const MAX_SCORE = 2000;

export const INITIAL_CLAY_RADII: readonly [number, number, number, number, number, number, number] = [
  120, 124, 128, 130, 128, 124, 120,
];

export const POTTERY_SHAPES: readonly PotteryShapeTemplate[] = [
  {
    id: "meiping",
    name: "永乐青花梅瓶",
    subtitle: "小口丰肩 · 瘦腰敛足",
    targetRadii: [66, 146, 184, 162, 118, 86, 98],
  },
  {
    id: "yuhuchun",
    name: "玉壶春撇口瓶",
    subtitle: "撇口细颈 · 垂腹秀丽",
    targetRadii: [136, 62, 74, 152, 192, 160, 100],
  },
  {
    id: "gourd",
    name: "明窑缠枝葫芦瓶",
    subtitle: "双肚束腰 · 福禄呈祥",
    targetRadii: [64, 148, 110, 62, 162, 192, 116],
  },
  {
    id: "tianqiu",
    name: "宣德青花天球瓶",
    subtitle: "直颈圆腹 · 浑厚端庄",
    targetRadii: [72, 70, 148, 198, 196, 152, 92],
  },
  {
    id: "shangping",
    name: "清韵折枝赏瓶",
    subtitle: "广口长颈 · 鼓腹匀称",
    targetRadii: [162, 76, 84, 166, 186, 140, 88],
  },
  {
    id: "guanyin",
    name: "康熙青花观音尊",
    subtitle: "撇口丰肩 · 曲线修长",
    targetRadii: [138, 76, 178, 164, 108, 78, 128],
  },
];

export const POTTERY_BUTTONS: readonly PotteryButtonRect[] = [
  { action: "up", label: "▲ 上层", sub: "W / ↑", x: 56, y: 764, w: 146, h: 88 },
  { action: "narrow", label: "－ 收窄", sub: "A / ←", x: 218, y: 764, w: 152, h: 88 },
  { action: "widen", label: "＋ 扩宽", sub: "D / →", x: 382, y: 764, w: 152, h: 88 },
  { action: "down", label: "▼ 下层", sub: "S / ↓", x: 548, y: 764, w: 146, h: 88 },
];

function clampRadius(value: number): number {
  return Math.max(POTTERY_MIN_RADIUS, Math.min(POTTERY_MAX_RADIUS, value));
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(value)));
}

export function getCurrentPotteryShape(state: PotteryWheelState): PotteryShapeTemplate {
  return POTTERY_SHAPES[state.shapeIndex % POTTERY_SHAPES.length] ?? POTTERY_SHAPES[0]!;
}

export function computePotteryAccuracy(
  radii: readonly number[],
  targetRadii: readonly number[],
): number {
  const count = Math.min(radii.length, targetRadii.length);
  if (count === 0) return 0;
  let sum = 0;
  for (let i = 0; i < count; i += 1) {
    const err = Math.abs((radii[i] ?? 0) - (targetRadii[i] ?? 0));
    sum += Math.max(0, 1 - err / POTTERY_RING_TOLERANCE);
  }
  return sum / count;
}

export function hitTestPotteryButton(lx: number, ly: number): PotteryButtonAction | null {
  for (const btn of POTTERY_BUTTONS) {
    if (lx >= btn.x && lx <= btn.x + btn.w && ly >= btn.y && ly <= btn.y + btn.h) {
      return btn.action;
    }
  }
  return null;
}

export function mapLogicalYToPotteryBand(ly: number): PotteryBandIndex {
  let bestIdx: PotteryBandIndex = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < POTTERY_BAND_YS.length; i += 1) {
    const dist = Math.abs(ly - POTTERY_BAND_YS[i]!);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i as PotteryBandIndex;
    }
  }
  return bestIdx;
}

export function isPointInClayZone(lx: number, ly: number): boolean {
  return lx >= 80 && lx <= 670 && ly >= 200 && ly <= 670;
}

function loadShape(state: PotteryWheelState, index: number): void {
  state.shapeIndex = index % POTTERY_SHAPES.length;
  state.radii = [
    INITIAL_CLAY_RADII[0],
    INITIAL_CLAY_RADII[1],
    INITIAL_CLAY_RADII[2],
    INITIAL_CLAY_RADII[3],
    INITIAL_CLAY_RADII[4],
    INITIAL_CLAY_RADII[5],
    INITIAL_CLAY_RADII[6],
  ];
  state.activeBand = 2;
  state.isDragging = false;
  state.activePointerId = null;
  state.accuracy = computePotteryAccuracy(
    state.radii,
    getCurrentPotteryShape(state).targetRadii,
  );
}

export function createPotteryWheelState(durationSec = 35): PotteryWheelState {
  const initialShape = POTTERY_SHAPES[0]!;
  const radii: [number, number, number, number, number, number, number] = [
    INITIAL_CLAY_RADII[0],
    INITIAL_CLAY_RADII[1],
    INITIAL_CLAY_RADII[2],
    INITIAL_CLAY_RADII[3],
    INITIAL_CLAY_RADII[4],
    INITIAL_CLAY_RADII[5],
    INITIAL_CLAY_RADII[6],
  ];
  return {
    phase: "idle",
    score: 0,
    combo: 0,
    vasesFired: 0,
    elapsedSec: 0,
    durationSec,
    wheelAngle: 0,
    shapeIndex: 0,
    radii,
    accuracy: computePotteryAccuracy(radii, initialShape.targetRadii),
    activeBand: 2,
    isDragging: false,
    activePointerId: null,
    firingFlashTimer: 0,
    bannerText: "",
    bannerTimer: 0,
  };
}

export function startPotteryWheel(state: PotteryWheelState): void {
  state.phase = "playing";
  state.score = 0;
  state.combo = 0;
  state.vasesFired = 0;
  state.elapsedSec = 0;
  state.wheelAngle = 0;
  state.firingFlashTimer = 0;
  state.bannerText = "";
  state.bannerTimer = 0;
  loadShape(state, 0);
}

export function cancelPotteryDrag(state: PotteryWheelState): void {
  state.isDragging = false;
  state.activePointerId = null;
}

export function movePotteryBandSelection(state: PotteryWheelState, delta: -1 | 1): PotteryBandIndex {
  const next = Math.max(0, Math.min(6, state.activeBand + delta)) as PotteryBandIndex;
  state.activeBand = next;
  return next;
}

function finalizeSculpt(state: PotteryWheelState, changed: boolean): PotterySculptResult {
  const shape = getCurrentPotteryShape(state);
  state.accuracy = computePotteryAccuracy(state.radii, shape.targetRadii);

  if (state.accuracy >= POTTERY_TARGET_ACCURACY) {
    const firedName = shape.name;
    const prevCombo = state.combo;
    const nextCombo = prevCombo + 1;
    const comboBonus = Math.min(POTTERY_MAX_COMBO_BONUS, prevCombo * POTTERY_COMBO_STEP);
    const precisionBonus = Math.round((state.accuracy - POTTERY_TARGET_ACCURACY) * 100);
    const nextScore = clampScore(state.score + POTTERY_BASE_POINTS + comboBonus + precisionBonus);
    const delta = nextScore - state.score;

    state.score = nextScore;
    state.combo = nextCombo;
    state.vasesFired += 1;
    state.firingFlashTimer = 0.55;
    state.bannerText = `青花出窑 · ${firedName} +${delta}`;
    state.bannerTimer = 1.05;
    loadShape(state, state.shapeIndex + 1);

    return {
      changed: true,
      fired: true,
      scoreDelta: delta,
      accuracy: 1,
      firedVaseName: firedName,
    };
  }

  return {
    changed,
    fired: false,
    scoreDelta: 0,
    accuracy: state.accuracy,
    firedVaseName: null,
  };
}

export function sculptPotteryBand(
  state: PotteryWheelState,
  band: PotteryBandIndex,
  desiredRadius: number,
  blendNeighbors = true,
): PotterySculptResult {
  if (state.phase !== "playing") {
    return { changed: false, fired: false, scoreDelta: 0, accuracy: state.accuracy, firedVaseName: null };
  }

  state.activeBand = band;
  const clamped = clampRadius(desiredRadius);
  const delta = clamped - state.radii[band];
  if (Math.abs(delta) < 0.25) {
    return finalizeSculpt(state, false);
  }

  state.radii[band] = clamped;
  if (blendNeighbors) {
    if (band > 0) {
      state.radii[band - 1] = clampRadius(state.radii[band - 1]! + delta * 0.28);
    }
    if (band < 6) {
      state.radii[band + 1] = clampRadius(state.radii[band + 1]! + delta * 0.28);
    }
  }

  return finalizeSculpt(state, true);
}

export function nudgeActivePotteryBand(
  state: PotteryWheelState,
  deltaRadius: number,
): PotterySculptResult {
  if (state.phase !== "playing") {
    return { changed: false, fired: false, scoreDelta: 0, accuracy: state.accuracy, firedVaseName: null };
  }
  const target = state.radii[state.activeBand] + deltaRadius;
  return sculptPotteryBand(state, state.activeBand, target, true);
}

export function stepPotteryWheel(state: PotteryWheelState, dt: number): PotteryStepResult {
  if (state.phase !== "playing" || !Number.isFinite(dt) || dt <= 0) {
    return { ended: false };
  }

  state.elapsedSec += dt;
  state.wheelAngle = (state.wheelAngle + dt * 4.4) % (Math.PI * 2);
  state.firingFlashTimer = Math.max(0, state.firingFlashTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);

  if (state.elapsedSec >= state.durationSec) {
    state.phase = "ended";
    cancelPotteryDrag(state);
    return { ended: true };
  }

  return { ended: false };
}
