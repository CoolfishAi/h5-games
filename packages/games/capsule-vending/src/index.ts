import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { CapsuleVendingController } from "./controller.js";
import {
  capsuleVendingManifest,
  engineParamsSchema,
  resolveCapsuleVendingSkin,
  type CapsuleVendingSkinConfig,
} from "./manifest.js";
import { createCapsuleVendingView } from "./view.js";

export const capsuleVendingModule: GameModule = {
  manifest: capsuleVendingManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: CapsuleVendingSkinConfig = resolveCapsuleVendingSkin(context.snapshot.skin);
    const parsedParams = engineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createCapsuleVendingView> | null = null;
    const controller = new CapsuleVendingController({
      prizes: context.snapshot.prizes,
      ...(params.drawDurationMs !== undefined ? { durationMs: params.drawDurationMs } : {}),
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createCapsuleVendingView(context.container, (idx) => {
      if (!destroyed) controller.requestDraw(idx);
    });
    view.sync(controller.getState(), skin);

    return {
      start(): void {
        if (!destroyed) controller.requestDraw();
      },
      pause(): void {
        if (!destroyed) controller.setPaused(true);
      },
      resume(): void {
        if (!destroyed) controller.setPaused(false);
      },
      reset(): void {
        if (!destroyed) controller.reset();
      },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveCapsuleVendingSkin(nextSkin);
        view?.sync(controller.getState(), skin);
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) controller.dispatch(command);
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
  DEFAULT_CAPSULE_VENDING_SKIN,
  capsuleVendingEngineParamsSchema,
  capsuleVendingManifest,
  engineParamsSchema,
  resolveCapsuleVendingSkin,
  type CapsuleVendingEngineParams,
  type CapsuleVendingSkinConfig,
} from "./manifest.js";
export {
  CapsuleVendingController,
  VENDING_CHANNELS,
  type CapsuleVendingControllerOptions,
  type CapsuleVendingPhaseState,
} from "./controller.js";
