import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

export type MathOperator = "+" | "-" | "×";

export interface MathRound {
  readonly roundNumber: number;
  readonly a: number;
  readonly b: number;
  readonly operator: MathOperator;
  readonly expression: string;
  readonly answer: number;
  readonly choices: readonly number[];
}

export interface MathBlitzState {
  readonly status: "idle" | "running" | "paused" | "finished";
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly remainingMs: number;
  readonly round: MathRound;
  readonly feedback: {
    readonly kind: "correct" | "wrong";
    readonly text: string;
  } | null;
  readonly shakeActive: boolean;
}

const MAX_SCORE = 2000;
const TICK_MS = 100;
const FEEDBACK_TTL_MS = 500;
const SHAKE_TTL_MS = 320;

export interface MathBlitzControllerOptions {
  readonly durationSec?: number;
  readonly correctPoints?: number;
  readonly wrongPenalty?: number;
  readonly rng?: () => number;
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: MathBlitzState) => void;
}

function mapPhaseToStatus(phase: ScoreTimerPhase): MathBlitzState["status"] {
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

function randInt(min: number, max: number, rng: () => number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function buildMathRound(
  roundNumber: number,
  rng: () => number,
): MathRound {
  const allowMultiply = roundNumber >= 5;
  const opRoll = rng();
  let operator: MathOperator = "+";
  if (allowMultiply && opRoll >= 0.6) {
    operator = "×";
  } else if (opRoll >= (allowMultiply ? 0.3 : 0.5)) {
    operator = "-";
  }

  let a = 0;
  let b = 0;
  let answer = 0;

  if (operator === "+") {
    a = randInt(4, roundNumber >= 5 ? 39 : 25, rng);
    b = randInt(3, roundNumber >= 5 ? 29 : 19, rng);
    answer = a + b;
  } else if (operator === "-") {
    b = randInt(2, roundNumber >= 5 ? 24 : 16, rng);
    answer = randInt(2, roundNumber >= 5 ? 30 : 20, rng);
    a = b + answer;
  } else {
    a = randInt(2, 9, rng);
    b = randInt(2, 9, rng);
    answer = a * b;
  }

  const choiceSet = new Set<number>([answer]);
  const offsets = shuffleWithRng([-10, -4, -3, -2, -1, 1, 2, 3, 4, 10], rng);
  for (const offset of offsets) {
    if (choiceSet.size >= 4) {
      break;
    }
    const candidate = answer + offset;
    if (candidate > 0 && !choiceSet.has(candidate)) {
      choiceSet.add(candidate);
    }
  }
  let fallback = 1;
  while (choiceSet.size < 4) {
    if (!choiceSet.has(answer + fallback)) {
      choiceSet.add(answer + fallback);
    }
    fallback += 1;
  }

  return {
    roundNumber,
    a,
    b,
    operator,
    expression: `${a} ${operator} ${b} = ?`,
    answer,
    choices: shuffleWithRng(Array.from(choiceSet), rng),
  };
}

export class MathBlitzController {
  private readonly correctPoints: number;
  private readonly wrongPenalty: number;
  private readonly rng: () => number;
  private readonly onStateChange: ((state: MathBlitzState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private maxCombo = 0;
  private correctCount = 0;
  private wrongCount = 0;
  private roundNumber = 1;
  private round: MathRound;
  private feedback: MathBlitzState["feedback"] = null;
  private feedbackTtlMs = 0;
  private shakeTtlMs = 0;

  constructor(options: MathBlitzControllerOptions) {
    this.correctPoints = options.correctPoints ?? 15;
    this.wrongPenalty = options.wrongPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onStateChange = options.onStateChange;
    this.round = buildMathRound(1, this.rng);
    this.timer = createScoreTimer({
      durationSec: options.durationSec ?? 25,
      minDurationMs: 5000,
      tickIntervalMs: TICK_MS,
      progressEmitIntervalMs: TICK_MS,
      maxScore: MAX_SCORE,
      ...(options.now ? { now: options.now } : {}),
      onEmit: options.onEmit,
      getFinishMetrics: () => ({
        correctCount: this.correctCount,
        wrongCount: this.wrongCount,
        maxCombo: this.maxCombo,
        roundsReached: this.roundNumber,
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

  getState(): MathBlitzState {
    const snap = this.timer.getSnapshot();
    return {
      status: mapPhaseToStatus(snap.phase),
      score: snap.score,
      combo: snap.combo,
      maxCombo: this.maxCombo,
      correctCount: this.correctCount,
      wrongCount: this.wrongCount,
      remainingMs: snap.remainingMs,
      round: {
        ...this.round,
        choices: [...this.round.choices],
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
    this.correctCount = 0;
    this.wrongCount = 0;
    this.roundNumber = 1;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = buildMathRound(this.roundNumber, this.rng);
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
    this.correctCount = 0;
    this.wrongCount = 0;
    this.roundNumber = 1;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = buildMathRound(1, this.rng);
    this.timer.reset();
  }

  destroy(): void {
    this.timer.destroy();
  }

  submitAnswer(choice: number): number {
    if (!this.timer.syncClock()) {
      return 0;
    }

    if (choice === this.round.answer) {
      const nextCombo = this.timer.getSnapshot().combo + 1;
      this.correctCount += 1;
      this.maxCombo = Math.max(this.maxCombo, nextCombo);
      const streakBonus = nextCombo % 3 === 0 ? 5 : 0;
      const rawDelta = this.correctPoints + streakBonus;
      this.feedback = {
        kind: "correct",
        text: streakBonus > 0 ? `+${rawDelta} 连击!` : `+${rawDelta}`,
      };
      this.feedbackTtlMs = FEEDBACK_TTL_MS;
      this.shakeTtlMs = 0;
      this.roundNumber += 1;
      this.round = buildMathRound(this.roundNumber, this.rng);
      this.timer.addScore(rawDelta, nextCombo, { syncClock: false });
      this.notify();
      return rawDelta;
    }

    this.wrongCount += 1;
    const rawDelta = -this.wrongPenalty;
    this.feedback = {
      kind: "wrong",
      text: this.wrongPenalty > 0 ? `答错了 -${this.wrongPenalty}` : "答错了",
    };
    this.feedbackTtlMs = FEEDBACK_TTL_MS;
    this.shakeTtlMs = SHAKE_TTL_MS;
    this.timer.addScore(rawDelta, 0, { syncClock: false });
    this.notify();
    return rawDelta;
  }

  submitChoiceByIndex(index: number): number {
    if (!this.timer.syncClock()) {
      return 0;
    }
    const choice = this.round.choices[index];
    if (choice === undefined) {
      return 0;
    }
    return this.submitAnswer(choice);
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
