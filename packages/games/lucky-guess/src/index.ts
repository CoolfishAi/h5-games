import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { LuckyGuessController } from "./controller.js";
import {
  luckyGuessEngineParamsSchema,
  luckyGuessManifest,
  resolveLuckyGuessSkin,
} from "./manifest.js";
import { createLuckyGuessView } from "./view.js";

export const luckyGuessModule: GameModule = {
  manifest: luckyGuessManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = luckyGuessEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;

    let destroyed = false;
    let view: ReturnType<typeof createLuckyGuessView> | null = null;

    const controller = new LuckyGuessController({
      durationSec,
      ...(params.winPoints !== undefined ? { winPoints: params.winPoints } : {}),
      ...(params.tiePoints !== undefined ? { tiePoints: params.tiePoints } : {}),
      ...(params.missPenalty !== undefined
        ? { missPenalty: params.missPenalty }
        : {}),
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onStateChange: (nextState) => {
        if (!destroyed) {
          view?.renderState(nextState);
        }
      },
    });

    view = createLuckyGuessView({
      container: context.container,
      initialSkin: resolveLuckyGuessSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onGuess: (direction) => {
        controller.guess(direction);
      },
    });

    return {
      start(): void {
        controller.start();
      },
      pause(): void {
        controller.pause();
      },
      resume(): void {
        controller.resume();
      },
      reset(): void {
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // Muted state handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveLuckyGuessSkin(nextSkin));
        }
      },
      dispatch(_command: ShellCommand): void {
        // Score engine does not consume reveal_draw commands
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        controller.destroy();
        view?.destroy();
        view = null;
      },
    };
  },
};

export {
  LuckyGuessController,
  drawCard,
  type CardSuit,
  type GuessDirection,
  type LuckyGuessControllerOptions,
  type LuckyGuessState,
  type PlayingCard,
} from "./controller.js";
export {
  DEFAULT_LUCKY_GUESS_SKIN,
  engineParamsSchema,
  luckyGuessEngineParamsSchema,
  luckyGuessManifest,
  resolveLuckyGuessSkin,
  type LuckyGuessEngineParams,
  type LuckyGuessSkinConfig,
} from "./manifest.js";
