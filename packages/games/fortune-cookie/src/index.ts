import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { FortuneCookieController } from "./controller.js";
import {
  engineParamsSchema,
  fortuneCookieManifest,
  resolveFortuneCookieSkin,
  type FortuneCookieSkinConfig,
} from "./manifest.js";
import { createFortuneCookieView } from "./view.js";

export const fortuneCookieModule: GameModule = {
  manifest: fortuneCookieManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: FortuneCookieSkinConfig = resolveFortuneCookieSkin(context.snapshot.skin);
    const parsedParams = engineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createFortuneCookieView> | null = null;
    const controller = new FortuneCookieController({
      prizes: context.snapshot.prizes,
      ...(params.drawDurationMs !== undefined ? { durationMs: params.drawDurationMs } : {}),
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createFortuneCookieView(context.container, (idx) => {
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
        skin = resolveFortuneCookieSkin(nextSkin);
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
  DEFAULT_FORTUNE_COOKIE_SKIN,
  engineParamsSchema,
  fortuneCookieEngineParamsSchema,
  fortuneCookieManifest,
  resolveFortuneCookieSkin,
  type FortuneCookieEngineParams,
  type FortuneCookieSkinConfig,
} from "./manifest.js";
export {
  FortuneCookieController,
  type FortuneCookieControllerOptions,
  type FortuneCookiePhaseState,
} from "./controller.js";
