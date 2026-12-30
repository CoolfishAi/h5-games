import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { NumberSprintController } from "./controller.js";
import {
  numberSprintEngineParamsSchema,
  numberSprintManifest,
  resolveNumberSprintSkin,
} from "./manifest.js";
import { createNumberSprintView } from "./view.js";

export const numberSprintModule: GameModule = {
  manifest: numberSprintManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = numberSprintEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;

    let destroyed = false;
    let view: ReturnType<typeof createNumberSprintView> | null = null;

    const controller = new NumberSprintController({
      durationSec,
      ...(params.tapPoints !== undefined ? { tapPoints: params.tapPoints } : {}),
      ...(params.clearBonus !== undefined ? { clearBonus: params.clearBonus } : {}),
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

    view = createNumberSprintView({
      container: context.container,
      initialSkin: resolveNumberSprintSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onTapNumber: (value) => {
        controller.tapNumber(value);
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
          view?.applySkin(resolveNumberSprintSkin(nextSkin));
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
  NumberSprintController,
  gridSizeForBoard,
  type NumberSprintControllerOptions,
  type NumberSprintState,
} from "./controller.js";
export {
  DEFAULT_NUMBER_SPRINT_SKIN,
  engineParamsSchema,
  numberSprintEngineParamsSchema,
  numberSprintManifest,
  resolveNumberSprintSkin,
  type NumberSprintEngineParams,
  type NumberSprintSkinConfig,
} from "./manifest.js";
