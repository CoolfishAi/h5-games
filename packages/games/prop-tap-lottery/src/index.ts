import { AudioController } from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { createLotteryController } from "@h5-games/dom-kit";
import {
  propTapLotteryEngineParamsSchema,
  propTapLotteryManifest,
  resolvePropTapLotterySkin,
  type PropTapLotterySkinConfig,
} from "./manifest.js";
import { createPropTapView } from "./view.js";

export const propTapLotteryModule: GameModule = {
  manifest: propTapLotteryManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    let destroyed = false;
    let skin: PropTapLotterySkinConfig = resolvePropTapLotterySkin(
      context.snapshot.skin,
    );

    const parsedParams = propTapLotteryEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success
      ? parsedParams.data
      : { animPreset: "shake" as const };
    const durationMs = params.revealDurationMs ?? 1300;

    const triggerDraw = (): void => {
      if (destroyed) {
        return;
      }
      void audio.unlock();
      if (controller.requestDraw()) {
        audio.play("tick");
      }
    };

    const view = createPropTapView({
      container: context.container,
      animPreset: params.animPreset,
      durationMs,
      ...(params.propAlt !== undefined ? { propAlt: params.propAlt } : {}),
      ...(params.idleHint !== undefined ? { idleHint: params.idleHint } : {}),
      ...(params.animatingHint !== undefined
        ? { animatingHint: params.animatingHint }
        : {}),
      onTrigger: triggerDraw,
    });

    const controller = createLotteryController({
      durationMs,
      onEmit: (event) => {
        if (destroyed) {
          return;
        }
        if (event.kind === "reveal_complete") {
          const state = controller.getState();
          if (state.kind === "revealed") {
            audio.play(state.outcome.kind === "win" ? "win" : "lose");
          }
        }
        context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) {
          view.sync(next, skin);
        }
      },
    });

    view.sync(controller.getState(), skin);

    return {
      start(): void {
        triggerDraw();
      },
      pause(): void {
        controller.setPaused(true);
      },
      resume(): void {
        controller.setPaused(false);
      },
      reset(): void {
        if (!destroyed) {
          controller.reset();
        }
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) {
          return;
        }
        skin = resolvePropTapLotterySkin(nextSkin);
        view.sync(controller.getState(), skin);
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) {
          controller.dispatch(command);
        }
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        controller.destroy();
        view.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_PROP_TAP_LOTTERY_SKIN,
  propTapAnimPresetSchema,
  propTapLotteryEngineParamsSchema,
  engineParamsSchema,
  propTapLotteryManifest,
  resolvePropTapLotterySkin,
  type PropTapAnimPreset,
  type PropTapLotteryEngineParams,
  type PropTapLotterySkinConfig,
} from "./manifest.js";
