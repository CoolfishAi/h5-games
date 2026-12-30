import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { FlowerBloomController } from "./controller.js";
import { flowerBloomEngineParamsSchema, flowerBloomManifest, resolveFlowerBloomSkin, type FlowerBloomSkinConfig } from "./manifest.js";
import { createFlowerBloomView } from "./view.js";

export const flowerBloomModule: GameModule = {
  manifest: flowerBloomManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: FlowerBloomSkinConfig = resolveFlowerBloomSkin(context.snapshot.skin);
    const parsedParams = flowerBloomEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};
    let view: ReturnType<typeof createFlowerBloomView> | null = null;
    const controller = new FlowerBloomController({
      prizes: context.snapshot.prizes,
      durationMs: params.bloomDurationMs,
      onEmit: (event) => { if (!destroyed) context.emit(event); },
      onStateChange: (next) => { if (!destroyed) view?.sync(next, skin); },
    });
    view = createFlowerBloomView(context.container, (idx) => { if (!destroyed) controller.requestDraw(idx); });
    view.sync(controller.getState(), skin);
    return {
      start(): void { if (!destroyed) controller.requestDraw(); },
      pause(): void { controller.setPaused(true); },
      resume(): void { controller.setPaused(false); },
      reset(): void { if (!destroyed) controller.reset(); },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void { skin = resolveFlowerBloomSkin(nextSkin); view?.sync(controller.getState(), skin); },
      dispatch(command: ShellCommand): void { if (!destroyed) controller.dispatch(command); },
      destroy(): void { if (destroyed) return; destroyed = true; controller.destroy(); view?.destroy(); },
    };
  },
};

export { DEFAULT_FLOWER_BLOOM_SKIN, flowerBloomEngineParamsSchema, flowerBloomManifest, resolveFlowerBloomSkin, type FlowerBloomSkinConfig } from "./manifest.js";
export { FlowerBloomController, type FlowerBloomPhaseState } from "./controller.js";
