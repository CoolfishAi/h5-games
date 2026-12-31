import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { RingTossController } from "./controller.js";
import {
  resolveRingTossSkin,
  ringTossEngineParamsSchema,
  ringTossManifest,
} from "./manifest.js";
import { createRingTossView } from "./view.js";

export const ringTossModule: GameModule = {
  manifest: ringTossManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsed = ringTossEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const tossDurationMs = parsed.success
      ? (parsed.data.tossDurationMs ?? 1300)
      : 1300;

    let destroyed = false;
    let view: ReturnType<typeof createRingTossView> | null = null;

    const controller = new RingTossController({
      prizes: context.snapshot.prizes,
      tossDurationMs,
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

    view = createRingTossView({
      container: context.container,
      prizes: context.snapshot.prizes,
      tossDurationMs,
      initialSkin: resolveRingTossSkin(context.snapshot.skin),
      initialState: controller.getState(),
      muted: context.muted,
      onToss: (aimIndex) => {
        controller.requestToss(aimIndex);
      },
    });

    return {
      start(): void {
        if (!destroyed) {
          controller.requestToss();
        }
      },
      pause(): void {
        controller.setPaused(true);
        view?.setPaused(true);
      },
      resume(): void {
        controller.setPaused(false);
        view?.setPaused(false);
      },
      reset(): void {
        if (!destroyed) {
          controller.reset();
        }
      },
      setMuted(muted: boolean): void {
        view?.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveRingTossSkin(nextSkin));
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
  RingTossController,
  resolveRingTossTargetIndex,
  type RingTossControllerOptions,
  type RingTossState,
} from "./controller.js";
export {
  DEFAULT_RING_TOSS_SKIN,
  engineParamsSchema,
  resolveRingTossSkin,
  ringTossEngineParamsSchema,
  ringTossManifest,
  type RingTossEngineParams,
  type RingTossSkinConfig,
} from "./manifest.js";
export {
  RING_LAUNCH_X,
  RING_LAUNCH_Y,
  RING_TOSS_LOGICAL_HEIGHT,
  RING_TOSS_LOGICAL_WIDTH,
  computeRingTossPedestals,
  createRingTossPhysicsStage,
  hitTestRingTossPedestal,
  isInsideLaunchRing,
  renderRingTossCanvas,
  shortRingTossPrizeName,
  type RingTossPedestal,
  type RingTossPhysicsEvent,
  type RingTossPhysicsStage,
  type RingTossPhysicsStageOptions,
  type RingTossRenderArgs,
  type RingTossStageSnapshot,
} from "./physics-stage.js";
