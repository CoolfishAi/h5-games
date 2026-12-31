import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { LanternRiddleController } from "./controller.js";
import {
  lanternRiddleEngineParamsSchema,
  lanternRiddleManifest,
  resolveLanternRiddleSkin,
} from "./manifest.js";
import { createLanternRiddleView } from "./view.js";

export const lanternRiddleModule: GameModule = {
  manifest: lanternRiddleManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsed = lanternRiddleEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const revealDurationMs = parsed.success
      ? (parsed.data.revealDurationMs ?? 1100)
      : 1100;

    let destroyed = false;
    let view: ReturnType<typeof createLanternRiddleView> | null = null;

    const controller = new LanternRiddleController({
      prizes: context.snapshot.prizes,
      revealDurationMs,
      onEmit: (event) => {
        if (!destroyed) context.emit(event);
      },
      onStateChange: (nextState) => {
        if (!destroyed) view?.renderState(nextState);
      },
    });

    view = createLanternRiddleView({
      container: context.container,
      revealDurationMs,
      initialSkin: resolveLanternRiddleSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onPick: (optIdx) => {
        controller.requestReveal(optIdx);
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.requestReveal();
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
          view?.applySkin(resolveLanternRiddleSkin(nextSkin));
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
  FESTIVE_RIDDLES,
  LANTERN_FEEDBACK_TEXT,
  LanternRiddleController,
  resolveLanternRiddlePrizeIndex,
  type FestiveRiddle,
  type LanternRiddleControllerOptions,
  type LanternRiddleState,
} from "./controller.js";
export {
  DEFAULT_LANTERN_RIDDLE_SKIN,
  engineParamsSchema,
  lanternRiddleEngineParamsSchema,
  lanternRiddleManifest,
  resolveLanternRiddleSkin,
  type LanternRiddleEngineParams,
  type LanternRiddleSkinConfig,
} from "./manifest.js";
