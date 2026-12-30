import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { FirecrackerPopController } from "./controller.js";
import { firecrackerPopEngineParamsSchema, firecrackerPopManifest, resolveFirecrackerPopSkin, type FirecrackerPopSkinConfig } from "./manifest.js";
import { createFirecrackerPopView } from "./view.js";

export const firecrackerPopModule: GameModule = {
  manifest: firecrackerPopManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: FirecrackerPopSkinConfig = resolveFirecrackerPopSkin(context.snapshot.skin);
    const parsedParams = firecrackerPopEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createFirecrackerPopView> | null = null;
    const controller = new FirecrackerPopController({
      prizes: context.snapshot.prizes,
      durationMs: params.fuseDurationMs,
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createFirecrackerPopView(context.container, (idx) => {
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
        skin = resolveFirecrackerPopSkin(nextSkin);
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

export { DEFAULT_FIRECRACKER_POP_SKIN, firecrackerPopEngineParamsSchema, firecrackerPopManifest, resolveFirecrackerPopSkin, type FirecrackerPopSkinConfig } from "./manifest.js";
export { FirecrackerPopController, type FirecrackerPopPhaseState } from "./controller.js";
