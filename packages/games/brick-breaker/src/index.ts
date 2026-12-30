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
  brickBreakerEngineParamsSchema,
  brickBreakerManifest,
  resolveBrickBreakerSkin,
  type BrickBreakerSkinConfig,
} from "./manifest.js";
import {
  renderBrickBreakerCanvas,
  resolveBrickBreakerBackdropMode,
} from "./renderer.js";
import {
  createBrickBreakerSimulation,
  type BrickBreakerEvent,
  type BrickBreakerStatus,
} from "./simulation.js";

export function shouldAssignBrickBreakerRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptBrickBreakerInput(
  status: BrickBreakerStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) return false;
  if (target && typeof target === "object") {
    const el = target as { tagName?: string; isContentEditable?: boolean };
    if (el.isContentEditable) return false;
    const tag = (el.tagName ?? "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return false;
    }
  }
  return true;
}

function collectBrickImages(
  skin: BrickBreakerSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.orbImage) out.orbImage = skin.orbImage;
  return out;
}

export const brickBreakerModule: GameModule = {
  manifest: brickBreakerManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignBrickBreakerRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", brickBreakerManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: brickBreakerManifest.logicalWidth,
      logicalHeight: brickBreakerManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = brickBreakerEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createBrickBreakerSimulation({
      logicalWidth: brickBreakerManifest.logicalWidth,
      logicalHeight: brickBreakerManifest.logicalHeight,
      durationSec,
      ...(params.brickPoints !== undefined
        ? { brickPoints: params.brickPoints }
        : {}),
      ...(params.goldBrickPoints !== undefined
        ? { goldBrickPoints: params.goldBrickPoints }
        : {}),
      ...(params.ballSpeed !== undefined ? { ballSpeed: params.ballSpeed } : {}),
    });

    let skin: BrickBreakerSkinConfig = resolveBrickBreakerSkin(
      context.snapshot.skin,
    );
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    let loadSeq = 0;
    let paused = false;
    let destroyed = false;
    let dragging = false;
    let leftHeld = false;
    let rightHeld = false;
    let lastProgressEmitSec = -1;
    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderBrickBreakerCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: BrickBreakerSkinConfig): void => {
      const seq = ++loadSeq;
      const manifest = collectBrickImages(targetSkin);
      if (Object.keys(manifest).length === 0) {
        loadedImages = new Map();
        renderFrame();
        return;
      }
      void assetLoader.load(manifest).then((report) => {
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

    const handleSimEvents = (events: readonly BrickBreakerEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "brick_hit") {
          audio.play(ev.brickKind === "gold" ? "win" : "catch");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "wave_cleared") {
          audio.play("win");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: sim.getSnapshot().combo,
          });
        } else if (ev.kind === "ball_missed") {
          audio.play("bomb");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: 0,
          });
        } else if (ev.kind === "paddle_bounce") {
          audio.play("tick");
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
    };

    const toLogical = (
      event: PointerEvent,
    ): { readonly x: number; readonly y: number } => {
      const rect = canvas.getBoundingClientRect();
      return scaler.toLogicalPoint(event.clientX, event.clientY, {
        left: rect.left,
        top: rect.top,
        width: rect.width || 375,
        height: rect.height || 560,
      });
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        if (sim.getSnapshot().status === "running" && !paused) {
          const moveSpeed = 620 * dt;
          if (leftHeld) sim.movePaddleBy(-moveSpeed);
          if (rightHeld) sim.movePaddleBy(moveSpeed);
        }
        const events = sim.step(dt * 1000);
        handleSimEvents(events);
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

    const handlePointerDown = (event: PointerEvent): void => {
      if (!shouldAcceptBrickBreakerInput(sim.getSnapshot().status, paused)) {
        return;
      }
      void audio.unlock();
      dragging = true;
      sim.setPaddleX(toLogical(event).x);
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (!dragging) return;
      if (!shouldAcceptBrickBreakerInput(sim.getSnapshot().status, paused)) {
        dragging = false;
        return;
      }
      sim.setPaddleX(toLogical(event).x);
    };

    const handlePointerEnd = (): void => {
      dragging = false;
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        !shouldAcceptBrickBreakerInput(
          sim.getSnapshot().status,
          paused,
          event.target,
        )
      ) {
        return;
      }
      if (event.code === "ArrowLeft") {
        event.preventDefault();
        leftHeld = true;
        sim.movePaddleBy(-28);
      } else if (event.code === "ArrowRight") {
        event.preventDefault();
        rightHeld = true;
        sim.movePaddleBy(28);
      }
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      if (event.code === "ArrowLeft") leftHeld = false;
      if (event.code === "ArrowRight") rightHeld = false;
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    win?.addEventListener("pointerup", handlePointerEnd);
    win?.addEventListener("pointercancel", handlePointerEnd);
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
        dragging = false;
        leftHeld = false;
        rightHeld = false;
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
        dragging = false;
        leftHeld = false;
        rightHeld = false;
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
        dragging = false;
        leftHeld = false;
        rightHeld = false;
        lastProgressEmitSec = -1;
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveBrickBreakerSkin(nextSkin);
        loadSkinImages(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        dragging = false;
        leftHeld = false;
        rightHeld = false;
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
        canvas.removeEventListener("pointermove", handlePointerMove);
        win?.removeEventListener("pointerup", handlePointerEnd);
        win?.removeEventListener("pointercancel", handlePointerEnd);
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
  brickBreakerEngineParamsSchema,
  brickBreakerManifest,
  DEFAULT_BRICK_BREAKER_SKIN,
  engineParamsSchema,
  resolveBrickBreakerSkin,
  type BrickBreakerEngineParams,
  type BrickBreakerSkinConfig,
} from "./manifest.js";
export {
  resolveBrickBreakerBackdropMode,
  type BrickBreakerBackdropMode,
} from "./renderer.js";
export {
  createBrickBreakerSimulation,
  type Brick,
  type BrickBall,
  type BrickBreakerConfig,
  type BrickBreakerEvent,
  type BrickBreakerSimulation,
  type BrickBreakerSnapshot,
  type BrickBreakerStatus,
  type BrickKind,
} from "./simulation.js";
