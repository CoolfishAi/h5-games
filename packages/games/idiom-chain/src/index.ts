import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { IdiomChainController } from "./controller.js";
import {
  idiomChainEngineParamsSchema,
  idiomChainManifest,
  resolveIdiomChainSkin,
} from "./manifest.js";
import { createIdiomChainView } from "./view.js";

export const idiomChainModule: GameModule = {
  manifest: idiomChainManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = idiomChainEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;

    let destroyed = false;
    let view: ReturnType<typeof createIdiomChainView> | null = null;

    const controller = new IdiomChainController({
      durationSec,
      ...(params.correctPoints !== undefined
        ? { correctPoints: params.correctPoints }
        : {}),
      ...(params.wrongPenalty !== undefined
        ? { wrongPenalty: params.wrongPenalty }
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

    view = createIdiomChainView({
      container: context.container,
      initialSkin: resolveIdiomChainSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onPickCandidate: (char) => {
        controller.pickCandidate(char);
      },
      onPickIndex: (index) => {
        controller.pickCandidateByIndex(index);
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
          view?.applySkin(resolveIdiomChainSkin(nextSkin));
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
  IDIOM_BANK,
  IdiomChainController,
  buildIdiomRound,
  type IdiomChainControllerOptions,
  type IdiomChainState,
  type IdiomRound,
} from "./controller.js";
export {
  DEFAULT_IDIOM_CHAIN_SKIN,
  engineParamsSchema,
  idiomChainEngineParamsSchema,
  idiomChainManifest,
  resolveIdiomChainSkin,
  type IdiomChainEngineParams,
  type IdiomChainSkinConfig,
} from "./manifest.js";
