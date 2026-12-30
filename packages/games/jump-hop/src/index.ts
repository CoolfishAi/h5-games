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
  ShellCommand,
} from "@h5-games/contract";
import {
  jumpHopEngineParamsSchema,
  jumpHopManifest,
  resolveJumpHopSkin,
  type JumpHopSkinConfig,
} from "./manifest.js";
import {
  renderJumpHopCanvas,
  resolveJumpHopBackdropMode,
} from "./renderer.js";
import {
  createJumpHopSimulation,
  type JumpHopStatus,
} from "./simulation.js";

export function shouldAssignJumpHopRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptJumpHopInput(
  status: JumpHopStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) return false;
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

export const jumpHopModule: GameModule = {
  manifest: jumpHopManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignJumpHopRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const canvas = doc.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.touchAction = "none";
    canvas.style.userSelect = "none";
    canvas.setAttribute("aria-label", jumpHopManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: jumpHopManifest.logicalWidth,
      logicalHeight: jumpHopManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = jumpHopEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createJumpHopSimulation({
      logicalWidth: jumpHopManifest.logicalWidth,
      logicalHeight: jumpHopManifest.logicalHeight,
      durationSec,
      ...(params.landPoints !== undefined ? { landPoints: params.landPoints } : {}),
      ...(params.centerPoints !== undefined
        ? { centerPoints: params.centerPoints }
        : {}),
      ...(params.chargeSpeed !== undefined
        ? { chargeSpeed: params.chargeSpeed }
        : {}),
    });

    let skin: JumpHopSkinConfig = resolveJumpHopSkin(context.snapshot.skin);
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    let loadSeq = 0;
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let holdingSpace = false;
    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderJumpHopCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: JumpHopSkinConfig): void => {
      const seq = ++loadSeq;
      if (!targetSkin.mascotImage) {
        loadedImages = new Map();
        renderFrame();
        return;
      }
      void assetLoader
        .load({ mascotImage: targetSkin.mascotImage })
        .then((report) => {
          if (!destroyed && seq === loadSeq) {
            loadedImages = report.images;
            renderFrame();
          }
        });
    };

    const syncCanvasSize = (): void => {
      if (!ctx || destroyed) return;
      const rect = context.container.getBoundingClientRect();
      const width = Math.round(rect.width > 0 ? rect.width : 375);
      const height = Math.round(rect.height > 0 ? rect.height : 560);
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
          if (ev.kind === "landed") {
            audio.play(ev.center ? "win" : "catch");
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
          } else if (ev.kind === "fell") {
            audio.play("lose");
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: 0,
            });
          } else {
            context.emit({
              kind: "progress",
              remainingMs: 0,
              elapsedMs: ev.durationMs,
              progress: 1,
            });
            context.emit({
              kind: "finish",
              score: ev.score,
              durationMs: ev.durationMs,
              metrics: ev.metrics,
            });
          }
        }
        const snap = sim.getSnapshot();
        if (
          snap.status === "running" &&
          (lastProgressEmitSec < 0 ||
            snap.elapsedSec - lastProgressEmitSec >= 0.1)
        ) {
          lastProgressEmitSec = snap.elapsedSec;
          const elapsedMs = Math.round(snap.elapsedSec * 1000);
          const totalMs = Math.round(snap.durationSec * 1000);
          context.emit({
            kind: "progress",
            remainingMs: snap.remainingMs,
            elapsedMs,
            progress: totalMs > 0 ? Math.min(1, elapsedMs / totalMs) : 1,
          });
        }
      },
      render: () => {
        renderFrame();
        if (sim.getSnapshot().status !== "running") {
          loop.pause();
        }
      },
    });

    const handlePointerDown = (): void => {
      if (!shouldAcceptJumpHopInput(sim.getSnapshot().status, paused)) return;
      void audio.unlock();
      sim.beginCharge();
    };

    const handlePointerUp = (): void => {
      if (!shouldAcceptJumpHopInput(sim.getSnapshot().status, paused)) return;
      if (sim.releaseJump()) {
        audio.play("tick");
      }
    };

    const handlePointerCancel = (): void => {
      if (sim.getSnapshot().jumperPhase === "charging") {
        sim.releaseJump();
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code === "Space") {
        if (
          shouldAcceptJumpHopInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          event.preventDefault();
          if (!event.repeat && !holdingSpace) {
            holdingSpace = true;
            void audio.unlock();
            sim.beginCharge();
          }
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      if (event.code === "Space" && holdingSpace) {
        holdingSpace = false;
        if (shouldAcceptJumpHopInput(sim.getSnapshot().status, paused)) {
          if (sim.releaseJump()) {
            audio.play("tick");
          }
        }
      }
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    win?.addEventListener("pointerup", handlePointerUp);
    win?.addEventListener("pointercancel", handlePointerCancel);
    win?.addEventListener("keydown", handleKeyDown);
    win?.addEventListener("keyup", handleKeyUp);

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
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        holdingSpace = false;
        lastProgressEmitSec = -1;
        void audio.unlock();
        sim.start();
        if (loop.getState() === "idle") {
          loop.start();
        } else if (loop.getState() === "paused") {
          loop.resume();
        }
        context.emit({
          kind: "progress",
          remainingMs: durationSec * 1000,
          elapsedMs: 0,
          progress: 0,
        });
        renderFrame();
      },
      pause(): void {
        paused = true;
        holdingSpace = false;
        sim.pause();
        loop.pause();
      },
      resume(): void {
        paused = false;
        sim.resume();
        if (sim.getSnapshot().status === "running") {
          loop.resume();
        }
      },
      reset(): void {
        paused = false;
        holdingSpace = false;
        lastProgressEmitSec = -1;
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveJumpHopSkin(nextSkin);
        loadSkinImages(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        holdingSpace = false;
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
        canvas.removeEventListener("pointerdown", handlePointerDown);
        win?.removeEventListener("pointerup", handlePointerUp);
        win?.removeEventListener("pointercancel", handlePointerCancel);
        win?.removeEventListener("keydown", handleKeyDown);
        win?.removeEventListener("keyup", handleKeyUp);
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
  DEFAULT_JUMP_HOP_SKIN,
  engineParamsSchema,
  jumpHopEngineParamsSchema,
  jumpHopManifest,
  resolveJumpHopSkin,
  type JumpHopEngineParams,
  type JumpHopSkinConfig,
} from "./manifest.js";
export {
  resolveJumpHopBackdropMode,
  type JumpHopBackdropMode,
} from "./renderer.js";
export {
  createJumpHopSimulation,
  type JumpHopConfig,
  type JumpHopEvent,
  type JumpHopSimulation,
  type JumpHopSnapshot,
  type JumpHopStatus,
  type JumpPlatform,
  type JumperPhase,
} from "./simulation.js";
