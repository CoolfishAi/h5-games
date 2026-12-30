import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { ColorStroopController } from "./controller.js";
import {
  colorStroopEngineParamsSchema,
  colorStroopManifest,
  resolveColorStroopSkin,
} from "./manifest.js";
import { createColorStroopView } from "./view.js";

export const colorStroopModule: GameModule = {
  manifest: colorStroopManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = colorStroopEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;

    let destroyed = false;
    let view: ReturnType<typeof createColorStroopView> | null = null;

    const controller = new ColorStroopController({
      durationSec,
      ...(params.correctPoints !== undefined
        ? { correctPoints: params.correctPoints }
        : {}),
      ...(params.wrongPenalty !== undefined
        ? { wrongPenalty: params.wrongPenalty }
        : {}),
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

    view = createColorStroopView({
      container: context.container,
      initialSkin: resolveColorStroopSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onPickColor: (colorId) => {
        controller.pickColor(colorId);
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
        // Muted state handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveColorStroopSkin(nextSkin));
        }
      },
      dispatch(_command: ShellCommand): void {
        // Score engine does not consume reveal_draw commands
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
  ColorStroopController,
  STROOP_COLORS,
  buildStroopRound,
  type ColorStroopControllerOptions,
  type ColorStroopState,
  type StroopColorId,
  type StroopColorSpec,
  type StroopRound,
} from "./controller.js";
export {
  DEFAULT_COLOR_STROOP_SKIN,
  colorStroopEngineParamsSchema,
  colorStroopManifest,
  engineParamsSchema,
  resolveColorStroopSkin,
  type ColorStroopEngineParams,
  type ColorStroopSkinConfig,
} from "./manifest.js";
