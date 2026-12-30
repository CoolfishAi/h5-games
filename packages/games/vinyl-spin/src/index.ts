import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { VinylSpinController } from "./controller.js";
import {
  engineParamsSchema,
  resolveVinylSpinSkin,
  vinylSpinManifest,
  type VinylSpinSkinConfig,
} from "./manifest.js";
import { createVinylSpinView } from "./view.js";

export const vinylSpinModule: GameModule = {
  manifest: vinylSpinManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: VinylSpinSkinConfig = resolveVinylSpinSkin(context.snapshot.skin);
    const parsedParams = engineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createVinylSpinView> | null = null;
    const controller = new VinylSpinController({
      prizes: context.snapshot.prizes,
      ...(params.drawDurationMs !== undefined ? { durationMs: params.drawDurationMs } : {}),
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createVinylSpinView(context.container, (idx) => {
      if (!destroyed) controller.requestDraw(idx);
    });
    view.sync(controller.getState(), skin);

    return {
      start(): void {
        if (!destroyed) controller.requestDraw();
      },
      pause(): void {
        controller.setPaused(true);
      },
      resume(): void {
        controller.setPaused(false);
      },
      reset(): void {
        if (!destroyed) controller.reset();
      },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveVinylSpinSkin(nextSkin);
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
      },
    };
  },
};

export {
  DEFAULT_VINYL_SPIN_SKIN,
  engineParamsSchema,
  resolveVinylSpinSkin,
  vinylSpinEngineParamsSchema,
  vinylSpinManifest,
  type VinylSpinEngineParams,
  type VinylSpinSkinConfig,
} from "./manifest.js";
export {
  VinylSpinController,
  type VinylSpinControllerOptions,
  type VinylSpinPhaseState,
} from "./controller.js";
