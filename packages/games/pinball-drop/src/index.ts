import {
  AssetLoader,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
  type AssetImageLike,
} from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  pinballDropEngineParamsSchema,
  pinballDropManifest,
  resolvePinballDropSkin,
  type PinballDropSkinConfig,
} from "./manifest.js";
import {
  renderPinballDropCanvas,
  resolvePinballBackdropMode,
} from "./renderer.js";
import {
  createPinballDropSimulation,
  type PinballDropPhase,
} from "./simulation.js";

export function shouldAssignPinballRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptPinballLaunchTrigger(
  phase: PinballDropPhase,
  paused: boolean,
  target?: unknown,
): boolean {
  if (paused || (phase !== "idle" && phase !== "revealed")) {
    return false;
  }
  if (target && typeof target === "object") {
    const el = target as {
      tagName?: string;
      isContentEditable?: boolean;
      getAttribute?: (name: string) => string | null;
      closest?: (selector: string) => unknown;
    };
    if (el.isContentEditable) return false;
    const tag = (el.tagName ?? "").toUpperCase();
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      tag === "BUTTON" ||
      tag === "A"
    ) {
      return false;
    }
    if (el.getAttribute?.("role")?.toLowerCase() === "button") return false;
    if (
      typeof el.closest === "function" &&
      el.closest("button,a,[role='button'],input,textarea,select,[contenteditable]")
    ) {
      return false;
    }
  }
  return true;
}

export const pinballDropModule: GameModule = {
  manifest: pinballDropManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignPinballRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const canvas = doc.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.touchAction = "manipulation";
    canvas.style.userSelect = "none";
    canvas.style.cursor = "pointer";
    canvas.setAttribute("aria-label", pinballDropManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: pinballDropManifest.logicalWidth,
      logicalHeight: pinballDropManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const parsedParams = pinballDropEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createPinballDropSimulation({
      prizes: context.snapshot.prizes.map((p) => ({
        prizeId: p.prizeId,
        label: p.name,
        isMiss: p.kind === "none",
      })),
      ...(params.dropDurationMs !== undefined
        ? { dropDurationMs: params.dropDurationMs }
        : {}),
      ...(params.pegRows !== undefined ? { pegRows: params.pegRows } : {}),
      logicalWidth: pinballDropManifest.logicalWidth,
      logicalHeight: pinballDropManifest.logicalHeight,
    });

    let skin: PinballDropSkinConfig = resolvePinballDropSkin(
      context.snapshot.skin,
    );
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    let pendingPrizeId: PrizeId | null = null;
    let loadSeq = 0;
    let paused = false;
    let destroyed = false;
    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderPinballDropCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: PinballDropSkinConfig): void => {
      const seq = ++loadSeq;
      if (!targetSkin.ballImage) {
        loadedImages = new Map();
        renderFrame();
        return;
      }
      void assetLoader.load({ ballImage: targetSkin.ballImage }).then((report) => {
        if (!destroyed && seq === loadSeq) {
          loadedImages = report.images;
          renderFrame();
        }
      });
    };

    const syncCanvasSize = (): void => {
      if (!ctx || destroyed) return;
      const rect = context.container.getBoundingClientRect();
      const width = Math.round(rect.width > 0 ? rect.width : 340);
      const height = Math.round(rect.height > 0 ? rect.height : 450);
      const rawDpr = win?.devicePixelRatio ?? 1;
      const dpr = Number.isFinite(rawDpr) ? rawDpr : 1;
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

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        const events = sim.step(dt * 1000);
        for (const ev of events) {
          if (destroyed) return;
          if (ev.kind === "peg_hit") {
            audio.play("tick");
          } else {
            const snap = sim.getSnapshot();
            audio.play(snap.outcome === "win" ? "win" : "tick");
            context.emit({ kind: "reveal_complete", prizeId: pendingPrizeId });
          }
        }
      },
      render: () => {
        renderFrame();
      },
    });

    const triggerLaunch = (target?: unknown): void => {
      const snap = sim.getSnapshot();
      if (!shouldAcceptPinballLaunchTrigger(snap.phase, paused, target)) {
        return;
      }
      if (!sim.requestLaunch()) return;
      void audio.unlock();
      audio.play("tick");
      context.emit({ kind: "draw_request", source: "wheel_spin" });
      renderFrame();
    };

    const handleClick = (): void => {
      triggerLaunch();
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code === "Space" || event.code === "Enter") {
        const snap = sim.getSnapshot();
        if (shouldAcceptPinballLaunchTrigger(snap.phase, paused, event.target)) {
          event.preventDefault();
          triggerLaunch(event.target);
        }
      }
    };

    canvas.addEventListener("click", handleClick);
    win?.addEventListener("keydown", handleKeyDown);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(() => {
        if (destroyed || pendingResizeRaf !== null) return;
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

    loadSkinImages(skin);
    syncCanvasSize();
    loop.start();
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        sim.setPaused(false);
        if (loop.getState() === "paused") {
          loop.resume();
        } else if (loop.getState() === "idle") {
          loop.start();
        }
        triggerLaunch();
      },
      pause(): void {
        paused = true;
        sim.setPaused(true);
        loop.pause();
      },
      resume(): void {
        paused = false;
        sim.setPaused(false);
        if (loop.getState() === "paused") {
          loop.resume();
        }
      },
      reset(): void {
        paused = false;
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolvePinballDropSkin(nextSkin);
        loadSkinImages(skin);
        renderFrame();
      },
      dispatch(command: ShellCommand): void {
        if (destroyed) return;
        if (command.kind === "reveal_draw") {
          void audio.unlock();
          paused = false;
          sim.setPaused(false);
          if (sim.beginDrop(command.prizeId, command.outcome.kind)) {
            pendingPrizeId = command.prizeId;
          }
          if (loop.getState() === "paused") {
            loop.resume();
          } else if (loop.getState() === "idle") {
            loop.start();
          }
          renderFrame();
        }
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        resizeObserver?.disconnect();
        if (
          pendingResizeRaf !== null &&
          win &&
          typeof win.cancelAnimationFrame === "function"
        ) {
          win.cancelAnimationFrame(pendingResizeRaf);
          pendingResizeRaf = null;
        }
        canvas.removeEventListener("click", handleClick);
        win?.removeEventListener("keydown", handleKeyDown);
        assetLoader.clear();
        void audio.dispose();
        if (canvas.parentElement === context.container) {
          context.container.removeChild(canvas);
        }
      },
    };
  },
};

export {
  DEFAULT_PINBALL_DROP_SKIN,
  engineParamsSchema,
  pinballDropEngineParamsSchema,
  pinballDropManifest,
  resolvePinballDropSkin,
  type PinballDropEngineParams,
  type PinballDropSkinConfig,
} from "./manifest.js";
export {
  resolvePinballBackdropMode,
  type PinballBackdropMode,
} from "./renderer.js";
export {
  createPinballDropSimulation,
  type PinballDropPhase,
  type PinballDropSimConfig,
  type PinballDropSimulation,
  type PinballDropSnapshot,
  type PinballPeg,
  type PinballPocket,
  type PinballPrizeSlot,
  type PinballStepEvent,
} from "./simulation.js";
