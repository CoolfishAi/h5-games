import type { PrizeConfig, PrizeId } from "@h5-games/contract";

export const TWO_PI = Math.PI * 2;
const DEFAULT_EXTRA_FULL_TURNS = 5;

export interface ComputeTargetWheelAngleInput {
  readonly currentAngleRad: number;
  readonly sectorIndex: number;
  readonly sectorCount: number;
  readonly extraFullTurns?: number;
}

export function normalizeAngleRad(angleRad: number): number {
  const mod = angleRad % TWO_PI;
  return mod < 0 ? mod + TWO_PI : mod;
}

export function easeOutCubic(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Computes the clockwise target wheel rotation angle (in radians) so that the
 * center of `sectorIndex` lands directly under the fixed 12 o'clock pointer.
 *
 * Sector `i` spans `[-PI/2 + i * span, -PI/2 + (i + 1) * span)` at `angle = 0`,
 * so rotating clockwise by `targetAngle` aligns sector `i`'s center with `-PI/2`.
 */
export function computeTargetWheelAngle(
  input: ComputeTargetWheelAngleInput,
): number {
  const { currentAngleRad, sectorIndex, sectorCount } = input;
  const extraFullTurns = input.extraFullTurns ?? DEFAULT_EXTRA_FULL_TURNS;

  if (!Number.isFinite(currentAngleRad)) {
    throw new RangeError("currentAngleRad must be a finite number");
  }
  if (!Number.isInteger(sectorCount) || sectorCount <= 0) {
    throw new RangeError("sectorCount must be a positive integer");
  }
  if (
    !Number.isInteger(sectorIndex) ||
    sectorIndex < 0 ||
    sectorIndex >= sectorCount
  ) {
    throw new RangeError(
      `sectorIndex (${sectorIndex}) must be an integer in [0, ${sectorCount - 1}]`,
    );
  }
  if (!Number.isInteger(extraFullTurns) || extraFullTurns < 0) {
    throw new RangeError("extraFullTurns must be a non-negative integer");
  }

  const sectorSpan = TWO_PI / sectorCount;
  const desiredMod = normalizeAngleRad(-(sectorIndex + 0.5) * sectorSpan);
  const currentMod = normalizeAngleRad(currentAngleRad);
  const deltaMod = normalizeAngleRad(desiredMod - currentMod);

  return currentAngleRad + extraFullTurns * TWO_PI + deltaMod;
}

/**
 * Returns the sector index currently positioned directly beneath the 12 o'clock pointer.
 */
export function getSectorIndexAtPointer(
  angleRad: number,
  sectorCount: number,
): number {
  if (!Number.isInteger(sectorCount) || sectorCount <= 0) {
    throw new RangeError("sectorCount must be a positive integer");
  }
  const sectorSpan = TWO_PI / sectorCount;
  const pointerLocalAngle = normalizeAngleRad(-angleRad);
  return Math.floor(pointerLocalAngle / sectorSpan) % sectorCount;
}

/**
 * Finds the wheel sector index matching an authoritative server `prizeId`.
 * Falls back to the first `kind === "none"` sector on miss or missing ID, then index 0.
 */
export function findPrizeSectorIndex(
  prizes: readonly PrizeConfig[],
  prizeId: PrizeId | null,
): number {
  if (prizes.length === 0) {
    return 0;
  }
  if (prizeId !== null) {
    const exactIndex = prizes.findIndex((prize) => prize.prizeId === prizeId);
    if (exactIndex >= 0) {
      return exactIndex;
    }
  }
  const missIndex = prizes.findIndex((prize) => prize.kind === "none");
  return missIndex >= 0 ? missIndex : 0;
}
