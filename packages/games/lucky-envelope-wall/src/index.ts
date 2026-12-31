import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { LuckyEnvelopeWallController } from "./controller.js";
import { luckyEnvelopeWallEngineParamsSchema, luckyEnvelopeWallManifest, resolveLuckyEnvelopeWallSkin, type LuckyEnvelopeWallSkinConfig } from "./manifest.js";
import { createLuckyEnvelopeWallView } from "./view.js";

export const luckyEnvelopeWallModule: GameModule = {
  manifest: luckyEnvelopeWallManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    let destroyed = false;
    let skin: LuckyEnvelopeWallSkinConfig = resolveLuckyEnvelopeWallSkin(context.snapshot.skin);
    const parsedParams = luckyEnvelopeWallEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};
    let view: ReturnType<typeof createLuckyEnvelopeWallView> | null = null;
    const controller = new LuckyEnvelopeWallController({
      prizes: context.snapshot.prizes,
      durationMs: params.openDurationMs,
      onEmit: (event) => { if (!destroyed) context.emit(event); },
      onStateChange: (next) => { if (!destroyed) view?.sync(next, skin); },
    });
    view = createLuckyEnvelopeWallView(context.container, (idx) => { if (!destroyed) controller.requestDraw(idx); });
    view.sync(controller.getState(), skin);
    return {
      start(): void { if (!destroyed) controller.requestDraw(); },
      pause(): void { if (!destroyed) controller.setPaused(true); },
      resume(): void { if (!destroyed) controller.setPaused(false); },
      reset(): void { if (!destroyed) controller.reset(); },
      setMuted(_muted: boolean): void {},
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveLuckyEnvelopeWallSkin(nextSkin);
        view?.sync(controller.getState(), skin);
      },
      dispatch(command: ShellCommand): void { if (!destroyed) controller.dispatch(command); },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        controller.destroy();
        view?.destroy();
        view = null;
      },
    };
  },
};

export { DEFAULT_LUCKY_ENVELOPE_WALL_SKIN, luckyEnvelopeWallEngineParamsSchema, luckyEnvelopeWallManifest, resolveLuckyEnvelopeWallSkin, type LuckyEnvelopeWallSkinConfig } from "./manifest.js";
export { LuckyEnvelopeWallController, type LuckyEnvelopeWallPhaseState } from "./controller.js";
