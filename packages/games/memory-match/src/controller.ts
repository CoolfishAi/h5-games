import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

export type MemoryMatchStatus = "idle" | "running" | "paused" | "finished";

export interface MemoryCard {
  readonly index: number;
  readonly pairId: number;
  readonly flipped: boolean;
  readonly matched: boolean;
}

export interface MemoryMatchSnapshot {
  readonly status: MemoryMatchStatus;
  readonly peeking: boolean;
  readonly mismatchPending: boolean;
  readonly cards: readonly MemoryCard[];
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly clears: number;
  readonly remainingMs: number;
  readonly elapsedMs: number;
  readonly durationMs: number;
}

export interface MemoryMatchControllerOptions {
  readonly durationSec?: number;
  readonly pairPoints?: number;
  readonly clearBonus?: number;
  readonly peekMs?: number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (snapshot: MemoryMatchSnapshot) => void;
}

export interface MemoryMatchController {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  flipCard(index: number): boolean;
  getSnapshot(): MemoryMatchSnapshot;
  destroy(): void;
}

const MAX_SCORE = 2000;
const MISMATCH_DELAY_MS = 550;
const TICK_MS = 100;

function mapPhaseToStatus(phase: ScoreTimerPhase): MemoryMatchStatus {
  switch (phase) {
    case "idle":
      return "idle";
    case "playing":
      return "running";
    case "paused":
      return "paused";
    case "ended":
      return "finished";
  }
}

export function createMemoryMatchController(
  options: MemoryMatchControllerOptions,
): MemoryMatchController {
  const pairPoints = options.pairPoints ?? 20;
  const clearBonus = options.clearBonus ?? 40;
  const peekMs = Math.max(600, Math.min(3000, options.peekMs ?? 1600));
  const now = options.now ?? (() => Date.now());

  let peeking = false;
  let cards: MemoryCard[] = [];
  let openIndices: number[] = [];
  let mismatchPending = false;
  let maxCombo = 0;
  let matchesTotal = 0;
  let clears = 0;
  let rngState = 0x243f6a88;

  let peekTimer: ReturnType<typeof setTimeout> | null = null;
  let peekRemainingMs = 0;
  let peekStartedAt = 0;
  let mismatchTimer: ReturnType<typeof setTimeout> | null = null;
  let mismatchRemainingMs = 0;
  let mismatchStartedAt = 0;

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const clearSecondaryTimers = (): void => {
    if (peekTimer !== null) {
      clearTimeout(peekTimer);
      peekTimer = null;
    }
    peekRemainingMs = 0;
    if (mismatchTimer !== null) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    mismatchRemainingMs = 0;
  };

  const dealBoard = (): void => {
    const pairIds: number[] = [];
    for (let p = 0; p < 8; p += 1) {
      pairIds.push(p, p);
    }
    for (let i = pairIds.length - 1; i > 0; i -= 1) {
      const j = Math.floor(nextRand() * (i + 1));
      const tmp = pairIds[i]!;
      pairIds[i] = pairIds[j]!;
      pairIds[j] = tmp;
    }
    cards = pairIds.map((pairId, index) => ({
      index,
      pairId,
      flipped: false,
      matched: false,
    }));
    openIndices = [];
    mismatchPending = false;
  };

  const resolvePendingMismatch = (): void => {
    if (mismatchTimer !== null) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    mismatchRemainingMs = 0;
    if (!mismatchPending) return;
    mismatchPending = false;
    const hideSet = new Set(openIndices);
    cards = cards.map((c) => (hideSet.has(c.index) ? { ...c, flipped: false } : c));
    openIndices = [];
  };

  const timer: DomScoreTimer = createScoreTimer({
    durationSec: options.durationSec ?? 40,
    minDurationMs: 5000,
    tickIntervalMs: TICK_MS,
    progressEmitIntervalMs: TICK_MS,
    maxScore: MAX_SCORE,
    now,
    onEmit: options.onEmit,
    getFinishMetrics: () => ({ matchesTotal, clears, maxCombo }),
    onTick: (snap) => {
      if (snap.phase === "ended") {
        peeking = false;
        mismatchPending = false;
        clearSecondaryTimers();
      }
      notify();
    },
  });

  const getSnapshot = (): MemoryMatchSnapshot => {
    const snap = timer.getSnapshot();
    return {
      status: mapPhaseToStatus(snap.phase),
      peeking,
      mismatchPending,
      cards,
      score: snap.score,
      combo: snap.combo,
      maxCombo,
      clears,
      remainingMs: snap.remainingMs,
      elapsedMs: snap.elapsedMs,
      durationMs: snap.totalMs,
    };
  };

  const notify = (): void => {
    options.onStateChange?.(getSnapshot());
  };

  const schedulePeek = (ms: number): void => {
    if (peekTimer !== null) {
      clearTimeout(peekTimer);
      peekTimer = null;
    }
    if (timer.isDestroyed || timer.getSnapshot().phase !== "playing") {
      peekRemainingMs = 0;
      peeking = false;
      return;
    }
    if (ms <= 0) {
      peekRemainingMs = 0;
      peeking = false;
      notify();
      return;
    }
    peekRemainingMs = ms;
    peekStartedAt = now();
    peekTimer = setTimeout(() => {
      peekTimer = null;
      peekRemainingMs = 0;
      if (!timer.syncClock()) return;
      peeking = false;
      notify();
    }, ms);
  };

  const scheduleMismatch = (ms: number): void => {
    if (mismatchTimer !== null) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    if (timer.isDestroyed || timer.getSnapshot().phase !== "playing") {
      mismatchRemainingMs = 0;
      mismatchPending = false;
      return;
    }
    if (ms <= 0) {
      mismatchRemainingMs = 0;
      resolvePendingMismatch();
      notify();
      return;
    }
    mismatchRemainingMs = ms;
    mismatchStartedAt = now();
    mismatchTimer = setTimeout(() => {
      mismatchTimer = null;
      mismatchRemainingMs = 0;
      if (!timer.syncClock()) return;
      resolvePendingMismatch();
      notify();
    }, ms);
  };

  dealBoard();

  return {
    start(): void {
      if (timer.isDestroyed) return;
      clearSecondaryTimers();
      maxCombo = 0;
      matchesTotal = 0;
      clears = 0;
      dealBoard();
      peeking = true;
      timer.start();
      schedulePeek(peekMs);
    },

    pause(): void {
      if (timer.isDestroyed || timer.getSnapshot().phase !== "playing") return;
      timer.pause();
      if (timer.getSnapshot().phase !== "paused") return;
      if (peeking && peekTimer !== null) {
        peekRemainingMs = Math.max(
          0,
          peekRemainingMs - Math.max(0, now() - peekStartedAt),
        );
        clearTimeout(peekTimer);
        peekTimer = null;
      }
      if (mismatchPending && mismatchTimer !== null) {
        mismatchRemainingMs = Math.max(
          0,
          mismatchRemainingMs - Math.max(0, now() - mismatchStartedAt),
        );
        clearTimeout(mismatchTimer);
        mismatchTimer = null;
      }
      notify();
    },

    resume(): void {
      if (timer.isDestroyed || timer.getSnapshot().phase !== "paused") return;
      timer.resume();
      if (peeking) {
        schedulePeek(peekRemainingMs);
      }
      if (mismatchPending) {
        scheduleMismatch(mismatchRemainingMs);
      }
      notify();
    },

    reset(): void {
      if (timer.isDestroyed) return;
      clearSecondaryTimers();
      peeking = false;
      maxCombo = 0;
      matchesTotal = 0;
      clears = 0;
      dealBoard();
      timer.reset();
    },

    flipCard(index: number): boolean {
      if (!timer.syncClock() || peeking) return false;
      if (index < 0 || index >= cards.length) return false;
      if (mismatchPending) {
        resolvePendingMismatch();
      }
      const target = cards[index];
      if (!target || target.matched || target.flipped) return false;

      cards = cards.map((c) => (c.index === index ? { ...c, flipped: true } : c));
      openIndices = [...openIndices, index];

      if (openIndices.length === 2) {
        const a = cards[openIndices[0]!]!;
        const b = cards[openIndices[1]!]!;
        if (a.pairId === b.pairId) {
          cards = cards.map((c) =>
            c.index === a.index || c.index === b.index
              ? { ...c, matched: true, flipped: true }
              : c,
          );
          openIndices = [];
          matchesTotal += 1;
          const nextCombo = timer.getSnapshot().combo + 1;
          if (nextCombo > maxCombo) maxCombo = nextCombo;
          let rawGain = pairPoints + (nextCombo >= 2 ? 5 : 0);

          const allMatched = cards.every((c) => c.matched);
          if (allMatched) {
            clears += 1;
            rawGain += clearBonus;
            dealBoard();
          }

          timer.addScore(rawGain, nextCombo, { syncClock: false });
        } else {
          timer.resetCombo({ emit: true, syncClock: false });
          if (!timer.isDestroyed && timer.getSnapshot().phase === "playing") {
            mismatchPending = true;
            scheduleMismatch(MISMATCH_DELAY_MS);
          }
        }
      }

      notify();
      return true;
    },

    getSnapshot,

    destroy(): void {
      timer.destroy();
      clearSecondaryTimers();
    },
  };
}
