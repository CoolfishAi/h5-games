import type { DrawOutcome, PrizeId } from "@h5-games/contract";

export type KoiPondPhase = "idle" | "requesting" | "swimming" | "revealed";

export interface KoiPondState {
  phase: KoiPondPhase;
  clockSec: number;
  swimElapsedSec: number;
  swimDurationSec: number;
  koiX: number;
  koiY: number;
  koiAngleRad: number;
  rippleRadius: number;
  rippleAlpha: number;
  targetPrizeId: PrizeId | null;
  outcome: DrawOutcome | null;
}

export function createKoiPondState(swimDurationMs = 1700): KoiPondState {
  return {
    phase: "idle",
    clockSec: 0,
    swimElapsedSec: 0,
    swimDurationSec: Math.max(0.9, Math.min(3.2, swimDurationMs / 1000)),
    koiX: 375,
    koiY: 460,
    koiAngleRad: -Math.PI / 4,
    rippleRadius: 40,
    rippleAlpha: 0.45,
    targetPrizeId: null,
    outcome: null,
  };
}

export function stepKoiPond(state: KoiPondState, dtSec: number): boolean {
  const safeDt = Math.max(0, dtSec);
  state.clockSec += safeDt;

  if (state.phase === "swimming") {
    state.swimElapsedSec += safeDt;
    const t = Math.min(1, state.swimElapsedSec / Math.max(0.01, state.swimDurationSec));
    const orbit = t * Math.PI * 2.2;
    const radius = 190 * (1 - t);
    const nextX = 375 + Math.cos(orbit) * radius;
    const nextY = 450 + Math.sin(orbit) * radius * 0.72;
    state.koiAngleRad = Math.atan2(nextY - state.koiY, nextX - state.koiX);
    state.koiX = nextX;
    state.koiY = nextY;
    state.rippleRadius = 30 + (t * 260);
    state.rippleAlpha = Math.max(0.05, 0.85 * (1 - t));
    if (t >= 1) {
      state.phase = "revealed";
      return true;
    }
    return false;
  }

  // Gentle idle figure-8 glide
  const t = state.clockSec * 0.75;
  const nx = 375 + Math.sin(t) * 140;
  const ny = 450 + Math.sin(t * 2) * 58;
  state.koiAngleRad = Math.atan2(ny - state.koiY, nx - state.koiX);
  state.koiX = nx;
  state.koiY = ny;
  state.rippleRadius = 36 + ((state.clockSec * 45) % 130);
  state.rippleAlpha = 0.45 * (1 - ((state.clockSec * 45) % 130) / 130);
  return false;
}
