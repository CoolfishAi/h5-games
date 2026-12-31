import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

export type CardSuit = "spade" | "heart" | "diamond" | "club";
export type GuessDirection = "higher" | "lower";

export interface PlayingCard {
  readonly rank: number; // 2..14 (11=J, 12=Q, 13=K, 14=A)
  readonly label: string;
  readonly suit: CardSuit;
  readonly suitSymbol: string;
  readonly isRed: boolean;
}

export interface LuckyGuessState {
  readonly status: "idle" | "running" | "paused" | "finished";
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly wins: number;
  readonly ties: number;
  readonly misses: number;
  readonly remainingMs: number;
  readonly currentCard: PlayingCard;
  readonly revealedCard: PlayingCard | null;
  readonly isRevealing: boolean;
  readonly feedback: {
    readonly kind: "win" | "tie" | "miss";
    readonly text: string;
  } | null;
}

const SUITS: readonly { readonly suit: CardSuit; readonly symbol: string; readonly isRed: boolean }[] = [
  { suit: "spade", symbol: "♠", isRed: false },
  { suit: "heart", symbol: "♥", isRed: true },
  { suit: "diamond", symbol: "♦", isRed: true },
  { suit: "club", symbol: "♣", isRed: false },
] as const;

const RANK_LABELS: Readonly<Record<number, string>> = {
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
};

const MAX_SCORE = 2000;
const TICK_MS = 100;
const REVEAL_MS = 420;

export interface LuckyGuessControllerOptions {
  readonly durationSec?: number;
  readonly winPoints?: number;
  readonly tiePoints?: number;
  readonly missPenalty?: number;
  readonly rng?: () => number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: LuckyGuessState) => void;
}

function mapPhaseToStatus(phase: ScoreTimerPhase): LuckyGuessState["status"] {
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

export function drawCard(rng: () => number, forcedRank?: number): PlayingCard {
  const rank =
    forcedRank !== undefined
      ? Math.max(2, Math.min(14, Math.round(forcedRank)))
      : 2 + (Math.floor(rng() * 13) % 13);
  const suitSpec = SUITS[Math.floor(rng() * SUITS.length) % SUITS.length]!;
  return {
    rank,
    label: RANK_LABELS[rank] ?? String(rank),
    suit: suitSpec.suit,
    suitSymbol: suitSpec.symbol,
    isRed: suitSpec.isRed,
  };
}

export class LuckyGuessController {
  private readonly winPoints: number;
  private readonly tiePoints: number;
  private readonly missPenalty: number;
  private readonly rng: () => number;
  private readonly onStateChange: ((state: LuckyGuessState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private maxCombo = 0;
  private wins = 0;
  private ties = 0;
  private misses = 0;
  private currentCard: PlayingCard;
  private nextCardOverride: PlayingCard | null = null;
  private revealedCard: PlayingCard | null = null;
  private revealRemainingMs = 0;
  private feedback: LuckyGuessState["feedback"] = null;

  constructor(options: LuckyGuessControllerOptions) {
    this.winPoints = options.winPoints ?? 20;
    this.tiePoints = options.tiePoints ?? 10;
    this.missPenalty = options.missPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onStateChange = options.onStateChange;
    this.currentCard = drawCard(this.rng);
    this.timer = createScoreTimer({
      durationSec: options.durationSec ?? 30,
      minDurationMs: 5000,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      getFinishMetrics: () => ({
        wins: this.wins,
        ties: this.ties,
        misses: this.misses,
        maxCombo: this.maxCombo,
      }),
      onTick: (snap, deltaMs) => {
        if (deltaMs > 0 && this.revealRemainingMs > 0) {
          this.revealRemainingMs -= deltaMs;
          if (this.revealRemainingMs <= 0) {
            this.revealRemainingMs = 0;
            if (this.revealedCard) {
              this.currentCard = this.revealedCard;
              this.revealedCard = null;
            }
            this.feedback = null;
          }
        }
        if (snap.phase === "ended") {
          this.revealRemainingMs = 0;
        }
        this.notify();
      },
    });
  }

  getState(): LuckyGuessState {
    const snap = this.timer.getSnapshot();
    return {
      status: mapPhaseToStatus(snap.phase),
      score: snap.score,
      combo: snap.combo,
      maxCombo: this.maxCombo,
      wins: this.wins,
      ties: this.ties,
      misses: this.misses,
      remainingMs: snap.remainingMs,
      currentCard: this.currentCard,
      revealedCard: this.revealedCard,
      isRevealing: this.revealRemainingMs > 0,
      feedback: this.feedback ? { ...this.feedback } : null,
    };
  }

  start(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.maxCombo = 0;
    this.wins = 0;
    this.ties = 0;
    this.misses = 0;
    this.currentCard = drawCard(this.rng);
    this.nextCardOverride = null;
    this.revealedCard = null;
    this.revealRemainingMs = 0;
    this.feedback = null;
    this.timer.start();
  }

  pause(): void {
    if (this.timer.isDestroyed || this.timer.getSnapshot().phase !== "playing") {
      return;
    }
    this.timer.pause();
    if (this.timer.getSnapshot().phase === "paused") {
      this.notify();
    }
  }

  resume(): void {
    if (this.timer.isDestroyed || this.timer.getSnapshot().phase !== "paused") {
      return;
    }
    this.timer.resume();
    this.notify();
  }

  reset(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.maxCombo = 0;
    this.wins = 0;
    this.ties = 0;
    this.misses = 0;
    this.currentCard = drawCard(this.rng);
    this.nextCardOverride = null;
    this.revealedCard = null;
    this.revealRemainingMs = 0;
    this.feedback = null;
    this.timer.reset();
  }

  destroy(): void {
    this.timer.destroy();
  }

  forceCardsForTest(currentRank: number, nextRank: number): void {
    this.currentCard = drawCard(this.rng, currentRank);
    this.nextCardOverride = drawCard(this.rng, nextRank);
    this.revealedCard = null;
    this.revealRemainingMs = 0;
    this.notify();
  }

  guess(direction: GuessDirection): number {
    if (!this.timer.syncClock() || this.revealRemainingMs > 0) {
      return 0;
    }

    const nextCard = this.nextCardOverride ?? drawCard(this.rng);
    this.nextCardOverride = null;
    this.revealedCard = nextCard;
    this.revealRemainingMs = REVEAL_MS;

    const currentCombo = this.timer.getSnapshot().combo;
    let nextCombo = currentCombo;
    let rawDelta = 0;

    if (nextCard.rank === this.currentCard.rank) {
      this.ties += 1;
      rawDelta = this.tiePoints;
      this.feedback = {
        kind: "tie",
        text: `平局 ${nextCard.label} +${rawDelta}`,
      };
    } else {
      const won =
        (direction === "higher" && nextCard.rank > this.currentCard.rank) ||
        (direction === "lower" && nextCard.rank < this.currentCard.rank);
      if (won) {
        nextCombo = currentCombo + 1;
        this.wins += 1;
        this.maxCombo = Math.max(this.maxCombo, nextCombo);
        const streakBonus = nextCombo % 3 === 0 ? 5 : 0;
        rawDelta = this.winPoints + streakBonus;
        this.feedback = {
          kind: "win",
          text:
            streakBonus > 0
              ? `猜对了! +${rawDelta} 连击`
              : `猜对了! +${rawDelta}`,
        };
      } else {
        nextCombo = 0;
        this.misses += 1;
        rawDelta = -this.missPenalty;
        this.feedback = {
          kind: "miss",
          text:
            this.missPenalty > 0
              ? `猜错了 -${this.missPenalty}`
              : "猜错了",
        };
      }
    }

    this.timer.addScore(rawDelta, nextCombo, { syncClock: false });
    this.notify();
    return rawDelta;
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
