import {
  createScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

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
  readonly now?: () => number;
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
const MIN_DURATION_MS = 5000;
const STREAK_BONUS = 5;
const TICK_INTERVAL_MS = 100;
const HIT_FLASH_TTL_MS = 200;
const WRONG_FLASH_TTL_MS = 280;

function mapTimerPhaseToStatus(phase: ScoreTimerPhase): SpotOddStatus {
  if (phase === "idle") return "idle";
  if (phase === "paused") return "paused";
  if (phase === "ended") return "finished";
  return "running";
}

export function gridSizeForRound(round: number): number {
  if (round <= 2) return 3;
  if (round <= 5) return 4;
  return 5;
}

export function createSpotOddController(
  input: SpotOddControllerInput,
): SpotOddController {
  const rng = input.rng ?? Math.random;

  let round = 1;
  let gridSize = 3;
  let majorityType = 0;
  let oddType = 1;
  let oddIndex = 4;
  let cells: number[] = [];
  let maxCombo = 0;
  let roundsCleared = 0;
  let wrongTaps = 0;
  let lastWrongIndex: number | null = null;
  let hitFlash = false;
  let hitFlashTtlMs = 0;
  let wrongFlashTtlMs = 0;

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
    wrongFlashTtlMs = 0;
  };

  const timer = createScoreTimer({
    durationSec: Math.max(5, input.durationSec),
    minDurationMs: MIN_DURATION_MS,
    tickIntervalMs: TICK_INTERVAL_MS,
    progressEmitIntervalMs: TICK_INTERVAL_MS,
    maxScore: MAX_SCORE,
    ...(input.now ? { now: input.now } : {}),
    onEmit: (event) => {
      if (event.kind === "progress" && event.elapsedMs > 0) {
        input.onEvent({ kind: "tick", remainingMs: event.remainingMs });
      } else if (event.kind === "finish") {
        hitFlash = false;
        hitFlashTtlMs = 0;
        lastWrongIndex = null;
        wrongFlashTtlMs = 0;
        input.onEvent({
          kind: "finish",
          score: event.score,
          durationMs: event.durationMs,
          metrics: { roundsCleared, wrongTaps, maxCombo },
        });
      }
    },
    onTick: (snap, deltaMs) => {
      if (deltaMs <= 0) return;
      let changed = false;
      if (hitFlashTtlMs > 0) {
        hitFlashTtlMs -= deltaMs;
        if (hitFlashTtlMs <= 0) {
          hitFlashTtlMs = 0;
          hitFlash = false;
          changed = true;
        }
      }
      if (wrongFlashTtlMs > 0) {
        wrongFlashTtlMs -= deltaMs;
        if (wrongFlashTtlMs <= 0) {
          wrongFlashTtlMs = 0;
          lastWrongIndex = null;
          changed = true;
        }
      }
      if (changed && snap.phase === "playing") {
        input.onEvent({ kind: "state" });
      }
    },
    getFinishMetrics: () => ({ roundsCleared, wrongTaps, maxCombo }),
  });

  dealRound(1);

  return {
    start(): void {
      if (timer.isDestroyed) return;
      maxCombo = 0;
      roundsCleared = 0;
      wrongTaps = 0;
      hitFlash = false;
      hitFlashTtlMs = 0;
      wrongFlashTtlMs = 0;
      dealRound(1);
      timer.start();
      input.onEvent({ kind: "state" });
    },
    pause(): void {
      if (timer.isDestroyed) return;
      const before = timer.getSnapshot().phase;
      timer.pause();
      if (timer.getSnapshot().phase !== before) {
        input.onEvent({ kind: "state" });
      }
    },
    resume(): void {
      if (timer.isDestroyed) return;
      const before = timer.getSnapshot().phase;
      timer.resume();
      if (timer.getSnapshot().phase !== before) {
        input.onEvent({ kind: "state" });
      }
    },
    pickCell(index: number): boolean {
      if (!timer.syncClock()) return false;
      if (index < 0 || index >= cells.length) return false;

      if (index === oddIndex) {
        roundsCleared += 1;
        const nextCombo = timer.getSnapshot().combo + 1;
        if (nextCombo > maxCombo) maxCombo = nextCombo;
        const streakBonus = nextCombo > 0 && nextCombo % 3 === 0 ? STREAK_BONUS : 0;
        const rawGain = input.roundPoints + streakBonus;
        const appliedDelta = timer.addScore(rawGain, nextCombo, {
          syncClock: false,
        });
        const nextScore = timer.getSnapshot().score;
        hitFlash = true;
        hitFlashTtlMs = HIT_FLASH_TTL_MS;
        dealRound(round + 1);
        input.onEvent({
          kind: "hit",
          round,
          delta: appliedDelta,
          score: nextScore,
          combo: nextCombo,
        });
        return true;
      }

      wrongTaps += 1;
      const appliedDelta = timer.addScore(-input.wrongPenalty, 0, {
        syncClock: false,
      });
      const nextScore = timer.getSnapshot().score;
      hitFlash = false;
      hitFlashTtlMs = 0;
      lastWrongIndex = index;
      wrongFlashTtlMs = WRONG_FLASH_TTL_MS;
      input.onEvent({
        kind: "wrong",
        wrongIndex: index,
        delta: appliedDelta,
        score: nextScore,
      });
      return true;
    },
    reset(): void {
      if (timer.isDestroyed) return;
      maxCombo = 0;
      roundsCleared = 0;
      wrongTaps = 0;
      hitFlash = false;
      hitFlashTtlMs = 0;
      wrongFlashTtlMs = 0;
      dealRound(1);
      timer.reset();
      input.onEvent({ kind: "state" });
    },
    getSnapshot(): SpotOddSnapshot {
      const snap = timer.getSnapshot();
      return {
        status: mapTimerPhaseToStatus(snap.phase),
        round,
        gridSize,
        cells: [...cells],
        majorityType,
        oddType,
        oddIndex,
        score: snap.score,
        combo: snap.combo,
        maxCombo,
        lastWrongIndex,
        hitFlash,
        remainingMs: snap.remainingMs,
        durationMs: snap.totalMs,
      };
    },
    destroy(): void {
      hitFlash = false;
      hitFlashTtlMs = 0;
      lastWrongIndex = null;
      wrongFlashTtlMs = 0;
      timer.destroy();
    },
  };
}
