import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { LuckyCardPackController } from "./controller.js";
import {
  luckyCardPackEngineParamsSchema,
  luckyCardPackManifest,
  resolveLuckyCardPackSkin,
} from "./manifest.js";
import { createLuckyCardPackView } from "./view.js";

export const luckyCardPackModule: GameModule = {
  manifest: luckyCardPackManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsed = luckyCardPackEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const ripDurationMs = parsed.success
      ? (parsed.data.ripDurationMs ?? 1200)
      : 1200;

    let destroyed = false;
    let view: ReturnType<typeof createLuckyCardPackView> | null = null;

    const controller = new LuckyCardPackController({
      prizes: context.snapshot.prizes,
      ripDurationMs,
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onStateChange: (nextState) => {
        if (!destroyed) {
          view?.renderState(nextState);
        }
      },
    });

    view = createLuckyCardPackView({
      container: context.container,
      ripDurationMs,
      initialSkin: resolveLuckyCardPackSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onRip: () => {
        controller.requestRip();
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.requestRip();
        }
      },
      pause(): void {
        if (!destroyed) {
          controller.setPaused(true);
        }
      },
      resume(): void {
        if (!destroyed) {
          controller.setPaused(false);
        }
      },
      reset(): void {
        if (!destroyed) {
          controller.reset();
        }
      },
      setMuted(_muted: boolean): void {
        // DOM lottery visual feedback only
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveLuckyCardPackSkin(nextSkin));
        }
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) {
          controller.dispatch(command);
        }
      },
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

export {
  LuckyCardPackController,
  resolveCardPrizeLabel,
  resolveCardRarity,
  type CardRarity,
  type LuckyCardPackControllerOptions,
  type LuckyCardPackState,
} from "./controller.js";
export {
  DEFAULT_LUCKY_CARD_PACK_SKIN,
  engineParamsSchema,
  luckyCardPackEngineParamsSchema,
  luckyCardPackManifest,
  resolveLuckyCardPackSkin,
  type LuckyCardPackEngineParams,
  type LuckyCardPackSkinConfig,
} from "./manifest.js";
