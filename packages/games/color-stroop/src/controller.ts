import type { GameEvent } from "@h5-games/contract";

export type StroopColorId = "red" | "blue" | "green" | "yellow";

export interface StroopColorSpec {
  readonly id: StroopColorId;
  readonly label: string;
  readonly shape: string;
  readonly shapeName: string;
  readonly ink: string;
  readonly textColor: string;
}

export const STROOP_COLORS: readonly StroopColorSpec[] = [
  { id: "red", label: "红", shape: "●", shapeName: "圆形", ink: "#DC2626", textColor: "#FFFFFF" },
  { id: "blue", label: "蓝", shape: "■", shapeName: "方形", ink: "#2563EB", textColor: "#FFFFFF" },
  { id: "green", label: "绿", shape: "▲", shapeName: "三角", ink: "#16A34A", textColor: "#FFFFFF" },
  { id: "yellow", label: "黄", shape: "◆", shapeName: "菱形", ink: "#EAB308", textColor: "#1E293B" },
] as const;

export interface StroopRound {
  readonly wordColor: StroopColorSpec;
  readonly inkColor: StroopColorSpec;
}

export interface ColorStroopState {
  readonly status: "idle" | "running" | "paused" | "finished";
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  readonly remainingMs: number;
  readonly round: StroopRound;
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

export interface ColorStroopControllerOptions {
  readonly durationSec?: number;
  readonly correctPoints?: number;
  readonly wrongPenalty?: number;
  readonly rng?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: ColorStroopState) => void;
}

export function buildStroopRound(rng: () => number): StroopRound {
  const wordIdx = Math.floor(rng() * STROOP_COLORS.length) % STROOP_COLORS.length;
  const inkOffset =
    1 + (Math.floor(rng() * (STROOP_COLORS.length - 1)) % (STROOP_COLORS.length - 1));
  const inkIdx = (wordIdx + inkOffset) % STROOP_COLORS.length;
  return {
    wordColor: STROOP_COLORS[wordIdx]!,
    inkColor: STROOP_COLORS[inkIdx]!,
  };
}

export class ColorStroopController {
  private readonly totalDurationMs: number;
  private readonly correctPoints: number;
  private readonly wrongPenalty: number;
  private readonly rng: () => number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: ColorStroopState) => void) | undefined;

  private status: ColorStroopState["status"] = "idle";
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private correctCount = 0;
  private wrongCount = 0;
  private elapsedMs = 0;
  private round: StroopRound;
  private feedback: ColorStroopState["feedback"] = null;
  private feedbackTtlMs = 0;
  private shakeTtlMs = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: ColorStroopControllerOptions) {
    this.totalDurationMs = Math.max(
      5000,
      Math.round((options.durationSec ?? 25) * 1000),
    );
    this.correctPoints = options.correctPoints ?? 15;
    this.wrongPenalty = options.wrongPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.round = buildStroopRound(this.rng);
  }

  getState(): ColorStroopState {
    return {
      status: this.status,
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      correctCount: this.correctCount,
      wrongCount: this.wrongCount,
      remainingMs: Math.max(0, this.totalDurationMs - this.elapsedMs),
      round: this.round,
      feedback: this.feedback ? { ...this.feedback } : null,
      shakeActive: this.shakeTtlMs > 0,
    };
  }

  start(): void {
    this.clearTimer();
    this.status = "running";
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.correctCount = 0;
    this.wrongCount = 0;
    this.elapsedMs = 0;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = buildStroopRound(this.rng);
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
    this.correctCount = 0;
    this.wrongCount = 0;
    this.elapsedMs = 0;
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = buildStroopRound(this.rng);
    this.notify();
  }

  destroy(): void {
    this.clearTimer();
  }

  pickColor(colorId: StroopColorId): number {
    if (this.status !== "running") {
      return 0;
    }

    const prevScore = this.score;
    if (colorId === this.round.inkColor.id) {
      this.combo += 1;
      this.correctCount += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const streakBonus = this.combo % 3 === 0 ? 5 : 0;
      const rawDelta = this.correctPoints + streakBonus;
      this.score = Math.max(0, Math.min(MAX_SCORE, prevScore + rawDelta));
      const appliedDelta = this.score - prevScore;
      this.feedback = {
        kind: "correct",
        text: streakBonus > 0 ? `+${rawDelta} 连击!` : `+${rawDelta}`,
      };
      this.feedbackTtlMs = FEEDBACK_TTL_MS;
      this.shakeTtlMs = 0;
      this.round = buildStroopRound(this.rng);
      this.onEmit({
        kind: "score",
        score: this.score,
        delta: appliedDelta,
        combo: this.combo,
      });
      this.notify();
      return rawDelta;
    }

    this.combo = 0;
    this.wrongCount += 1;
    const rawDelta = -this.wrongPenalty;
    this.score = Math.max(0, Math.min(MAX_SCORE, prevScore + rawDelta));
    const appliedDelta = this.score - prevScore;
    this.feedback = {
      kind: "wrong",
      text:
        this.wrongPenalty > 0
          ? `看墨色! -${this.wrongPenalty}`
          : "看墨色!",
    };
    this.feedbackTtlMs = FEEDBACK_TTL_MS;
    this.shakeTtlMs = SHAKE_TTL_MS;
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

    if (this.feedbackTtlMs > 0) {
      this.feedbackTtlMs -= dtMs;
      if (this.feedbackTtlMs <= 0) {
        this.feedback = null;
        this.feedbackTtlMs = 0;
      }
    }
    if (this.shakeTtlMs > 0) {
      this.shakeTtlMs = Math.max(0, this.shakeTtlMs - dtMs);
    }

    this.emitProgress();

    if (this.elapsedMs >= this.totalDurationMs) {
      this.clearTimer();
      this.status = "finished";
      this.shakeTtlMs = 0;
      this.notify();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: this.elapsedMs,
        metrics: {
          correctCount: this.correctCount,
          wrongCount: this.wrongCount,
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
