import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { MoneyCountController } from "./controller.js";
import {
  moneyCountEngineParamsSchema,
  moneyCountManifest,
  resolveMoneyCountSkin,
} from "./manifest.js";
import { createMoneyCountView } from "./view.js";

export const moneyCountModule: GameModule = {
  manifest: moneyCountManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = moneyCountEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 15;
    const minSwipePx = params.minSwipePx ?? 28;

    let destroyed = false;
    let view: ReturnType<typeof createMoneyCountView> | null = null;

    const controller = new MoneyCountController({
      durationSec,
      pointsPerNote: params.pointsPerNote ?? 10,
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

    view = createMoneyCountView({
      container: context.container,
      initialSkin: resolveMoneyCountSkin(context.snapshot.skin),
      initialState: controller.getState(),
      minSwipePx,
      isActive: () => controller.isActive(),
      onCountNote: () => {
        if (controller.countNote()) {
          view?.triggerFlyEffect();
        }
      },
    });

    return {
      start(): void {
        controller.start();
      },
      pause(): void {
        controller.pause();
      },
      resume(): void {
        controller.resume();
      },
      reset(): void {
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // Handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveMoneyCountSkin(nextSkin));
        }
      },
      dispatch(_command: ShellCommand): void {
        // Score mode draw result handled by shell
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        controller.destroy();
        view?.destroy();
        view = null;
      },
    };
  },
};

export {
  MoneyCountController,
  type MoneyCountControllerOptions,
  type MoneyCountState,
} from "./controller.js";
export {
  DEFAULT_MONEY_COUNT_SKIN,
  engineParamsSchema,
  moneyCountEngineParamsSchema,
  moneyCountManifest,
  resolveMoneyCountSkin,
  type MoneyCountEngineParams,
  type MoneyCountSkinConfig,
} from "./manifest.js";
