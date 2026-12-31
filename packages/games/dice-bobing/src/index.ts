import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  DiceBobingController,
  resolveBobingRollForOutcome,
} from "./controller.js";
import {
  diceBobingEngineParamsSchema,
  diceBobingManifest,
  resolveDiceBobingSkin,
} from "./manifest.js";
import { createDiceBobingView } from "./view.js";

export const diceBobingModule: GameModule = {
  manifest: diceBobingManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = diceBobingEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const rollDurationMs = parsedParams.success
      ? (parsedParams.data.rollDurationMs ?? 1350)
      : 1350;

    let destroyed = false;
    let view: ReturnType<typeof createDiceBobingView> | null = null;

    const controller = new DiceBobingController({
      prizes: context.snapshot.prizes,
      rollDurationMs,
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

    view = createDiceBobingView({
      container: context.container,
      initialSkin: resolveDiceBobingSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onRollDice: () => {
        controller.rollDice();
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.rollDice();
        }
      },
      pause(): void {
        if (!destroyed) {
          controller.setPaused(true);
        }
      },
      resume(): void {
        if (!destroyed) {
          controller.setPaused(false);
        }
      },
      reset(): void {
        if (!destroyed) {
          controller.reset();
        }
      },
      setMuted(_muted: boolean): void {
        // Handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveDiceBobingSkin(nextSkin));
        }
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) {
          controller.dispatch(command);
        }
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
  DiceBobingController,
  resolveBobingRollForOutcome,
  type BobingRankLabel,
  type BobingRollResult,
  type DiceBobingControllerOptions,
  type DiceBobingState,
} from "./controller.js";
export {
  DEFAULT_DICE_BOBING_SKIN,
  diceBobingEngineParamsSchema,
  diceBobingManifest,
  engineParamsSchema,
  resolveDiceBobingSkin,
  type DiceBobingEngineParams,
  type DiceBobingSkinConfig,
} from "./manifest.js";
