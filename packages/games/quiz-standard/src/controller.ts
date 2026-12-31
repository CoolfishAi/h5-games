import {
  DEFAULT_QUIZ_ENGINE_PARAMS,
  isQuizOptionIndex,
  type QuizEngineParams,
  type QuizOptionIndex,
  type QuizQuestion,
} from "./schema.js";

export type QuizPhase = "idle" | "answering" | "feedback" | "finished";
export type QuizFinishReason = "completed" | "timeout";

export interface QuizAnswerFeedback {
  readonly selectedIndex: QuizOptionIndex;
  readonly correctIndex: QuizOptionIndex;
  readonly isCorrect: boolean;
  readonly pointsEarned: number;
}

interface QuizBaseState {
  readonly totalQuestions: number;
  readonly currentIndex: number;
  readonly currentQuestion: QuizQuestion;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly correctCount: number;
  readonly answeredCount: number;
  readonly remainingMs: number;
  readonly elapsedMs: number;
  readonly durationMs: number;
}

export type QuizState =
  | (QuizBaseState & { readonly phase: "idle"; readonly lastAnswer: null })
  | (QuizBaseState & { readonly phase: "answering"; readonly lastAnswer: null })
  | (QuizBaseState & { readonly phase: "feedback"; readonly lastAnswer: QuizAnswerFeedback })
  | (QuizBaseState & {
      readonly phase: "finished";
      readonly lastAnswer: QuizAnswerFeedback | null;
      readonly finishReason: QuizFinishReason;
    });

export interface QuizProgressPayload {
  readonly remainingMs: number;
  readonly elapsedMs: number;
  readonly progress: number;
}

export interface QuizScorePayload {
  readonly score: number;
  readonly delta: number;
  readonly combo: number;
}

export interface QuizAnswerPayload {
  readonly question: QuizQuestion;
  readonly feedback: QuizAnswerFeedback;
  readonly score: number;
  readonly combo: number;
}

export interface QuizFinishPayload {
  readonly score: number;
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly correctCount: number;
  readonly totalQuestions: number;
  readonly maxCombo: number;
  readonly answeredCount: number;
  readonly reason: QuizFinishReason;
}

export interface QuizControllerCallbacks {
  readonly onStateChange?: (state: QuizState) => void;
  readonly onProgress?: (payload: QuizProgressPayload) => void;
  readonly onScore?: (payload: QuizScorePayload) => void;
  readonly onAnswer?: (payload: QuizAnswerPayload) => void;
  readonly onFinish?: (payload: QuizFinishPayload) => void;
}

export interface QuizControllerOptions {
  readonly params?: QuizEngineParams;
  readonly durationMs?: number;
  readonly callbacks?: QuizControllerCallbacks;
}

const DEFAULT_DURATION_MS = 30_000;

function normalizeDurationMs(rawDurationMs: number | undefined): number {
  if (typeof rawDurationMs !== "number" || !Number.isFinite(rawDurationMs) || rawDurationMs <= 0) {
    return DEFAULT_DURATION_MS;
  }
  return Math.max(1000, Math.round(rawDurationMs));
}

export class QuizController {
  private readonly params: QuizEngineParams;
  private readonly durationMs: number;
  private readonly callbacks: QuizControllerCallbacks;
  private state: QuizState;

  constructor(options: QuizControllerOptions = {}) {
    this.params = options.params ?? DEFAULT_QUIZ_ENGINE_PARAMS;
    this.durationMs = normalizeDurationMs(options.durationMs);
    this.callbacks = options.callbacks ?? {};
    this.state = { ...this.createFreshBase(), phase: "idle", lastAnswer: null };
  }

  private createFreshBase(): QuizBaseState {
    return {
      totalQuestions: this.params.questions.length,
      currentIndex: 0,
      currentQuestion: this.params.questions[0],
      score: 0,
      combo: 0,
      maxCombo: 0,
      correctCount: 0,
      answeredCount: 0,
      remainingMs: this.durationMs,
      elapsedMs: 0,
      durationMs: this.durationMs,
    };
  }

  getState(): QuizState {
    return this.state;
  }

  getParams(): QuizEngineParams {
    return this.params;
  }

  start(): QuizState {
    this.state = { ...this.createFreshBase(), phase: "answering", lastAnswer: null };
    this.callbacks.onProgress?.({ remainingMs: this.durationMs, elapsedMs: 0, progress: 0 });
    this.callbacks.onStateChange?.(this.state);
    return this.state;
  }

  selectOption(optionIndex: number): boolean {
    if (this.state.phase !== "answering" || !isQuizOptionIndex(optionIndex)) {
      return false;
    }

    const question = this.state.currentQuestion;
    const isCorrect = optionIndex === question.correctIndex;
    const combo = isCorrect ? this.state.combo + 1 : 0;
    const maxCombo = Math.max(this.state.maxCombo, combo);
    const rawPoints = isCorrect
      ? this.params.pointsPerCorrect + (combo - 1) * this.params.streakBonus
      : 0;
    const score = Math.min(2000, this.state.score + rawPoints);
    const pointsEarned = score - this.state.score;
    const feedback: QuizAnswerFeedback = {
      selectedIndex: optionIndex,
      correctIndex: question.correctIndex,
      isCorrect,
      pointsEarned,
    };

    this.state = {
      ...this.state,
      phase: "feedback",
      score,
      combo,
      maxCombo,
      correctCount: isCorrect ? this.state.correctCount + 1 : this.state.correctCount,
      answeredCount: this.state.answeredCount + 1,
      lastAnswer: feedback,
    };

    this.callbacks.onAnswer?.({ question, feedback, score, combo });
    this.callbacks.onScore?.({ score, delta: pointsEarned, combo });
    this.callbacks.onStateChange?.(this.state);
    return true;
  }

  advanceAfterFeedback(): boolean {
    if (this.state.phase !== "feedback") {
      return false;
    }
    const nextIndex = this.state.currentIndex + 1;
    const nextQuestion = this.params.questions[nextIndex];
    if (nextQuestion !== undefined) {
      this.state = {
        ...this.state,
        phase: "answering",
        currentIndex: nextIndex,
        currentQuestion: nextQuestion,
        lastAnswer: null,
      };
      this.callbacks.onStateChange?.(this.state);
      return true;
    }
    this.finishWithReason("completed");
    return true;
  }

  tick(deltaMs: number): boolean {
    if (
      (this.state.phase !== "answering" && this.state.phase !== "feedback") ||
      !Number.isFinite(deltaMs) ||
      deltaMs <= 0
    ) {
      return false;
    }

    const elapsedMs = Math.min(this.durationMs, this.state.elapsedMs + deltaMs);
    const remainingMs = Math.max(0, this.durationMs - elapsedMs);
    if (remainingMs <= 0) {
      this.state = { ...this.state, elapsedMs: this.durationMs, remainingMs: 0 };
      this.finishWithReason("timeout");
      return true;
    }

    this.state = { ...this.state, elapsedMs, remainingMs };
    this.callbacks.onProgress?.({
      remainingMs,
      elapsedMs,
      progress: Math.min(1, elapsedMs / this.durationMs),
    });
    this.callbacks.onStateChange?.(this.state);
    return true;
  }

  reset(): QuizState {
    this.state = { ...this.createFreshBase(), phase: "idle", lastAnswer: null };
    this.callbacks.onStateChange?.(this.state);
    return this.state;
  }

  private finishWithReason(reason: QuizFinishReason): void {
    const finishedState: Extract<QuizState, { readonly phase: "finished" }> = {
      ...this.state,
      phase: "finished",
      remainingMs: reason === "timeout" ? 0 : this.state.remainingMs,
      finishReason: reason,
    };
    this.state = finishedState;

    this.callbacks.onProgress?.({
      remainingMs: finishedState.remainingMs,
      elapsedMs: finishedState.elapsedMs,
      progress: 1,
    });
    this.callbacks.onFinish?.({
      score: finishedState.score,
      elapsedMs: finishedState.elapsedMs,
      durationMs: finishedState.durationMs,
      correctCount: finishedState.correctCount,
      totalQuestions: finishedState.totalQuestions,
      maxCombo: finishedState.maxCombo,
      answeredCount: finishedState.answeredCount,
      reason,
    });
    this.callbacks.onStateChange?.(finishedState);
  }
}

export * from "./schema.js";
