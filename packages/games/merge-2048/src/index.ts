import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { Merge2048Controller } from "./controller.js";
import {
  merge2048EngineParamsSchema,
  merge2048Manifest,
  resolveMerge2048Skin,
} from "./manifest.js";
import { createMerge2048View } from "./view.js";

export const merge2048Module: GameModule = {
  manifest: merge2048Manifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = merge2048EngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 45;

    let destroyed = false;
    let view: ReturnType<typeof createMerge2048View> | null = null;

    const controller = new Merge2048Controller({
      durationSec,
      ...(params.targetTile !== undefined
        ? { targetTile: params.targetTile }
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

    view = createMerge2048View({
      container: context.container,
      initialSkin: resolveMerge2048Skin(context.snapshot.skin),
      initialState: controller.getState(),
      isActive: () => controller.isActive(),
      onMove: (direction) => {
        controller.move(direction);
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
        // Handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveMerge2048Skin(nextSkin));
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
  Merge2048Controller,
  hasAnyMergeMove,
  slideBoard,
  type Merge2048ControllerOptions,
  type Merge2048State,
  type SlideBoardResult,
  type SlideDirection,
} from "./controller.js";
export {
  DEFAULT_MERGE_2048_SKIN,
  engineParamsSchema,
  merge2048EngineParamsSchema,
  merge2048Manifest,
  resolveMerge2048Skin,
  type Merge2048EngineParams,
  type Merge2048SkinConfig,
} from "./manifest.js";
