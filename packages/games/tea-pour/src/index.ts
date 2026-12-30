import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { TeaPourController } from "./controller.js";
import { teaPourEngineParamsSchema, teaPourManifest, resolveTeaPourSkin, type TeaPourSkinConfig } from "./manifest.js";
import { createTeaPourView } from "./view.js";

export const teaPourModule: GameModule = {
  manifest: teaPourManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: TeaPourSkinConfig = resolveTeaPourSkin(context.snapshot.skin);
    const parsedParams = teaPourEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};
    let view: ReturnType<typeof createTeaPourView> | null = null;
    const controller = new TeaPourController({
      prizes: context.snapshot.prizes,
      durationMs: params.shakeDurationMs,
      onEmit: (event) => { if (!destroyed) context.emit(event); },
      onStateChange: (next) => { if (!destroyed) view?.sync(next, skin); },
    });
    view = createTeaPourView(context.container, (idx) => { if (!destroyed) controller.requestDraw(idx); });
    view.sync(controller.getState(), skin);
    return {
      start(): void { if (!destroyed) controller.requestDraw(); },
      pause(): void { controller.setPaused(true); },
      resume(): void { controller.setPaused(false); },
      reset(): void { if (!destroyed) controller.reset(); },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void { skin = resolveTeaPourSkin(nextSkin); view?.sync(controller.getState(), skin); },
      dispatch(command: ShellCommand): void { if (!destroyed) controller.dispatch(command); },
      destroy(): void { if (destroyed) return; destroyed = true; controller.destroy(); view?.destroy(); },
    };
  },
};

export { DEFAULT_TEA_POUR_SKIN, teaPourEngineParamsSchema, teaPourManifest, resolveTeaPourSkin, type TeaPourSkinConfig } from "./manifest.js";
export { TeaPourController, type TeaPourPhaseState } from "./controller.js";
