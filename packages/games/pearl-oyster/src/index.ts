import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { PearlOysterController } from "./controller.js";
import {
  engineParamsSchema,
  pearlOysterManifest,
  resolvePearlOysterSkin,
  type PearlOysterSkinConfig,
} from "./manifest.js";
import { createPearlOysterView } from "./view.js";

export const pearlOysterModule: GameModule = {
  manifest: pearlOysterManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: PearlOysterSkinConfig = resolvePearlOysterSkin(context.snapshot.skin);
    const parsedParams = engineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createPearlOysterView> | null = null;
    const controller = new PearlOysterController({
      prizes: context.snapshot.prizes,
      ...(params.drawDurationMs !== undefined ? { durationMs: params.drawDurationMs } : {}),
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createPearlOysterView(context.container, (idx) => {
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
        skin = resolvePearlOysterSkin(nextSkin);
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
  DEFAULT_PEARL_OYSTER_SKIN,
  engineParamsSchema,
  pearlOysterEngineParamsSchema,
  pearlOysterManifest,
  resolvePearlOysterSkin,
  type PearlOysterEngineParams,
  type PearlOysterSkinConfig,
} from "./manifest.js";
export {
  PearlOysterController,
  type PearlOysterControllerOptions,
  type PearlOysterPhaseState,
} from "./controller.js";
