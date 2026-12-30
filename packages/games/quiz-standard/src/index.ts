import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { QuizController, resolveQuizEngineParams } from "./controller.js";
import {
  quizStandardManifest,
  resolveQuizSkin,
  type QuizSkinConfig,
} from "./manifest.js";
import { createQuizView } from "./view.js";

const DEFAULT_GAME_DURATION_SEC = 30;
const MIN_REPORTED_DURATION_MS = 1600;
const TICK_INTERVAL_MS = 100;

export const quizStandardModule: GameModule = {
  manifest: quizStandardManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const params = resolveQuizEngineParams(context.snapshot.engineParams);
    const durationMs =
      (context.snapshot.rules.gameDurationSec ?? DEFAULT_GAME_DURATION_SEC) *
      1000;

    let skin: QuizSkinConfig = resolveQuizSkin(context.snapshot.skin);
    let muted = context.muted;
    let paused = false;
    let destroyed = false;

    let tickTimerId: ReturnType<typeof setInterval> | null = null;
    let feedbackTimerId: ReturnType<typeof setTimeout> | null = null;
    let lastTickAtMs = 0;
    let feedbackStartedAtMs = 0;
    let pendingFeedbackDelayMs = 0;

    const clearTickTimer = (): void => {
      if (tickTimerId !== null) {
        clearInterval(tickTimerId);
        tickTimerId = null;
      }
      lastTickAtMs = 0;
    };

    const clearFeedbackTimer = (): void => {
      if (feedbackTimerId !== null) {
        clearTimeout(feedbackTimerId);
        feedbackTimerId = null;
      }
    };

    const clearAllTimers = (): void => {
      clearTickTimer();
      clearFeedbackTimer();
      pendingFeedbackDelayMs = 0;
      feedbackStartedAtMs = 0;
    };

    let renderView = (): void => {};

    const controller = new QuizController({
      params,
      durationMs,
      callbacks: {
        onProgress(payload) {
          if (!destroyed) {
            context.emit({ kind: "progress", ...payload });
          }
        },
        onScore(payload) {
          if (!destroyed) {
            context.emit({ kind: "score", ...payload });
          }
        },
        onFinish(payload) {
          clearAllTimers();
          if (destroyed) {
            return;
          }
          context.emit({
            kind: "finish",
            score: payload.score,
            durationMs: Math.max(
              Math.round(payload.elapsedMs),
              MIN_REPORTED_DURATION_MS,
            ),
            metrics: {
              correctCount: payload.correctCount,
              totalQuestions: payload.totalQuestions,
              maxCombo: payload.maxCombo,
              answeredCount: payload.answeredCount,
            },
          });
        },
        onStateChange() {
          if (!destroyed) {
            renderView();
          }
        },
      },
    });

    const flushElapsed = (): void => {
      if (destroyed || paused || lastTickAtMs <= 0) {
        return;
      }
      const now = Date.now();
      const deltaMs = Math.max(0, now - lastTickAtMs);
      lastTickAtMs = now;
      if (deltaMs > 0) {
        controller.tick(deltaMs);
      }
    };

    const startTickTimer = (): void => {
      clearTickTimer();
      lastTickAtMs = Date.now();
      tickTimerId = setInterval(flushElapsed, TICK_INTERVAL_MS);
    };

    const scheduleFeedbackAdvance = (delayMs: number): void => {
      clearFeedbackTimer();
      const clampedDelay = Math.max(0, Math.round(delayMs));
      feedbackStartedAtMs = Date.now();
      pendingFeedbackDelayMs = clampedDelay;
      feedbackTimerId = setTimeout(() => {
        feedbackTimerId = null;
        pendingFeedbackDelayMs = 0;
        feedbackStartedAtMs = 0;
        if (destroyed || paused) {
          return;
        }
        flushElapsed();
        controller.advanceAfterFeedback();
      }, clampedDelay);
    };

    const view = createQuizView({
      container: context.container,
      initialSkin: skin,
      onSelectOption(optionIndex) {
        if (destroyed || paused) {
          return;
        }
        flushElapsed();
        const accepted = controller.selectOption(optionIndex);
        if (accepted && controller.getState().phase === "feedback") {
          scheduleFeedbackAdvance(params.feedbackDelayMs);
        }
      },
    });

    renderView = (): void => {
      view.render(controller.getState(), params.pointsPerCorrect, paused);
    };
    renderView();

    return {
      start(): void {
        if (destroyed) {
          return;
        }
        clearAllTimers();
        paused = false;
        controller.start();
        startTickTimer();
      },
      pause(): void {
        if (destroyed || paused) {
          return;
        }
        const phase = controller.getState().phase;
        if (phase !== "answering" && phase !== "feedback") {
          return;
        }
        flushElapsed();
        paused = true;
        clearTickTimer();
        if (feedbackTimerId !== null) {
          const spentMs = Math.max(0, Date.now() - feedbackStartedAtMs);
          pendingFeedbackDelayMs = Math.max(0, pendingFeedbackDelayMs - spentMs);
          clearFeedbackTimer();
        }
        renderView();
      },
      resume(): void {
        if (destroyed || !paused) {
          return;
        }
        paused = false;
        const phase = controller.getState().phase;
        if (phase === "answering" || phase === "feedback") {
          startTickTimer();
          if (phase === "feedback") {
            scheduleFeedbackAdvance(pendingFeedbackDelayMs);
          }
        }
        renderView();
      },
      reset(): void {
        if (destroyed) {
          return;
        }
        clearAllTimers();
        paused = false;
        controller.reset();
      },
      setMuted(nextMuted: boolean): void {
        muted = nextMuted;
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) {
          return;
        }
        skin = resolveQuizSkin(nextSkin);
        view.applySkin(skin);
      },
      dispatch(command: ShellCommand): void {
        if (destroyed || muted) {
          return;
        }
        void command;
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        clearAllTimers();
        view.destroy();
      },
    };
  },
};

export * from "./manifest.js";
export * from "./controller.js";
export { resolveQuizRootClassName } from "./view.js";
