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
  penaltyKickEngineParamsSchema,
  penaltyKickManifest,
  resolvePenaltyKickSkin,
  type PenaltyKickSkinConfig,
} from "./manifest.js";
import { renderPenaltyKickCanvas } from "./renderer.js";
import {
  createPenaltyKickSimulation,
  type PenaltyKickEvent,
  type PenaltyKickStatus,
} from "./simulation.js";

export function shouldAssignPenaltyRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptPenaltyInput(
  status: PenaltyKickStatus,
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

function collectPenaltyImages(
  skin: PenaltyKickSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.ballImage) out.ballImage = skin.ballImage;
  if (skin.keeperImage) out.keeperImage = skin.keeperImage;
  return out;
}

export const penaltyKickModule: GameModule = {
  manifest: penaltyKickManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignPenaltyRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", penaltyKickManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: penaltyKickManifest.logicalWidth,
      logicalHeight: penaltyKickManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = penaltyKickEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createPenaltyKickSimulation({
      logicalWidth: penaltyKickManifest.logicalWidth,
      logicalHeight: penaltyKickManifest.logicalHeight,
      durationSec,
      ...(params.cornerPoints !== undefined
        ? { cornerPoints: params.cornerPoints }
        : {}),
      ...(params.goalPoints !== undefined
        ? { goalPoints: params.goalPoints }
        : {}),
      ...(params.keeperSpeed !== undefined
        ? { keeperSpeed: params.keeperSpeed }
        : {}),
    });

    let skin: PenaltyKickSkinConfig = resolvePenaltyKickSkin(
      context.snapshot.skin,
    );
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    let loadSeq = 0;
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let swipeStart: { readonly x: number; readonly y: number } | null = null;
    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderPenaltyKickCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: PenaltyKickSkinConfig): void => {
      const seq = ++loadSeq;
      const manifest = collectPenaltyImages(targetSkin);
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

    const handleSimEvents = (events: readonly PenaltyKickEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "goal") {
          audio.play(ev.corner ? "win" : "catch");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "saved") {
          audio.play("lose");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: 0,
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
      if (!shouldAcceptPenaltyInput(sim.getSnapshot().status, paused)) return;
      void audio.unlock();
      swipeStart = toLogical(event);
    };

    const handlePointerUp = (event: PointerEvent): void => {
      if (!swipeStart) return;
      const start = swipeStart;
      swipeStart = null;
      if (!shouldAcceptPenaltyInput(sim.getSnapshot().status, paused)) return;
      const end = toLogical(event);
      const dy = end.y - start.y;
      if (dy < -36) {
        // Flick up shoots in flick direction
        const aimX = 375 + (end.x - start.x) * 1.45;
        if (sim.shoot(aimX, 298)) audio.play("tick");
      } else {
        // Direct tap shoots toward tapped horizontal lane
        if (sim.shoot(end.x, end.y <= 470 ? end.y : 310)) {
          audio.play("tick");
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        !shouldAcceptPenaltyInput(sim.getSnapshot().status, paused, event.target)
      ) {
        return;
      }
      if (event.code === "KeyA" || event.code === "ArrowLeft") {
        event.preventDefault();
        void audio.unlock();
        if (sim.shootLane("left")) audio.play("tick");
      } else if (event.code === "KeyD" || event.code === "ArrowRight") {
        event.preventDefault();
        void audio.unlock();
        if (sim.shootLane("right")) audio.play("tick");
      } else if (event.code === "KeyS" || event.code === "Space") {
        event.preventDefault();
        void audio.unlock();
        if (sim.shootLane("center")) audio.play("tick");
      }
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    win?.addEventListener("pointerup", handlePointerUp);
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
        swipeStart = null;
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
        swipeStart = null;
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
        swipeStart = null;
        lastProgressEmitSec = -1;
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolvePenaltyKickSkin(nextSkin);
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
        win?.removeEventListener("pointerup", handlePointerUp);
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
  DEFAULT_PENALTY_KICK_SKIN,
  engineParamsSchema,
  penaltyKickEngineParamsSchema,
  penaltyKickManifest,
  resolvePenaltyKickSkin,
  type PenaltyKickEngineParams,
  type PenaltyKickSkinConfig,
} from "./manifest.js";
export {
  resolvePenaltyBackdropMode,
  type PenaltyBackdropMode,
} from "./renderer.js";
export {
  DEFAULT_GOAL_BOUNDS,
  createPenaltyKickSimulation,
  isCornerGoalX,
  type BallPhase,
  type PenaltyGoalBounds,
  type PenaltyKickConfig,
  type PenaltyKickEvent,
  type PenaltyKickSimulation,
  type PenaltyKickSnapshot,
  type PenaltyKickStatus,
  type ShotLane,
} from "./simulation.js";
