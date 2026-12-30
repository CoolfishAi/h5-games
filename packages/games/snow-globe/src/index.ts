import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { SnowGlobeController } from "./controller.js";
import {
  engineParamsSchema,
  resolveSnowGlobeSkin,
  snowGlobeManifest,
  type SnowGlobeSkinConfig,
} from "./manifest.js";
import { createSnowGlobeView } from "./view.js";

export const snowGlobeModule: GameModule = {
  manifest: snowGlobeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: SnowGlobeSkinConfig = resolveSnowGlobeSkin(context.snapshot.skin);
    const parsedParams = engineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createSnowGlobeView> | null = null;
    const controller = new SnowGlobeController({
      prizes: context.snapshot.prizes,
      ...(params.drawDurationMs !== undefined ? { durationMs: params.drawDurationMs } : {}),
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createSnowGlobeView(context.container, (idx) => {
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
        skin = resolveSnowGlobeSkin(nextSkin);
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
  DEFAULT_SNOW_GLOBE_SKIN,
  engineParamsSchema,
  resolveSnowGlobeSkin,
  snowGlobeEngineParamsSchema,
  snowGlobeManifest,
  type SnowGlobeEngineParams,
  type SnowGlobeSkinConfig,
} from "./manifest.js";
export {
  SnowGlobeController,
  type SnowGlobeControllerOptions,
  type SnowGlobePhaseState,
} from "./controller.js";
