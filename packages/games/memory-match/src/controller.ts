import type { GameEvent } from "@h5-games/contract";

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

export function createMemoryMatchController(
  options: MemoryMatchControllerOptions,
): MemoryMatchController {
  const durationMs = Math.max(5, options.durationSec ?? 40) * 1000;
  const pairPoints = options.pairPoints ?? 20;
  const clearBonus = options.clearBonus ?? 40;
  const peekMs = Math.max(600, Math.min(3000, options.peekMs ?? 1600));

  let status: MemoryMatchStatus = "idle";
  let peeking = false;
  let cards: MemoryCard[] = [];
  let openIndices: number[] = [];
  let mismatchPending = false;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let matchesTotal = 0;
  let clears = 0;
  let elapsedMs = 0;
  let rngState = 0x243f6a88;

  let tickTimer: ReturnType<typeof setInterval> | null = null;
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

  const clearTimers = (): void => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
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

  const schedulePeek = (ms: number): void => {
    if (peekTimer !== null) clearTimeout(peekTimer);
    if (ms <= 0) {
      peekTimer = null;
      peekRemainingMs = 0;
      peeking = false;
      notify();
      return;
    }
    peekRemainingMs = ms;
    peekStartedAt = Date.now();
    peekTimer = setTimeout(() => {
      peekTimer = null;
      peekRemainingMs = 0;
      peeking = false;
      notify();
    }, ms);
  };

  const scheduleMismatch = (ms: number): void => {
    if (mismatchTimer !== null) clearTimeout(mismatchTimer);
    if (ms <= 0) {
      mismatchTimer = null;
      mismatchRemainingMs = 0;
      resolvePendingMismatch();
      notify();
      return;
    }
    mismatchRemainingMs = ms;
    mismatchStartedAt = Date.now();
    mismatchTimer = setTimeout(() => {
      mismatchTimer = null;
      mismatchRemainingMs = 0;
      resolvePendingMismatch();
      notify();
    }, ms);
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

  const getSnapshot = (): MemoryMatchSnapshot => ({
    status,
    peeking,
    mismatchPending,
    cards,
    score,
    combo,
    maxCombo,
    clears,
    remainingMs: Math.max(0, durationMs - elapsedMs),
    elapsedMs,
    durationMs,
  });

  const notify = (): void => {
    options.onStateChange?.(getSnapshot());
  };

  const resolvePendingMismatch = (): void => {
    if (mismatchTimer !== null) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    if (!mismatchPending) return;
    mismatchPending = false;
    const hideSet = new Set(openIndices);
    cards = cards.map((c) => (hideSet.has(c.index) ? { ...c, flipped: false } : c));
    openIndices = [];
  };

  const startTickLoop = (): void => {
    if (tickTimer !== null) clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      if (status !== "running") return;
      elapsedMs = Math.min(durationMs, elapsedMs + TICK_MS);
      const remainingMs = Math.max(0, durationMs - elapsedMs);
      options.onEmit({
        kind: "progress",
        remainingMs,
        elapsedMs,
        progress: Math.min(1, elapsedMs / durationMs),
      });
      if (remainingMs <= 0) {
        status = "finished";
        clearTimers();
        notify();
        options.onEmit({
          kind: "finish",
          score,
          durationMs: elapsedMs,
          metrics: { matchesTotal, clears, maxCombo },
        });
      } else {
        notify();
      }
    }, TICK_MS);
  };

  dealBoard();

  return {
    start(): void {
      clearTimers();
      score = 0;
      combo = 0;
      maxCombo = 0;
      matchesTotal = 0;
      clears = 0;
      elapsedMs = 0;
      status = "running";
      dealBoard();
      peeking = true;
      notify();
      options.onEmit({
        kind: "progress",
        remainingMs: durationMs,
        elapsedMs: 0,
        progress: 0,
      });
      startTickLoop();
      schedulePeek(peekMs);
    },

    pause(): void {
      if (status !== "running") return;
      status = "paused";
      if (tickTimer !== null) {
        clearInterval(tickTimer);
        tickTimer = null;
      }
      if (peeking && peekTimer !== null) {
        peekRemainingMs = Math.max(0, peekRemainingMs - (Date.now() - peekStartedAt));
        clearTimeout(peekTimer);
        peekTimer = null;
      }
      if (mismatchPending && mismatchTimer !== null) {
        mismatchRemainingMs = Math.max(
          0,
          mismatchRemainingMs - (Date.now() - mismatchStartedAt),
        );
        clearTimeout(mismatchTimer);
        mismatchTimer = null;
      }
      notify();
    },

    resume(): void {
      if (status !== "paused") return;
      status = "running";
      startTickLoop();
      if (peeking) {
        schedulePeek(peekRemainingMs);
      }
      if (mismatchPending) {
        scheduleMismatch(mismatchRemainingMs);
      }
      notify();
    },

    reset(): void {
      clearTimers();
      status = "idle";
      peeking = false;
      score = 0;
      combo = 0;
      maxCombo = 0;
      matchesTotal = 0;
      clears = 0;
      elapsedMs = 0;
      dealBoard();
      notify();
    },

    flipCard(index: number): boolean {
      if (status !== "running" || peeking) return false;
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
          combo += 1;
          if (combo > maxCombo) maxCombo = combo;
          let rawGain = pairPoints + (combo >= 2 ? 5 : 0);

          const allMatched = cards.every((c) => c.matched);
          if (allMatched) {
            clears += 1;
            rawGain += clearBonus;
            dealBoard();
          }

          const prev = score;
          score = Math.min(MAX_SCORE, score + rawGain);
          const delta = score - prev;
          options.onEmit({ kind: "score", score, delta, combo });
        } else {
          combo = 0;
          mismatchPending = true;
          scheduleMismatch(MISMATCH_DELAY_MS);
        }
      }

      notify();
      return true;
    },

    getSnapshot,

    destroy(): void {
      clearTimers();
    },
  };
}
