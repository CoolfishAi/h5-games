import type { GameEvent } from "@h5-games/contract";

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
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: LuckyGuessState) => void;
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
  private readonly totalDurationMs: number;
  private readonly winPoints: number;
  private readonly tiePoints: number;
  private readonly missPenalty: number;
  private readonly rng: () => number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: LuckyGuessState) => void) | undefined;

  private status: LuckyGuessState["status"] = "idle";
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private wins = 0;
  private ties = 0;
  private misses = 0;
  private elapsedMs = 0;
  private currentCard: PlayingCard;
  private nextCardOverride: PlayingCard | null = null;
  private revealedCard: PlayingCard | null = null;
  private revealRemainingMs = 0;
  private feedback: LuckyGuessState["feedback"] = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: LuckyGuessControllerOptions) {
    this.totalDurationMs = Math.max(
      5000,
      Math.round((options.durationSec ?? 30) * 1000),
    );
    this.winPoints = options.winPoints ?? 20;
    this.tiePoints = options.tiePoints ?? 10;
    this.missPenalty = options.missPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.currentCard = drawCard(this.rng);
  }

  getState(): LuckyGuessState {
    return {
      status: this.status,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      wins: this.wins,
      ties: this.ties,
      misses: this.misses,
      remainingMs: Math.max(0, this.totalDurationMs - this.elapsedMs),
      currentCard: this.currentCard,
      revealedCard: this.revealedCard,
      isRevealing: this.revealRemainingMs > 0,
      feedback: this.feedback ? { ...this.feedback } : null,
    };
  }

  start(): void {
    this.clearTimer();
    this.status = "running";
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.wins = 0;
    this.ties = 0;
    this.misses = 0;
    this.elapsedMs = 0;
    this.currentCard = drawCard(this.rng);
    this.nextCardOverride = null;
    this.revealedCard = null;
    this.revealRemainingMs = 0;
    this.feedback = null;
    this.emitProgress();
    this.notify();
    this.tickTimer = setInterval(() => this.step(TICK_MS), TICK_MS);
  }

  pause(): void {
    if (this.status === "running") {
      this.status = "paused";
      this.notify();
    }
  }

  resume(): void {
    if (this.status === "paused") {
      this.status = "running";
      this.notify();
    }
  }

  reset(): void {
    this.clearTimer();
    this.status = "idle";
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.wins = 0;
    this.ties = 0;
    this.misses = 0;
    this.elapsedMs = 0;
    this.currentCard = drawCard(this.rng);
    this.nextCardOverride = null;
    this.revealedCard = null;
    this.revealRemainingMs = 0;
    this.feedback = null;
    this.notify();
  }

  destroy(): void {
    this.clearTimer();
  }

  forceCardsForTest(currentRank: number, nextRank: number): void {
    this.currentCard = drawCard(this.rng, currentRank);
    this.nextCardOverride = drawCard(this.rng, nextRank);
    this.revealedCard = null;
    this.revealRemainingMs = 0;
    this.notify();
  }

  guess(direction: GuessDirection): number {
    if (this.status !== "running" || this.revealRemainingMs > 0) {
      return 0;
    }

    const nextCard = this.nextCardOverride ?? drawCard(this.rng);
    this.nextCardOverride = null;
    this.revealedCard = nextCard;
    this.revealRemainingMs = REVEAL_MS;

    const prevScore = this.score;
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
        this.combo += 1;
        this.wins += 1;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        const streakBonus = this.combo % 3 === 0 ? 5 : 0;
        rawDelta = this.winPoints + streakBonus;
        this.feedback = {
          kind: "win",
          text:
            streakBonus > 0
              ? `猜对了! +${rawDelta} 连击`
              : `猜对了! +${rawDelta}`,
        };
      } else {
        this.combo = 0;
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

    this.score = Math.max(0, Math.min(MAX_SCORE, prevScore + rawDelta));
    const appliedDelta = this.score - prevScore;
    this.onEmit({
      kind: "score",
      score: this.score,
      delta: appliedDelta,
      combo: this.combo,
    });
    this.notify();
    return rawDelta;
  }

  private step(dtMs: number): void {
    if (this.status !== "running") {
      return;
    }
    this.elapsedMs = Math.min(this.totalDurationMs, this.elapsedMs + dtMs);

    if (this.revealRemainingMs > 0) {
      this.revealRemainingMs -= dtMs;
      if (this.revealRemainingMs <= 0) {
        this.revealRemainingMs = 0;
        if (this.revealedCard) {
          this.currentCard = this.revealedCard;
          this.revealedCard = null;
        }
        this.feedback = null;
      }
    }

    this.emitProgress();

    if (this.elapsedMs >= this.totalDurationMs) {
      this.clearTimer();
      this.status = "finished";
      this.revealRemainingMs = 0;
      this.notify();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: this.elapsedMs,
        metrics: {
          wins: this.wins,
          ties: this.ties,
          misses: this.misses,
          maxCombo: this.maxCombo,
        },
      });
      return;
    }

    this.notify();
  }

  private emitProgress(): void {
    const remainingMs = Math.max(0, this.totalDurationMs - this.elapsedMs);
    this.onEmit({
      kind: "progress",
      remainingMs,
      elapsedMs: this.elapsedMs,
      progress: Math.min(1, this.elapsedMs / this.totalDurationMs),
    });
  }

  private clearTimer(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
