import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { RedpacketGrabController } from "./controller.js";
import {
  redpacketGrabEngineParamsSchema,
  redpacketGrabManifest,
  resolveRedpacketGrabSkin,
} from "./manifest.js";
import { createRedpacketGrabView } from "./view.js";

export const redpacketGrabModule: GameModule = {
  manifest: redpacketGrabManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsed = redpacketGrabEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const tearDurationMs = parsed.success
      ? (parsed.data.tearDurationMs ?? 1100)
      : 1100;

    let destroyed = false;
    let view: ReturnType<typeof createRedpacketGrabView> | null = null;

    const controller = new RedpacketGrabController({
      prizes: context.snapshot.prizes,
      tearDurationMs,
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

    view = createRedpacketGrabView({
      container: context.container,
      prizes: context.snapshot.prizes,
      tearDurationMs,
      initialSkin: resolveRedpacketGrabSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onGrab: (envelopeIndex) => {
        controller.requestGrab(envelopeIndex);
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.requestGrab();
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
          view?.applySkin(resolveRedpacketGrabSkin(nextSkin));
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
  ENVELOPE_COUNT,
  RedpacketGrabController,
  resolveRedpacketTargetIndex,
  type RedpacketGrabControllerOptions,
  type RedpacketGrabState,
} from "./controller.js";
export {
  DEFAULT_REDPACKET_GRAB_SKIN,
  engineParamsSchema,
  redpacketGrabEngineParamsSchema,
  redpacketGrabManifest,
  resolveRedpacketGrabSkin,
  type RedpacketGrabEngineParams,
  type RedpacketGrabSkinConfig,
} from "./manifest.js";
