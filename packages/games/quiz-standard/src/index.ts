import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { createScoreTimer } from "@h5-games/dom-kit";
import { QuizController, resolveQuizEngineParams } from "./controller.js";
import {
  quizStandardManifest,
  resolveQuizSkin,
  type QuizSkinConfig,
} from "./manifest.js";
import { createQuizView } from "./view.js";

const DEFAULT_GAME_DURATION_SEC = 30;
const MIN_DURATION_MS = 1000;
const MIN_REPORTED_DURATION_MS = 1600;
const TICK_INTERVAL_MS = 100;
const MAX_QUIZ_SCORE = 2000;

export interface QuizRuntimeOptions {
  readonly now?: () => number;
}

export function createQuizRuntime(
  context: GameRuntimeContext,
  options: QuizRuntimeOptions = {},
): GameRuntime {
  const params = resolveQuizEngineParams(context.snapshot.engineParams);
  const durationSec =
    context.snapshot.rules.gameDurationSec ?? DEFAULT_GAME_DURATION_SEC;
  const durationMs = Math.max(MIN_DURATION_MS, Math.round(durationSec * 1000));

  let skin: QuizSkinConfig = resolveQuizSkin(context.snapshot.skin);
  let muted = context.muted;
  let destroyed = false;
  let feedbackRemainingMs = 0;

  let renderView = (): void => {};

  const controller = new QuizController({
    params,
    durationMs,
    callbacks: {
      onStateChange() {
        if (!destroyed) {
          renderView();
        }
      },
    },
  });

  const advanceFeedback = (): void => {
    feedbackRemainingMs = 0;
    if (!controller.advanceAfterFeedback()) {
      return;
    }
    if (controller.getState().phase === "finished") {
      timer.finishEarly();
    }
  };

  const timer = createScoreTimer({
    durationSec: durationMs / 1000,
    minDurationMs: MIN_DURATION_MS,
    tickIntervalMs: TICK_INTERVAL_MS,
    progressEmitIntervalMs: TICK_INTERVAL_MS,
    maxScore: MAX_QUIZ_SCORE,
    ...(options.now ? { now: options.now } : {}),
    onEmit: (event) => {
      if (destroyed) {
        return;
      }
      if (event.kind === "finish") {
        context.emit({
          ...event,
          durationMs: Math.max(
            Math.round(event.durationMs),
            MIN_REPORTED_DURATION_MS,
          ),
        });
        return;
      }
      context.emit(event);
    },
    onTick: (snap, deltaMs) => {
      if (deltaMs > 0) {
        controller.tick(deltaMs);
      }
      if (snap.phase === "ended") {
        feedbackRemainingMs = 0;
        const state = controller.getState();
        if (state.phase === "answering" || state.phase === "feedback") {
          controller.tick(state.remainingMs);
        }
        if (!destroyed) {
          renderView();
        }
        return;
      }
      if (
        deltaMs > 0 &&
        snap.phase === "playing" &&
        controller.getState().phase === "feedback"
      ) {
        feedbackRemainingMs = Math.max(0, feedbackRemainingMs - deltaMs);
        if (feedbackRemainingMs <= 0) {
          advanceFeedback();
        }
      }
      if (!destroyed) {
        renderView();
      }
    },
    getFinishMetrics: () => {
      const state = controller.getState();
      return {
        correctCount: state.correctCount,
        totalQuestions: state.totalQuestions,
        maxCombo: state.maxCombo,
        answeredCount: state.answeredCount,
      };
    },
  });

  const view = createQuizView({
    container: context.container,
    initialSkin: skin,
    onSelectOption(optionIndex) {
      if (destroyed || !timer.syncClock()) {
        return;
      }
      const prevScore = controller.getState().score;
      const accepted = controller.selectOption(optionIndex);
      if (!accepted) {
        return;
      }
      const nextState = controller.getState();
      const delta = nextState.score - prevScore;
      timer.addScore(delta, nextState.combo, { syncClock: false });
      if (nextState.phase === "feedback") {
        if (params.feedbackDelayMs <= 0) {
          advanceFeedback();
        } else {
          feedbackRemainingMs = params.feedbackDelayMs;
        }
      }
    },
  });

  renderView = (): void => {
    const isPaused = timer.getSnapshot().phase === "paused";
    view.render(controller.getState(), params.pointsPerCorrect, isPaused);
  };
  renderView();

  return {
    start(): void {
      if (destroyed || timer.isDestroyed) {
        return;
      }
      feedbackRemainingMs = 0;
      controller.start();
      timer.start();
      renderView();
    },
    pause(): void {
      if (destroyed || timer.isDestroyed) {
        return;
      }
      const phase = controller.getState().phase;
      if (phase !== "answering" && phase !== "feedback") {
        return;
      }
      timer.pause();
      renderView();
    },
    resume(): void {
      if (destroyed || timer.isDestroyed) {
        return;
      }
      if (timer.getSnapshot().phase !== "paused") {
        return;
      }
      timer.resume();
      renderView();
    },
    reset(): void {
      if (destroyed || timer.isDestroyed) {
        return;
      }
      feedbackRemainingMs = 0;
      controller.reset();
      timer.reset();
      renderView();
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
      feedbackRemainingMs = 0;
      timer.destroy();
      view.destroy();
    },
  };
}

export const quizStandardModule: GameModule = {
  manifest: quizStandardManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    return createQuizRuntime(context);
  },
};

export * from "./manifest.js";
export * from "./controller.js";
export { resolveQuizRootClassName } from "./view.js";
