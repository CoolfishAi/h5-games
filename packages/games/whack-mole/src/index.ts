import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { WhackMoleController } from "./controller.js";
import {
  resolveWhackMoleSkin,
  whackMoleEngineParamsSchema,
  whackMoleManifest,
} from "./manifest.js";
import { createWhackMoleView } from "./view.js";

export const whackMoleModule: GameModule = {
  manifest: whackMoleManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = whackMoleEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 20;

    let destroyed = false;
    let view: ReturnType<typeof createWhackMoleView> | null = null;

    const controller = new WhackMoleController({
      durationSec,
      ...(params.molePoints !== undefined ? { molePoints: params.molePoints } : {}),
      ...(params.goldenPoints !== undefined ? { goldenPoints: params.goldenPoints } : {}),
      ...(params.hazardPenalty !== undefined ? { hazardPenalty: params.hazardPenalty } : {}),
      ...(params.spawnIntervalMs !== undefined ? { spawnIntervalMs: params.spawnIntervalMs } : {}),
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

    view = createWhackMoleView({
      container: context.container,
      initialSkin: resolveWhackMoleSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onWhackHole: (holeIndex) => {
        controller.whackHole(holeIndex);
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
          view?.applySkin(resolveWhackMoleSkin(nextSkin));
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
  WhackMoleController,
  type HoleSnapshot,
  type MoleKind,
  type WhackMoleControllerOptions,
  type WhackMoleState,
} from "./controller.js";
export {
  DEFAULT_WHACK_MOLE_SKIN,
  engineParamsSchema,
  resolveWhackMoleSkin,
  whackMoleEngineParamsSchema,
  whackMoleManifest,
  type WhackMoleEngineParams,
  type WhackMoleSkinConfig,
} from "./manifest.js";
