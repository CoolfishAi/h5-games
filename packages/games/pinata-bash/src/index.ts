import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { PinataBashController } from "./controller.js";
import { pinataBashEngineParamsSchema, pinataBashManifest, resolvePinataBashSkin, type PinataBashSkinConfig } from "./manifest.js";
import { createPinataBashView } from "./view.js";

export const pinataBashModule: GameModule = {
  manifest: pinataBashManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: PinataBashSkinConfig = resolvePinataBashSkin(context.snapshot.skin);
    const parsedParams = pinataBashEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};
    let view: ReturnType<typeof createPinataBashView> | null = null;
    const controller = new PinataBashController({
      prizes: context.snapshot.prizes,
      durationMs: params.bashDurationMs,
      onEmit: (event) => { if (!destroyed) context.emit(event); },
      onStateChange: (next) => { if (!destroyed) view?.sync(next, skin); },
    });
    view = createPinataBashView(context.container, (idx) => { if (!destroyed) controller.requestDraw(idx); });
    view.sync(controller.getState(), skin);
    return {
      start(): void { if (!destroyed) controller.requestDraw(); },
      pause(): void { controller.setPaused(true); },
      resume(): void { controller.setPaused(false); },
      reset(): void { if (!destroyed) controller.reset(); },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void { skin = resolvePinataBashSkin(nextSkin); view?.sync(controller.getState(), skin); },
      dispatch(command: ShellCommand): void { if (!destroyed) controller.dispatch(command); },
      destroy(): void { if (destroyed) return; destroyed = true; controller.destroy(); view?.destroy(); },
    };
  },
};

export { DEFAULT_PINATA_BASH_SKIN, pinataBashEngineParamsSchema, pinataBashManifest, resolvePinataBashSkin, type PinataBashSkinConfig } from "./manifest.js";
export { PinataBashController, type PinataBashPhaseState } from "./controller.js";
