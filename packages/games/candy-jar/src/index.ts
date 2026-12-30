import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { CandyJarController } from "./controller.js";
import { candyJarEngineParamsSchema, candyJarManifest, resolveCandyJarSkin, type CandyJarSkinConfig } from "./manifest.js";
import { createCandyJarView } from "./view.js";

export const candyJarModule: GameModule = {
  manifest: candyJarManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: CandyJarSkinConfig = resolveCandyJarSkin(context.snapshot.skin);
    const parsedParams = candyJarEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createCandyJarView> | null = null;
    const controller = new CandyJarController({
      prizes: context.snapshot.prizes,
      durationMs: params.shakeDurationMs,
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createCandyJarView(context.container, (idx) => {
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
        skin = resolveCandyJarSkin(nextSkin);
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

export { DEFAULT_CANDY_JAR_SKIN, candyJarEngineParamsSchema, candyJarManifest, resolveCandyJarSkin, type CandyJarSkinConfig } from "./manifest.js";
export { CandyJarController, type CandyJarPhaseState } from "./controller.js";
