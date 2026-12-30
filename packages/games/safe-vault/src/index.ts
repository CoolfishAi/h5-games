import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { SafeVaultController } from "./controller.js";
import { safeVaultEngineParamsSchema, safeVaultManifest, resolveSafeVaultSkin, type SafeVaultSkinConfig } from "./manifest.js";
import { createSafeVaultView } from "./view.js";

export const safeVaultModule: GameModule = {
  manifest: safeVaultManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: SafeVaultSkinConfig = resolveSafeVaultSkin(context.snapshot.skin);
    const parsedParams = safeVaultEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};
    let view: ReturnType<typeof createSafeVaultView> | null = null;
    const controller = new SafeVaultController({
      prizes: context.snapshot.prizes,
      durationMs: params.unlockDurationMs,
      onEmit: (event) => { if (!destroyed) context.emit(event); },
      onStateChange: (next) => { if (!destroyed) view?.sync(next, skin); },
    });
    view = createSafeVaultView(context.container, (idx) => { if (!destroyed) controller.requestDraw(idx); });
    view.sync(controller.getState(), skin);
    return {
      start(): void { if (!destroyed) controller.requestDraw(); },
      pause(): void { controller.setPaused(true); },
      resume(): void { controller.setPaused(false); },
      reset(): void { if (!destroyed) controller.reset(); },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void { skin = resolveSafeVaultSkin(nextSkin); view?.sync(controller.getState(), skin); },
      dispatch(command: ShellCommand): void { if (!destroyed) controller.dispatch(command); },
      destroy(): void { if (destroyed) return; destroyed = true; controller.destroy(); view?.destroy(); },
    };
  },
};

export { DEFAULT_SAFE_VAULT_SKIN, safeVaultEngineParamsSchema, safeVaultManifest, resolveSafeVaultSkin, type SafeVaultSkinConfig } from "./manifest.js";
export { SafeVaultController, type SafeVaultPhaseState } from "./controller.js";
