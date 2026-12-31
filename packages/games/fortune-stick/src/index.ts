import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  FortuneStickController,
  resolveFortuneBlessing,
} from "./controller.js";
import {
  fortuneStickEngineParamsSchema,
  fortuneStickManifest,
  resolveFortuneStickSkin,
} from "./manifest.js";
import { createFortuneStickView } from "./view.js";

export const fortuneStickModule: GameModule = {
  manifest: fortuneStickManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = fortuneStickEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const shakeDurationMs = parsedParams.success
      ? (parsedParams.data.shakeDurationMs ?? 1200)
      : 1200;

    let destroyed = false;
    let view: ReturnType<typeof createFortuneStickView> | null = null;

    const controller = new FortuneStickController({
      shakeDurationMs,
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

    view = createFortuneStickView({
      container: context.container,
      initialSkin: resolveFortuneStickSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onDrawStick: () => {
        controller.drawStick();
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.drawStick();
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
        // Handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveFortuneStickSkin(nextSkin));
        }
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
        view?.destroy();
        view = null;
      },
    };
  },
};

export {
  FortuneStickController,
  resolveFortuneBlessing,
  type FortuneBlessing,
  type FortuneStickControllerOptions,
  type FortuneStickState,
} from "./controller.js";
export {
  DEFAULT_FORTUNE_STICK_SKIN,
  engineParamsSchema,
  fortuneStickEngineParamsSchema,
  fortuneStickManifest,
  resolveFortuneStickSkin,
  type FortuneStickEngineParams,
  type FortuneStickSkinConfig,
} from "./manifest.js";
