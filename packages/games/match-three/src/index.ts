import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { MatchThreeController } from "./controller.js";
import {
  matchThreeEngineParamsSchema,
  matchThreeManifest,
  resolveMatchThreeSkin,
} from "./manifest.js";
import { createMatchThreeView } from "./view.js";

export const matchThreeModule: GameModule = {
  manifest: matchThreeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = matchThreeEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 40;

    let destroyed = false;
    let view: ReturnType<typeof createMatchThreeView> | null = null;

    const controller = new MatchThreeController({
      durationSec,
      ...(params.gridSize !== undefined ? { gridSize: params.gridSize } : {}),
      ...(params.matchPoints !== undefined
        ? { matchPoints: params.matchPoints }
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

    view = createMatchThreeView({
      container: context.container,
      initialSkin: resolveMatchThreeSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onSwap: (a, b) => controller.swapCells(a, b),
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
        // Handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveMatchThreeSkin(nextSkin));
        }
      },
      dispatch(_command: ShellCommand): void {
        // Score mode handled by shell
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        controller.destroy();
        view?.destroy();
        view = null;
      },
    };
  },
};

export {
  MatchThreeController,
  areAdjacentCells,
  findMatches,
  hasAnyValidSwap,
  type MatchThreeControllerOptions,
  type MatchThreeState,
} from "./controller.js";
export {
  DEFAULT_MATCH_THREE_SKIN,
  engineParamsSchema,
  matchThreeEngineParamsSchema,
  matchThreeManifest,
  resolveMatchThreeSkin,
  type MatchThreeEngineParams,
  type MatchThreeSkinConfig,
} from "./manifest.js";
