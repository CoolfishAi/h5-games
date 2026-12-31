import type { GameEvent } from "@h5-games/contract";
import {
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";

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
  readonly now?: () => number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: ColorStroopState) => void;
}

function mapPhaseToStatus(phase: ScoreTimerPhase): ColorStroopState["status"] {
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
  private readonly correctPoints: number;
  private readonly wrongPenalty: number;
  private readonly rng: () => number;
  private readonly onStateChange: ((state: ColorStroopState) => void) | undefined;
  private readonly timer: DomScoreTimer;

  private maxCombo = 0;
  private correctCount = 0;
  private wrongCount = 0;
  private round: StroopRound;
  private feedback: ColorStroopState["feedback"] = null;
  private feedbackTtlMs = 0;
  private shakeTtlMs = 0;

  constructor(options: ColorStroopControllerOptions) {
    this.correctPoints = options.correctPoints ?? 15;
    this.wrongPenalty = options.wrongPenalty ?? 5;
    this.rng = options.rng ?? Math.random;
    this.onStateChange = options.onStateChange;
    this.round = buildStroopRound(this.rng);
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

  getState(): ColorStroopState {
    const snap = this.timer.getSnapshot();
    return {
      status: mapPhaseToStatus(snap.phase),
      score: snap.score,
      combo: snap.combo,
      maxCombo: this.maxCombo,
      correctCount: this.correctCount,
      wrongCount: this.wrongCount,
      remainingMs: snap.remainingMs,
      round: this.round,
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
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = buildStroopRound(this.rng);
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
    this.feedback = null;
    this.feedbackTtlMs = 0;
    this.shakeTtlMs = 0;
    this.round = buildStroopRound(this.rng);
    this.timer.reset();
  }

  destroy(): void {
    this.timer.destroy();
  }

  pickColor(colorId: StroopColorId): number {
    if (!this.timer.syncClock()) {
      return 0;
    }

    if (colorId === this.round.inkColor.id) {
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
      this.round = buildStroopRound(this.rng);
      this.timer.addScore(rawDelta, nextCombo, { syncClock: false });
      this.notify();
      return rawDelta;
    }

    this.wrongCount += 1;
    const rawDelta = -this.wrongPenalty;
    this.feedback = {
      kind: "wrong",
      text:
        this.wrongPenalty > 0
          ? `看墨色! -${this.wrongPenalty}`
          : "看墨色!",
    };
    this.feedbackTtlMs = FEEDBACK_TTL_MS;
    this.shakeTtlMs = SHAKE_TTL_MS;
    this.timer.addScore(rawDelta, 0, { syncClock: false });
    this.notify();
    return rawDelta;
  }

  private notify(): void {
    this.onStateChange?.(this.getState());
  }
}
