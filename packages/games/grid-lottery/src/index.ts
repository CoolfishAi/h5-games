import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { GridLotteryController } from "./controller.js";
import {
  gridLotteryManifest,
  resolveGridSkin,
  type GridSkinConfig,
} from "./manifest.js";
import { createGridBoardView } from "./renderer.js";

export const gridLotteryModule: GameModule = {
  manifest: gridLotteryManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let skin: GridSkinConfig = resolveGridSkin(context.snapshot.skin);
    let destroyed = false;

    const controller = new GridLotteryController({
      prizes: context.snapshot.prizes,
      engineParams: context.snapshot.engineParams,
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onStateChange: (nextState) => {
        if (!destroyed) {
          view.renderState(nextState);
        }
      },
    });

    const triggerUserDraw = (preferredBoxIndex?: number): void => {
      if (destroyed || controller.isPaused()) {
        return;
      }
      if (controller.getState().kind === "revealed") {
        controller.reset();
      }
      controller.requestDraw(preferredBoxIndex);
    };

    const view = createGridBoardView({
      container: context.container,
      variant: controller.getVariant(),
      slots: controller.getSlots(),
      initialSkin: skin,
      initialState: controller.getState(),
      onCenterAction: () => {
        triggerUserDraw();
      },
      onBoxSelect: (boxIndex) => {
        triggerUserDraw(boxIndex);
      },
    });

    return {
      start(): void {
        triggerUserDraw();
      },
      pause(): void {
        if (!destroyed) {
          controller.pause();
        }
      },
      resume(): void {
        if (!destroyed) {
          controller.resume();
        }
      },
      reset(): void {
        if (!destroyed) {
          controller.reset();
        }
      },
      setMuted(): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) {
          return;
        }
        skin = resolveGridSkin(nextSkin);
        view.applySkin(skin);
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
        view.destroy();
      },
    };
  },
};

export {
  DEFAULT_GRID_SKIN,
  compositeHexOver,
  getContrastRatio,
  getRelativeLuminance,
  gridLotteryManifest,
  parseHexRgb,
  resolveGridSkin,
  resolveGridSubtitleColor,
  resolveGridSurfaceInk,
  withHexAlpha,
  type GridSkinConfig,
  type GridSurfaceInk,
  type RgbColor,
} from "./manifest.js";
export { resolveGridStageBackground } from "./renderer.js";
export { resolveBlindBoxRevealImageUrl } from "./view-blind-box.js";
export {
  CENTER_CELL_INDEX,
  GRID_CELL_COUNT,
  GridEngineParamsSchema,
  GridLotteryController,
  RING_ORDER,
  RING_SLOT_COUNT,
  computeMarqueePlan,
  findTargetRingIndex,
  mapPrizesToEightSlots,
  parseGridEngineParams,
  type ComputeMarqueePlanInput,
  type EightGridSlots,
  type GridEngineParams,
  type GridEngineParamsParseResult,
  type GridLotteryControllerOptions,
  type GridLotteryState,
  type GridPrizeSlot,
  type GridVariant,
  type MarqueePlan,
  type MarqueeStep,
  type RingOrder,
} from "./controller.js";
