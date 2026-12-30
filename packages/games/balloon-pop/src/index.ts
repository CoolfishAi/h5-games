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
  balloonPopEngineParamsSchema,
  balloonPopManifest,
  resolveBalloonPopSkin,
  type BalloonPopSkinConfig,
} from "./manifest.js";
import { renderBalloonPopCanvas } from "./renderer.js";
import {
  createBalloonPopSimulation,
  type BalloonPopEvent,
  type BalloonPopStatus,
} from "./simulation.js";

export function shouldAssignBalloonRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptBalloonInput(
  status: BalloonPopStatus,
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

function collectBalloonImages(
  skin: BalloonPopSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.balloonImage) out.balloonImage = skin.balloonImage;
  if (skin.starBalloonImage) out.starBalloonImage = skin.starBalloonImage;
  if (skin.hazardBalloonImage) out.hazardBalloonImage = skin.hazardBalloonImage;
  return out;
}

export const balloonPopModule: GameModule = {
  manifest: balloonPopManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignBalloonRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", balloonPopManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: balloonPopManifest.logicalWidth,
      logicalHeight: balloonPopManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = balloonPopEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createBalloonPopSimulation({
      logicalWidth: balloonPopManifest.logicalWidth,
      logicalHeight: balloonPopManifest.logicalHeight,
      durationSec,
      ...(params.normalPoints !== undefined
        ? { normalPoints: params.normalPoints }
        : {}),
      ...(params.starPoints !== undefined
        ? { starPoints: params.starPoints }
        : {}),
      ...(params.hazardPenalty !== undefined
        ? { hazardPenalty: params.hazardPenalty }
        : {}),
      ...(params.spawnIntervalMs !== undefined
        ? { spawnIntervalMs: params.spawnIntervalMs }
        : {}),
    });

    let skin: BalloonPopSkinConfig = resolveBalloonPopSkin(
      context.snapshot.skin,
    );
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    let loadSeq = 0;
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderBalloonPopCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: BalloonPopSkinConfig): void => {
      const seq = ++loadSeq;
      const manifest = collectBalloonImages(targetSkin);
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

    const handleSimEvents = (events: readonly BalloonPopEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "popped") {
          audio.play(ev.balloonKind === "star" ? "win" : "catch");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "hazard_hit") {
          audio.play("bomb");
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
      if (!shouldAcceptBalloonInput(sim.getSnapshot().status, paused)) return;
      void audio.unlock();
      const pt = toLogical(event);
      handleSimEvents(sim.tap(pt.x, pt.y));
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        event.code === "Space" &&
        shouldAcceptBalloonInput(sim.getSnapshot().status, paused, event.target)
      ) {
        event.preventDefault();
        void audio.unlock();
        handleSimEvents(sim.popNearestSafe());
      }
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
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
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        lastProgressEmitSec = -1;
        void audio.unlock();
        sim.start();
        if (loop.getState() === "idle") loop.start();
        else if (loop.getState() === "paused") loop.resume();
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
        sim.pause();
        loop.pause();
      },
      resume(): void {
        paused = false;
        sim.resume();
        if (sim.getSnapshot().status === "running") loop.resume();
      },
      reset(): void {
        paused = false;
        lastProgressEmitSec = -1;
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveBalloonPopSkin(nextSkin);
        loadSkinImages(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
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
        canvas.removeEventListener("pointerdown", handlePointerDown);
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
  DEFAULT_BALLOON_POP_SKIN,
  balloonPopEngineParamsSchema,
  balloonPopManifest,
  engineParamsSchema,
  resolveBalloonPopSkin,
  type BalloonPopEngineParams,
  type BalloonPopSkinConfig,
} from "./manifest.js";
export {
  resolveBalloonBackdropMode,
  type BalloonBackdropMode,
} from "./renderer.js";
export {
  comboMultiplierFor,
  createBalloonPopSimulation,
  type BalloonEntity,
  type BalloonKind,
  type BalloonPopConfig,
  type BalloonPopEvent,
  type BalloonPopSimulation,
  type BalloonPopSnapshot,
  type BalloonPopStatus,
} from "./simulation.js";
