import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

export const IDIOM_BANK: readonly string[] = [
  "一帆风顺",
  "万事如意",
  "财源广进",
  "心想事成",
  "锦上添花",
  "龙马精神",
  "花好月圆",
  "步步高升",
  "喜气洋洋",
  "五福临门",
  "马到成功",
  "大展宏图",
  "金榜题名",
  "鹏程万里",
  "春暖花开",
  "吉星高照",
  "鸿运当头",
  "福寿安康",
  "迎春纳福",
  "笑口常开",
  "欣欣向荣",
  "风调雨顺",
  "瑞雪丰年",
  "百尺竿头",
] as const;

const ALL_POOL_CHARS: readonly string[] = Array.from(
  new Set(IDIOM_BANK.flatMap((idiom) => Array.from(idiom))),
);

export interface IdiomRound {
  readonly idiom: string;
  readonly chars: readonly string[];
  readonly blankIndex: number;
  readonly answerChar: string;
  readonly candidates: readonly string[];
}

export interface IdiomChainState {
  readonly status: "idle" | "running" | "paused" | "finished";
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly solvedCount: number;
  readonly wrongCount: number;
  readonly remainingMs: number;
  readonly round: IdiomRound;
  readonly feedback: {
    readonly kind: "correct" | "wrong";
    readonly text: string;
    readonly wrongChar?: string;
  } | null;
  readonly shakeActive: boolean;
}

const MAX_SCORE = 2000;
const TICK_MS = 100;
const FEEDBACK_TTL_MS = 550;
const SHAKE_TTL_MS = 350;

export interface IdiomChainControllerOptions {
  readonly durationSec?: number;
  readonly correctPoints?: number;
  readonly wrongPenalty?: number;
  readonly rng?: () => number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: IdiomChainState) => void;
}

function mapPhaseToStatus(phase: ScoreTimerPhase): IdiomChainState["status"] {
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

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function buildIdiomRound(
  idiom: string,
  rng: () => number,
  forcedBlankIndex?: number,
): IdiomRound {
  const chars = Array.from(idiom);
  const blankIndex =
    forcedBlankIndex !== undefined
      ? Math.max(0, Math.min(chars.length - 1, forcedBlankIndex))
      : Math.floor(rng() * chars.length);
  const answerChar = chars[blankIndex]!;
  const idiomCharSet = new Set(chars);
  const distractorsPool = ALL_POOL_CHARS.filter((ch) => !idiomCharSet.has(ch));
  const distractors = shuffleWithRng(distractorsPool, rng).slice(0, 5);
  const candidates = shuffleWithRng([answerChar, ...distractors], rng);
  return {
    idiom,
    chars,
    blankIndex,
    answerChar,
    candidates,
  };
}

export class IdiomChainController {
  private readonly correctPoints: number;
  private readonly wrongPenalty: number;
  private readonly rng: () => number;
  private readonly onStateChange: ((state: IdiomChainState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private maxCombo = 0;
  private solvedCount = 0;
  private wrongCount = 0;
  private deck: string[] = [];
  private lastIdiom = "";
  private round: IdiomRound;
  private feedback: IdiomChainState["feedback"] = null;
  private feedbackTtlMs = 0;
  private shakeTtlMs = 0;

  constructor(options: IdiomChainControllerOptions) {
    this.correctPoints = options.correctPoints ?? 20;
    this.wrongPenalty = options.wrongPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onStateChange = options.onStateChange;
    this.round = this.dealNextRound();
    this.timer = createScoreTimer({
      durationSec: options.durationSec ?? 30,
      minDurationMs: 5000,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      getFinishMetrics: () => ({
        solvedCount: this.solvedCount,
        wrongCount: this.wrongCount,
        maxCombo: this.maxCombo,
      }),
      onTick: (snap, deltaMs) => {
        if (deltaMs > 0) {
          if (this.feedbackTtlMs > 0) {
            this.feedbackTtlMs -= deltaMs;
            if (this.feedbackTtlMs <= 0) {
              this.feedback = null;
              this.feedbackTtlMs = 0;
            }
          }
          if (this.shakeTtlMs > 0) {
            this.shakeTtlMs = Math.max(0, this.shakeTtlMs - deltaMs);
          }
        }
        if (snap.phase === "ended") {
          this.shakeTtlMs = 0;
        }
        this.notify();
      },
    });
  }

  getState(): IdiomChainState {
    const snap = this.timer.getSnapshot();
    return {
      status: mapPhaseToStatus(snap.phase),
      score: snap.score,
      combo: snap.combo,
      maxCombo: this.maxCombo,
      solvedCount: this.solvedCount,
      wrongCount: this.wrongCount,
      remainingMs: snap.remainingMs,
      round: {
        idiom: this.round.idiom,
        chars: [...this.round.chars],
        blankIndex: this.round.blankIndex,
        answerChar: this.round.answerChar,
        candidates: [...this.round.candidates],
      },
      feedback: this.feedback ? { ...this.feedback } : null,
      shakeActive: this.shakeTtlMs > 0,
    };
  }

  start(): void {
    if (this.timer.isDestroyed) {
      return;
    }
    this.maxCombo = 0;
    this.solvedCount = 0;
    this.wrongCount = 0;
    this.deck = [];
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = this.dealNextRound();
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
    this.solvedCount = 0;
    this.wrongCount = 0;
    this.deck = [];
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = this.dealNextRound();
    this.timer.reset();
  }

  destroy(): void {
    this.timer.destroy();
  }

  pickCandidate(char: string): number {
    if (!this.timer.syncClock()) {
      return 0;
    }

    if (char === this.round.answerChar) {
      const nextCombo = this.timer.getSnapshot().combo + 1;
      this.solvedCount += 1;
      this.maxCombo = Math.max(this.maxCombo, nextCombo);
      const streakBonus = nextCombo % 3 === 0 ? 5 : 0;
      const rawDelta = this.correctPoints + streakBonus;
      this.feedback = {
        kind: "correct",
        text:
          streakBonus > 0
            ? `${this.round.idiom} +${rawDelta} (连击奖励)`
            : `${this.round.idiom} +${rawDelta}`,
      };
      this.feedbackTtlMs = FEEDBACK_TTL_MS;
      this.shakeTtlMs = 0;
      this.round = this.dealNextRound();
      this.timer.addScore(rawDelta, nextCombo, { syncClock: false });
      this.notify();
      return rawDelta;
    }

    this.wrongCount += 1;
    const rawDelta = -this.wrongPenalty;
    this.feedback = {
      kind: "wrong",
      text: this.wrongPenalty > 0 ? `再试试 -${this.wrongPenalty}` : "再试试",
      wrongChar: char,
    };
    this.feedbackTtlMs = FEEDBACK_TTL_MS;
    this.shakeTtlMs = SHAKE_TTL_MS;
    this.timer.addScore(rawDelta, 0, { syncClock: false });
    this.notify();
    return rawDelta;
  }

  pickCandidateByIndex(index: number): number {
    if (!this.timer.syncClock()) {
      return 0;
    }
    const ch = this.round.candidates[index];
    if (!ch) {
      return 0;
    }
    return this.pickCandidate(ch);
  }

  private dealNextRound(): IdiomRound {
    if (this.deck.length === 0) {
      this.deck = shuffleWithRng(IDIOM_BANK, this.rng);
      if (this.deck.length > 1 && this.deck[this.deck.length - 1] === this.lastIdiom) {
        const swap = this.deck[0]!;
        this.deck[0] = this.deck[this.deck.length - 1]!;
        this.deck[this.deck.length - 1] = swap;
      }
    }
    const idiom = this.deck.pop() ?? IDIOM_BANK[0]!;
    this.lastIdiom = idiom;
    return buildIdiomRound(idiom, this.rng);
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
