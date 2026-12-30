import {
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import { WheelLotteryController } from "./controller.js";
import {
  resolveWheelSkin,
  wheelEngineParamsSchema,
  wheelLotteryManifest,
  type WheelSkinConfig,
} from "./manifest.js";
import {
  WHEEL_BUTTON_RADIUS,
  WHEEL_CENTER_X,
  WHEEL_CENTER_Y,
  createWheelRenderCache,
  renderWheelCanvas,
} from "./renderer.js";

function isPointInsideCenterButton(x: number, y: number): boolean {
  const dx = x - WHEEL_CENTER_X;
  const dy = y - WHEEL_CENTER_Y;
  const hitRadius = WHEEL_BUTTON_RADIUS + 18;
  return dx * dx + dy * dy <= hitRadius * hitRadius;
}

export const wheelLotteryModule: GameModule = {
  manifest: wheelLotteryManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (context.container.style.position === "" || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.touchAction = "manipulation";
    canvas.style.cursor = "pointer";
    canvas.setAttribute("aria-label", wheelLotteryManifest.name);

    context.container.innerHTML = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: wheelLotteryManifest.logicalWidth,
      logicalHeight: wheelLotteryManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });

    let skin: WheelSkinConfig = resolveWheelSkin(context.snapshot.skin);
    let buttonPressed = false;
    let destroyed = false;

    const parsedParams = wheelEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const engineParams = parsedParams.success ? parsedParams.data : {};

    const controller = new WheelLotteryController({
      prizes: context.snapshot.prizes,
      spinDurationSec:
        engineParams.spinDurationMs !== undefined
          ? engineParams.spinDurationMs / 1000
          : undefined,
      extraFullTurns: engineParams.minSpins,
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onPlaySfx: (effect) => {
        audio.play(effect);
      },
    });

    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const syncCanvasSize = (): void => {
      if (!ctx || destroyed) {
        return;
      }
      const rect = context.container.getBoundingClientRect();
      const width = Math.round(rect.width > 0 ? rect.width : 360);
      const height = Math.round(rect.height > 0 ? rect.height : 360);
      const dpr =
        typeof window !== "undefined" && Number.isFinite(window.devicePixelRatio)
          ? window.devicePixelRatio
          : 1;
      if (
        width === lastMeasuredWidth &&
        height === lastMeasuredHeight &&
        dpr === lastMeasuredDpr
      ) {
        return;
      }
      lastMeasuredWidth = width;
      lastMeasuredHeight = height;
      lastMeasuredDpr = dpr;
      scaler.applyToCanvas(canvas, ctx, width, height, dpr);
    };

    const renderCache = createWheelRenderCache();
    let lastRenderedPhaseKey = "";

    const computePhaseKey = (): string => {
      const state = controller.getState();
      const chaseSpeed = state.kind === "spinning" ? 11 : 2.5;
      const bulbPhase = Math.floor(controller.getBulbClockSec() * chaseSpeed) % 2;
      return `${state.kind}:${bulbPhase}:${buttonPressed ? 1 : 0}`;
    };

    const renderFrame = (): void => {
      if (!ctx || destroyed) {
        return;
      }
      lastRenderedPhaseKey = computePhaseKey();
      renderWheelCanvas({
        ctx,
        prizes: controller.getPrizes(),
        state: controller.getState(),
        skin,
        bulbClockSec: controller.getBulbClockSec(),
        buttonPressed,
        cache: renderCache,
      });
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        controller.step(dt);
      },
      render: () => {
        const state = controller.getState();
        if (state.kind !== "spinning" && computePhaseKey() === lastRenderedPhaseKey) {
          return;
        }
        renderFrame();
      },
    });

    const triggerSpinRequest = (): void => {
      if (destroyed) {
        return;
      }
      void audio.unlock();
      controller.requestDraw();
      renderFrame();
    };

    const handlePointerDown = (event: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      const point = scaler.toLogicalPoint(event.clientX, event.clientY, rect);
      if (isPointInsideCenterButton(point.x, point.y)) {
        buttonPressed = true;
        renderFrame();
      }
    };

    const handlePointerUp = (event: PointerEvent): void => {
      const wasPressed = buttonPressed;
      buttonPressed = false;
      const rect = canvas.getBoundingClientRect();
      const point = scaler.toLogicalPoint(event.clientX, event.clientY, rect);
      if (wasPressed && isPointInsideCenterButton(point.x, point.y)) {
        triggerSpinRequest();
        return;
      }
      renderFrame();
    };

    const handlePointerCancel = (): void => {
      if (buttonPressed) {
        buttonPressed = false;
        renderFrame();
      }
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointercancel", handlePointerCancel);
    canvas.addEventListener("pointerleave", handlePointerCancel);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(() => {
        if (destroyed || pendingResizeRaf !== null) {
          return;
        }
        if (win && typeof win.requestAnimationFrame === "function") {
          pendingResizeRaf = win.requestAnimationFrame(() => {
            pendingResizeRaf = null;
            syncCanvasSize();
            renderFrame();
          });
        } else {
          syncCanvasSize();
          renderFrame();
        }
      });
      resizeObserver.observe(context.container);
    }

    syncCanvasSize();
    renderFrame();
    loop.start();

    return {
      start(): void {
        triggerSpinRequest();
      },
      pause(): void {
        loop.pause();
      },
      resume(): void {
        loop.resume();
      },
      reset(): void {
        buttonPressed = false;
        controller.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveWheelSkin(nextSkin);
        renderCache.diskKey = "";
        lastRenderedPhaseKey = "";
        renderFrame();
      },
      dispatch(command: ShellCommand): void {
        if (destroyed) {
          return;
        }
        controller.dispatch(command);
        lastRenderedPhaseKey = "";
        if (loop.getState() === "paused") {
          loop.resume();
        }
        renderFrame();
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        loop.destroy();
        resizeObserver?.disconnect();
        if (pendingResizeRaf !== null && win && typeof win.cancelAnimationFrame === "function") {
          win.cancelAnimationFrame(pendingResizeRaf);
          pendingResizeRaf = null;
        }
        canvas.removeEventListener("pointerdown", handlePointerDown);
        canvas.removeEventListener("pointerup", handlePointerUp);
        canvas.removeEventListener("pointercancel", handlePointerCancel);
        canvas.removeEventListener("pointerleave", handlePointerCancel);
        void audio.dispose();
        if (canvas.parentElement === context.container) {
          context.container.removeChild(canvas);
        }
      },
    };
  },
};

export {
  DEFAULT_WHEEL_SKIN,
  resolveWheelSkin,
  wheelLotteryManifest,
  type WheelSkinConfig,
} from "./manifest.js";
export {
  TWO_PI,
  computeTargetWheelAngle,
  easeOutCubic,
  findPrizeSectorIndex,
  getSectorIndexAtPointer,
  normalizeAngleRad,
  type ComputeTargetWheelAngleInput,
} from "./math.js";
export {
  WheelLotteryController,
  type WheelControllerOptions,
  type WheelPhaseState,
} from "./controller.js";
