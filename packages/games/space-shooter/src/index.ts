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
  resolveSpaceShooterSkin,
  spaceShooterEngineParamsSchema,
  spaceShooterManifest,
  type SpaceShooterSkinConfig,
} from "./manifest.js";
import {
  renderSpaceShooterCanvas,
  resolveSpaceShooterBackdropMode,
} from "./renderer.js";
import {
  createSpaceShooterSimulation,
  type SpaceShooterEvent,
  type SpaceShooterStatus,
} from "./simulation.js";

export function shouldAssignSpaceShooterRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptSpaceShooterInput(
  status: SpaceShooterStatus,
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

function collectSpaceImages(
  skin: SpaceShooterSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.shipImage) out.shipImage = skin.shipImage;
  if (skin.enemyImage) out.enemyImage = skin.enemyImage;
  if (skin.bossImage) out.bossImage = skin.bossImage;
  return out;
}

export const spaceShooterModule: GameModule = {
  manifest: spaceShooterManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignSpaceShooterRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", spaceShooterManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: spaceShooterManifest.logicalWidth,
      logicalHeight: spaceShooterManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = spaceShooterEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createSpaceShooterSimulation({
      logicalWidth: spaceShooterManifest.logicalWidth,
      logicalHeight: spaceShooterManifest.logicalHeight,
      durationSec,
      ...(params.enemyPoints !== undefined
        ? { enemyPoints: params.enemyPoints }
        : {}),
      ...(params.bossPoints !== undefined
        ? { bossPoints: params.bossPoints }
        : {}),
      ...(params.hitPenalty !== undefined
        ? { hitPenalty: params.hitPenalty }
        : {}),
    });

    let skin: SpaceShooterSkinConfig = resolveSpaceShooterSkin(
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
      renderSpaceShooterCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: SpaceShooterSkinConfig): void => {
      const seq = ++loadSeq;
      const manifest = collectSpaceImages(targetSkin);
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

    const handleSimEvents = (events: readonly SpaceShooterEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "enemy_destroyed") {
          audio.play(ev.enemyKind === "boss" ? "win" : "catch");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "player_hit") {
          audio.play("bomb");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: 0,
          });
        } else if (ev.kind === "laser_fired") {
          // Keep audio subtle to avoid clipping on rapid auto-fire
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
          const speed = 560 * dt;
          if (leftHeld) sim.moveShipBy(-speed);
          if (rightHeld) sim.moveShipBy(speed);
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
      if (!shouldAcceptSpaceShooterInput(sim.getSnapshot().status, paused)) {
        return;
      }
      void audio.unlock();
      dragging = true;
      sim.setShipX(toLogical(event).x);
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (!dragging) return;
      if (!shouldAcceptSpaceShooterInput(sim.getSnapshot().status, paused)) {
        dragging = false;
        return;
      }
      sim.setShipX(toLogical(event).x);
    };

    const handlePointerEnd = (): void => {
      dragging = false;
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        !shouldAcceptSpaceShooterInput(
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
        sim.moveShipBy(-28);
      } else if (event.code === "ArrowRight") {
        event.preventDefault();
        rightHeld = true;
        sim.moveShipBy(28);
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
        skin = resolveSpaceShooterSkin(nextSkin);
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
  DEFAULT_SPACE_SHOOTER_SKIN,
  engineParamsSchema,
  resolveSpaceShooterSkin,
  spaceShooterEngineParamsSchema,
  spaceShooterManifest,
  type SpaceShooterEngineParams,
  type SpaceShooterSkinConfig,
} from "./manifest.js";
export {
  resolveSpaceShooterBackdropMode,
  type SpaceShooterBackdropMode,
} from "./renderer.js";
export {
  createSpaceShooterSimulation,
  type LaserBolt,
  type SpaceEnemy,
  type SpaceEnemyKind,
  type SpaceShooterConfig,
  type SpaceShooterEvent,
  type SpaceShooterSimulation,
  type SpaceShooterSnapshot,
  type SpaceShooterStatus,
} from "./simulation.js";
