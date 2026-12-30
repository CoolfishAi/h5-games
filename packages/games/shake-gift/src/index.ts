import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  ShakeGiftController,
  isShakeAccelerationExceeded,
} from "./controller.js";
import {
  resolveShakeGiftSkin,
  shakeGiftEngineParamsSchema,
  shakeGiftManifest,
} from "./manifest.js";
import { createShakeGiftView } from "./view.js";

interface DeviceMotionWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

export const shakeGiftModule: GameModule = {
  manifest: shakeGiftManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const parsedParams = shakeGiftEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const shakeDurationMs = parsedParams.success
      ? (parsedParams.data.shakeDurationMs ?? 1100)
      : 1100;

    const win = context.container.ownerDocument.defaultView;
    const motionCtor =
      typeof DeviceMotionEvent !== "undefined"
        ? (DeviceMotionEvent as unknown as DeviceMotionWithPermission)
        : undefined;
    const canRequestMotionPermission =
      typeof motionCtor?.requestPermission === "function";

    let destroyed = false;
    let lastShakeMs = 0;
    let view: ReturnType<typeof createShakeGiftView> | null = null;

    const controller = new ShakeGiftController({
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

    const handleDeviceMotion = (event: DeviceMotionEvent): void => {
      if (destroyed) {
        return;
      }
      const now = Date.now();
      if (now - lastShakeMs < 1200) {
        return;
      }
      const acc = event.accelerationIncludingGravity ?? event.acceleration;
      if (acc && isShakeAccelerationExceeded(acc.x, acc.y, acc.z)) {
        lastShakeMs = now;
        controller.triggerShake();
      }
    };

    if (win && typeof win.addEventListener === "function") {
      win.addEventListener("devicemotion", handleDeviceMotion);
    }

    view = createShakeGiftView({
      container: context.container,
      initialSkin: resolveShakeGiftSkin(context.snapshot.skin),
      initialState: controller.getState(),
      onShakeClick: () => {
        controller.triggerShake();
      },
      canRequestMotionPermission,
      onRequestMotionPermission: async () => {
        try {
          await motionCtor?.requestPermission?.();
        } catch {
          // Ignore denied permission cleanly; tap CTA remains available
        }
      },
    });

    return {
      start(): void {
        controller.triggerShake();
      },
      pause(): void {
        controller.setPaused(true);
      },
      resume(): void {
        controller.setPaused(false);
      },
      reset(): void {
        controller.reset();
      },
      setMuted(_muted: boolean): void {
        // Muted state handled by shell
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (!destroyed) {
          view?.applySkin(resolveShakeGiftSkin(nextSkin));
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
        if (win && typeof win.removeEventListener === "function") {
          win.removeEventListener("devicemotion", handleDeviceMotion);
        }
        controller.destroy();
        view?.destroy();
        view = null;
      },
    };
  },
};

export {
  SHAKE_ACCELERATION_THRESHOLD,
  ShakeGiftController,
  isShakeAccelerationExceeded,
  type ShakeGiftControllerOptions,
  type ShakeGiftState,
} from "./controller.js";
export {
  DEFAULT_SHAKE_GIFT_SKIN,
  engineParamsSchema,
  resolveShakeGiftSkin,
  shakeGiftEngineParamsSchema,
  shakeGiftManifest,
  type ShakeGiftEngineParams,
  type ShakeGiftSkinConfig,
} from "./manifest.js";
