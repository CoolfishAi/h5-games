import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { MathBlitzController } from "./controller.js";
import {
  mathBlitzEngineParamsSchema,
  mathBlitzManifest,
  resolveMathBlitzSkin,
} from "./manifest.js";
import { createMathBlitzView } from "./view.js";

export const mathBlitzModule: GameModule = {
  manifest: mathBlitzManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = mathBlitzEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;

    let destroyed = false;
    let view: ReturnType<typeof createMathBlitzView> | null = null;

    const controller = new MathBlitzController({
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

    view = createMathBlitzView({
      container: context.container,
      initialSkin: resolveMathBlitzSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onSubmitChoice: (choice) => {
        controller.submitAnswer(choice);
      },
      onSubmitIndex: (index) => {
        controller.submitChoiceByIndex(index);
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
          view?.applySkin(resolveMathBlitzSkin(nextSkin));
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
  MathBlitzController,
  buildMathRound,
  type MathBlitzControllerOptions,
  type MathBlitzState,
  type MathOperator,
  type MathRound,
} from "./controller.js";
export {
  DEFAULT_MATH_BLITZ_SKIN,
  engineParamsSchema,
  mathBlitzEngineParamsSchema,
  mathBlitzManifest,
  resolveMathBlitzSkin,
  type MathBlitzEngineParams,
  type MathBlitzSkinConfig,
} from "./manifest.js";
