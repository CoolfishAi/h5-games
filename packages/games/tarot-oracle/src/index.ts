import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { TarotOracleController } from "./controller.js";
import { tarotOracleEngineParamsSchema, tarotOracleManifest, resolveTarotOracleSkin, type TarotOracleSkinConfig } from "./manifest.js";
import { createTarotOracleView } from "./view.js";

export const tarotOracleModule: GameModule = {
  manifest: tarotOracleManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: TarotOracleSkinConfig = resolveTarotOracleSkin(context.snapshot.skin);
    const parsedParams = tarotOracleEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};

    let view: ReturnType<typeof createTarotOracleView> | null = null;
    const controller = new TarotOracleController({
      prizes: context.snapshot.prizes,
      durationMs: params.flipDurationMs,
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) view?.sync(next, skin);
      },
    });

    view = createTarotOracleView(context.container, (idx) => {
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
        if (destroyed) {
          return;
        }
        skin = resolveTarotOracleSkin(nextSkin);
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

export { DEFAULT_TAROT_ORACLE_SKIN, tarotOracleEngineParamsSchema, tarotOracleManifest, resolveTarotOracleSkin, type TarotOracleSkinConfig } from "./manifest.js";
export { TarotOracleController, type TarotOraclePhaseState } from "./controller.js";
