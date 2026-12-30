import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { MagicHatController } from "./controller.js";
import { magicHatEngineParamsSchema, magicHatManifest, resolveMagicHatSkin, type MagicHatSkinConfig } from "./manifest.js";
import { createMagicHatView } from "./view.js";

export const magicHatModule: GameModule = {
  manifest: magicHatManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: MagicHatSkinConfig = resolveMagicHatSkin(context.snapshot.skin);
    const parsedParams = magicHatEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createMagicHatView> | null = null;
    const controller = new MagicHatController({
      prizes: context.snapshot.prizes,
      durationMs: params.magicDurationMs,
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createMagicHatView(context.container, (idx) => {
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
        skin = resolveMagicHatSkin(nextSkin);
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

export { DEFAULT_MAGIC_HAT_SKIN, magicHatEngineParamsSchema, magicHatManifest, resolveMagicHatSkin, type MagicHatSkinConfig } from "./manifest.js";
export { MagicHatController, type MagicHatPhaseState } from "./controller.js";
