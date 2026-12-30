import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { TreasureChestController } from "./controller.js";
import {
  resolveTreasureChestSkin,
  treasureChestEngineParamsSchema,
  treasureChestManifest,
} from "./manifest.js";
import { createTreasureChestView } from "./view.js";

export const treasureChestModule: GameModule = {
  manifest: treasureChestManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsed = treasureChestEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const openDurationMs = parsed.success
      ? (parsed.data.openDurationMs ?? 1250)
      : 1250;

    let destroyed = false;
    let view: ReturnType<typeof createTreasureChestView> | null = null;

    const controller = new TreasureChestController({
      prizes: context.snapshot.prizes,
      openDurationMs,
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

    view = createTreasureChestView({
      container: context.container,
      prizes: context.snapshot.prizes,
      openDurationMs,
      initialSkin: resolveTreasureChestSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onOpen: (chestIndex) => {
        controller.requestOpen(chestIndex);
      },
    });

    return {
      start(): void {
        controller.requestOpen();
      },
      pause(): void {
        controller.setPaused(true);
      },
      resume(): void {
        controller.setPaused(false);
      },
      reset(): void {
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // DOM lottery visual feedback only
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveTreasureChestSkin(nextSkin));
        }
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) {
          controller.dispatch(command);
        }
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
  CHEST_COUNT,
  TreasureChestController,
  resolveTreasureChestTargetIndex,
  type TreasureChestControllerOptions,
  type TreasureChestState,
} from "./controller.js";
export {
  DEFAULT_TREASURE_CHEST_SKIN,
  engineParamsSchema,
  resolveTreasureChestSkin,
  treasureChestEngineParamsSchema,
  treasureChestManifest,
  type TreasureChestEngineParams,
  type TreasureChestSkinConfig,
} from "./manifest.js";
