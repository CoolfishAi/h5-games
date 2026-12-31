import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { SlotMachineController } from "./controller.js";
import {
  resolveSlotMachineSkin,
  slotMachineEngineParamsSchema,
  slotMachineManifest,
} from "./manifest.js";
import { createSlotMachineView } from "./view.js";

export const slotMachineModule: GameModule = {
  manifest: slotMachineManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = slotMachineEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const spinDurationMs = parsedParams.success
      ? (parsedParams.data.spinDurationMs ?? 2200)
      : 2200;

    let destroyed = false;
    let view: ReturnType<typeof createSlotMachineView> | null = null;

    const controller = new SlotMachineController({
      prizes: context.snapshot.prizes,
      spinDurationMs,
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

    view = createSlotMachineView({
      container: context.container,
      prizes: context.snapshot.prizes,
      spinDurationMs,
      initialSkin: resolveSlotMachineSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onPullLever: () => {
        controller.pullLever();
      },
    });

    return {
      start(): void {
        controller.pullLever();
      },
      pause(): void {
        if (!destroyed) {
          controller.setPaused(true);
          view?.setPaused(true);
        }
      },
      resume(): void {
        if (!destroyed) {
          controller.setPaused(false);
          view?.setPaused(false);
        }
      },
      reset(): void {
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // Visual feedback only; muted toggle handled cleanly by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveSlotMachineSkin(nextSkin));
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
  SlotMachineController,
  resolveSlotReelsForOutcome,
  type SlotMachineControllerOptions,
  type SlotMachineState,
} from "./controller.js";
export {
  DEFAULT_SLOT_MACHINE_SKIN,
  engineParamsSchema,
  resolveSlotMachineSkin,
  slotMachineEngineParamsSchema,
  slotMachineManifest,
  type SlotMachineEngineParams,
  type SlotMachineSkinConfig,
} from "./manifest.js";
