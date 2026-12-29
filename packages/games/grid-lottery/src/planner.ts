import type { PrizeConfig, PrizeId } from "@h5-games/contract";

export type GridVariant = "nine_grid" | "blind_box";

export interface GridEngineParams {
  readonly variant: GridVariant;
}

export type GridEngineParamsParseResult =
  | { readonly success: true; readonly data: GridEngineParams }
  | { readonly success: false; readonly error: Error };

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGridVariant(value: unknown): value is GridVariant {
  return value === "nine_grid" || value === "blind_box";
}

export const GridEngineParamsSchema = {
  safeParse(input: unknown): GridEngineParamsParseResult {
    if (!isRecord(input)) {
      return {
        success: false,
        error: new TypeError("engineParams must be a plain object"),
      };
    }
    const rawVariant = input["variant"];
    if (rawVariant === undefined) {
      return { success: true, data: { variant: "nine_grid" } };
    }
    if (isGridVariant(rawVariant)) {
      return { success: true, data: { variant: rawVariant } };
    }
    return {
      success: false,
      error: new RangeError(
        `Invalid grid-lottery variant: expected "nine_grid" or "blind_box"`,
      ),
    };
  },

  parse(input: unknown): GridEngineParams {
    const result = GridEngineParamsSchema.safeParse(input);
    if (!result.success) {
      throw result.error;
    }
    return result.data;
  },
};

export function parseGridEngineParams(input: unknown): GridEngineParams {
  const result = GridEngineParamsSchema.safeParse(input);
  return result.success ? result.data : { variant: "nine_grid" };
}

export type RingOrder = readonly [0, 1, 2, 5, 8, 7, 6, 3];
export const RING_ORDER: RingOrder = [0, 1, 2, 5, 8, 7, 6, 3];
export const CENTER_CELL_INDEX = 4;
export const GRID_CELL_COUNT = 9;
export const RING_SLOT_COUNT = 8;

export interface GridPrizeSlot {
  readonly ringIndex: number;
  readonly cellIndex: number;
  readonly prize: PrizeConfig;
}

export type EightGridSlots = readonly [
  GridPrizeSlot,
  GridPrizeSlot,
  GridPrizeSlot,
  GridPrizeSlot,
  GridPrizeSlot,
  GridPrizeSlot,
  GridPrizeSlot,
  GridPrizeSlot,
];

function createSlotAt(
  ringIndex: number,
  cellIndex: number,
  prizes: readonly [PrizeConfig, ...PrizeConfig[]],
): GridPrizeSlot {
  return {
    ringIndex,
    cellIndex,
    prize: prizes[ringIndex % prizes.length] ?? prizes[0],
  };
}

export function mapPrizesToEightSlots(
  prizes: readonly PrizeConfig[],
): EightGridSlots {
  const first = prizes[0];
  if (first === undefined) {
    throw new RangeError("grid-lottery requires at least one prize");
  }
  const nonEmpty: readonly [PrizeConfig, ...PrizeConfig[]] = [
    first,
    ...prizes.slice(1),
  ];
  return [
    createSlotAt(0, RING_ORDER[0], nonEmpty),
    createSlotAt(1, RING_ORDER[1], nonEmpty),
    createSlotAt(2, RING_ORDER[2], nonEmpty),
    createSlotAt(3, RING_ORDER[3], nonEmpty),
    createSlotAt(4, RING_ORDER[4], nonEmpty),
    createSlotAt(5, RING_ORDER[5], nonEmpty),
    createSlotAt(6, RING_ORDER[6], nonEmpty),
    createSlotAt(7, RING_ORDER[7], nonEmpty),
  ];
}

export function findTargetRingIndex(
  slots: EightGridSlots,
  prizeId: PrizeId | null,
): number {
  if (prizeId !== null) {
    const matched = slots.find((slot) => slot.prize.prizeId === prizeId);
    if (matched !== undefined) {
      return matched.ringIndex;
    }
  }
  const noneSlot = slots.find((slot) => slot.prize.kind === "none");
  return noneSlot !== undefined ? noneSlot.ringIndex : 0;
}

export interface ComputeMarqueePlanInput {
  readonly currentRingIndex: number;
  readonly targetRingIndex: number;
  readonly extraLaps?: number;
  readonly minDelayMs?: number;
  readonly maxDelayMs?: number;
}

export interface MarqueeStep {
  readonly stepNumber: number;
  readonly ringIndex: number;
  readonly cellIndex: number;
  readonly delayMs: number;
}

export interface MarqueePlan {
  readonly startRingIndex: number;
  readonly targetRingIndex: number;
  readonly targetCellIndex: number;
  readonly steps: readonly [MarqueeStep, ...MarqueeStep[]];
  readonly totalDurationMs: number;
}

const DEFAULT_EXTRA_LAPS = 3;
const DEFAULT_MIN_DELAY_MS = 55;
const DEFAULT_MAX_DELAY_MS = 340;

function assertRingIndex(name: string, index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= RING_SLOT_COUNT) {
    throw new RangeError(
      `${name} must be an integer in [0, 7], received ${index}`,
    );
  }
}

function getRingCell(ringIndex: number): number {
  const cell = RING_ORDER[ringIndex];
  if (cell === undefined) {
    throw new RangeError(`ringIndex out of bounds: ${ringIndex}`);
  }
  return cell;
}

export function computeMarqueePlan(input: ComputeMarqueePlanInput): MarqueePlan {
  const {
    currentRingIndex,
    targetRingIndex,
    extraLaps = DEFAULT_EXTRA_LAPS,
    minDelayMs = DEFAULT_MIN_DELAY_MS,
    maxDelayMs = DEFAULT_MAX_DELAY_MS,
  } = input;

  assertRingIndex("currentRingIndex", currentRingIndex);
  assertRingIndex("targetRingIndex", targetRingIndex);
  if (!Number.isInteger(extraLaps) || extraLaps < 0) {
    throw new RangeError(
      `extraLaps must be a non-negative integer, received ${extraLaps}`,
    );
  }
  if (
    !Number.isFinite(minDelayMs) ||
    !Number.isFinite(maxDelayMs) ||
    minDelayMs <= 0 ||
    maxDelayMs < minDelayMs
  ) {
    throw new RangeError(`Invalid marquee delay range: [${minDelayMs}, ${maxDelayMs}]`);
  }

  const delta =
    (targetRingIndex - currentRingIndex + RING_SLOT_COUNT) % RING_SLOT_COUNT;
  const totalSteps =
    extraLaps * RING_SLOT_COUNT +
    (delta === 0 && extraLaps === 0 ? RING_SLOT_COUNT : delta);

  const builtSteps: MarqueeStep[] = [];
  let totalDurationMs = 0;

  for (let i = 0; i < totalSteps; i += 1) {
    const progress = totalSteps > 1 ? i / (totalSteps - 1) : 1;
    const delayMs = Math.round(
      minDelayMs + (maxDelayMs - minDelayMs) * progress * progress * progress,
    );
    const ringIndex = (currentRingIndex + i + 1) % RING_SLOT_COUNT;
    builtSteps.push({
      stepNumber: i + 1,
      ringIndex,
      cellIndex: getRingCell(ringIndex),
      delayMs,
    });
    totalDurationMs += delayMs;
  }

  const firstStep = builtSteps[0];
  if (firstStep === undefined) {
    throw new RangeError("Marquee plan produced zero steps");
  }
  return {
    startRingIndex: currentRingIndex,
    targetRingIndex,
    targetCellIndex: getRingCell(targetRingIndex),
    steps: [firstStep, ...builtSteps.slice(1)],
    totalDurationMs,
  };
}
