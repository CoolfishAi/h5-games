export type SpotOddStatus = "idle" | "running" | "paused" | "finished";

export type SpotOddEvent =
  | { kind: "state" }
  | {
      kind: "hit";
      round: number;
      delta: number;
      score: number;
      combo: number;
    }
  | {
      kind: "wrong";
      wrongIndex: number;
      delta: number;
      score: number;
    }
  | { kind: "tick"; remainingMs: number }
  | {
      kind: "finish";
      score: number;
      durationMs: number;
      metrics: {
        roundsCleared: number;
        wrongTaps: number;
        maxCombo: number;
      };
    };

export interface SpotOddSnapshot {
  readonly status: SpotOddStatus;
  readonly round: number;
  readonly gridSize: number;
  readonly cells: readonly number[];
  readonly majorityType: number;
  readonly oddType: number;
  readonly oddIndex: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly lastWrongIndex: number | null;
  readonly hitFlash: boolean;
  readonly remainingMs: number;
  readonly durationMs: number;
}

export interface SpotOddControllerInput {
  readonly durationSec: number;
  readonly roundPoints: number;
  readonly wrongPenalty: number;
  readonly rng?: () => number;
  readonly onEvent: (ev: SpotOddEvent) => void;
}

export interface SpotOddController {
  start(): void;
  pause(): void;
  resume(): void;
  pickCell(index: number): boolean;
  reset(): void;
  getSnapshot(): SpotOddSnapshot;
  destroy(): void;
}

const TILE_TYPES = 6;
const MAX_SCORE = 2000;
const STREAK_BONUS = 5;
const TICK_INTERVAL_MS = 100;

export function gridSizeForRound(round: number): number {
  if (round <= 2) return 3;
  if (round <= 5) return 4;
  return 5;
}

export function createSpotOddController(
  input: SpotOddControllerInput,
): SpotOddController {
  const rng = input.rng ?? Math.random;
  const durationMs = Math.max(5, input.durationSec) * 1000;

  let status: SpotOddStatus = "idle";
  let round = 1;
  let gridSize = 3;
  let majorityType = 0;
  let oddType = 1;
  let oddIndex = 4;
  let cells: number[] = [];
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let roundsCleared = 0;
  let wrongTaps = 0;
  let elapsedMs = 0;
  let lastWrongIndex: number | null = null;
  let hitFlash = false;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let fxTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  const dealRound = (nextRound: number): void => {
    round = nextRound;
    gridSize = gridSizeForRound(round);
    const total = gridSize * gridSize;
    majorityType = Math.floor(rng() * TILE_TYPES) % TILE_TYPES;
    const offset = 1 + (Math.floor(rng() * (TILE_TYPES - 1)) % (TILE_TYPES - 1));
    oddType = (majorityType + offset) % TILE_TYPES;
    oddIndex = Math.floor(rng() * total) % total;
    cells = Array.from({ length: total }, (_, idx) =>
      idx === oddIndex ? oddType : majorityType,
    );
    lastWrongIndex = null;
  };

  const clearTimers = (): void => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    if (fxTimer !== null) {
      clearTimeout(fxTimer);
      fxTimer = null;
    }
  };

  const startTicker = (): void => {
    if (tickTimer !== null || destroyed) return;
    tickTimer = setInterval(() => {
      if (destroyed || status !== "running") return;
      elapsedMs += TICK_INTERVAL_MS;
      const remainingMs = Math.max(0, durationMs - elapsedMs);
      input.onEvent({ kind: "tick", remainingMs });
      if (elapsedMs >= durationMs) {
        status = "finished";
        hitFlash = false;
        lastWrongIndex = null;
        clearTimers();
        input.onEvent({
          kind: "finish",
          score,
          durationMs: elapsedMs,
          metrics: { roundsCleared, wrongTaps, maxCombo },
        });
      }
    }, TICK_INTERVAL_MS);
  };

  dealRound(1);

  return {
    start(): void {
      if (destroyed) return;
      clearTimers();
      status = "running";
      score = 0;
      combo = 0;
      maxCombo = 0;
      roundsCleared = 0;
      wrongTaps = 0;
      elapsedMs = 0;
      hitFlash = false;
      dealRound(1);
      input.onEvent({ kind: "state" });
      startTicker();
    },
    pause(): void {
      if (status !== "running") return;
      status = "paused";
      clearTimers();
      input.onEvent({ kind: "state" });
    },
    resume(): void {
      if (status !== "paused" || destroyed) return;
      status = "running";
      input.onEvent({ kind: "state" });
      startTicker();
    },
    pickCell(index: number): boolean {
      if (destroyed || status !== "running") return false;
      if (index < 0 || index >= cells.length) return false;

      if (index === oddIndex) {
        roundsCleared += 1;
        combo += 1;
        if (combo > maxCombo) maxCombo = combo;
        const streakBonus = combo > 0 && combo % 3 === 0 ? STREAK_BONUS : 0;
        const rawGain = input.roundPoints + streakBonus;
        const prev = score;
        score = Math.min(MAX_SCORE, score + rawGain);
        const appliedDelta = score - prev;
        hitFlash = true;
        if (fxTimer !== null) clearTimeout(fxTimer);
        fxTimer = setTimeout(() => {
          fxTimer = null;
          hitFlash = false;
          if (!destroyed) input.onEvent({ kind: "state" });
        }, 200);
        dealRound(round + 1);
        input.onEvent({
          kind: "hit",
          round,
          delta: appliedDelta,
          score,
          combo,
        });
        return true;
      }

      wrongTaps += 1;
      combo = 0;
      const prev = score;
      score = Math.max(0, score - input.wrongPenalty);
      const appliedDelta = score - prev;
      lastWrongIndex = index;
      if (fxTimer !== null) clearTimeout(fxTimer);
      fxTimer = setTimeout(() => {
        fxTimer = null;
        lastWrongIndex = null;
        if (!destroyed) input.onEvent({ kind: "state" });
      }, 280);
      input.onEvent({
        kind: "wrong",
        wrongIndex: index,
        delta: appliedDelta,
        score,
      });
      return true;
    },
    reset(): void {
      clearTimers();
      status = "idle";
      score = 0;
      combo = 0;
      maxCombo = 0;
      roundsCleared = 0;
      wrongTaps = 0;
      elapsedMs = 0;
      hitFlash = false;
      dealRound(1);
      input.onEvent({ kind: "state" });
    },
    getSnapshot(): SpotOddSnapshot {
      return {
        status,
        round,
        gridSize,
        cells: [...cells],
        majorityType,
        oddType,
        oddIndex,
        score,
        combo,
        maxCombo,
        lastWrongIndex,
        hitFlash,
        remainingMs: Math.max(0, durationMs - elapsedMs),
        durationMs,
      };
    },
    destroy(): void {
      destroyed = true;
      clearTimers();
    },
  };
}
