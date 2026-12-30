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
  clawCraneEngineParamsSchema,
  clawCraneManifest,
  resolveClawCraneSkin,
  type ClawCraneSkinConfig,
} from "./manifest.js";
import {
  renderClawCraneCanvas,
  resolveClawCraneBackdropMode,
  type ClawScorePopup,
} from "./renderer.js";
import {
  createClawCraneConfig,
  createInitialClawCraneState,
  resetClawCraneSimulation,
  startClawCraneSimulation,
  stepClawCraneSimulation,
  triggerClawDrop,
  type ClawSimulationStatus,
} from "./simulation.js";

export function shouldAssignClawRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptClawDropTrigger(
  status: ClawSimulationStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) {
    return false;
  }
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

function collectSkinImages(
  skin: ClawCraneSkinConfig,
): Record<string, string> {
  const manifest: Record<string, string> = {};
  if (skin.plushBearImage) manifest.plushBearImage = skin.plushBearImage;
  if (skin.plushKoiImage) manifest.plushKoiImage = skin.plushKoiImage;
  if (skin.plushStarImage) manifest.plushStarImage = skin.plushStarImage;
  if (skin.clawImage) manifest.clawImage = skin.clawImage;
  return manifest;
}

export const clawCraneModule: GameModule = {
  manifest: clawCraneManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignClawRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", clawCraneManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: clawCraneManifest.logicalWidth,
      logicalHeight: clawCraneManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = clawCraneEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const simConfig = createClawCraneConfig({
      logicalWidth: clawCraneManifest.logicalWidth,
      logicalHeight: clawCraneManifest.logicalHeight,
      durationSec,
      ...(params.bearPoints !== undefined ? { bearPoints: params.bearPoints } : {}),
      ...(params.koiPoints !== undefined ? { koiPoints: params.koiPoints } : {}),
      ...(params.starPoints !== undefined ? { starPoints: params.starPoints } : {}),
      ...(params.trolleySpeed !== undefined ? { trolleySpeed: params.trolleySpeed } : {}),
    });
    const simState = createInitialClawCraneState(simConfig);

    let skin: ClawCraneSkinConfig = resolveClawCraneSkin(context.snapshot.skin);
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    const activePopups: ClawScorePopup[] = [];
    let clockSec = 0;
    let lastProgressEmitSec = -1;
    let paused = false;
    let loadSeq = 0;
    let destroyed = false;

    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderClawCraneCanvas({
        ctx,
        state: simState,
        skin,
        popups: activePopups,
        images: loadedImages,
        clockSec,
      });
    };

    const loadSkinImages = (targetSkin: ClawCraneSkinConfig): void => {
      const seq = ++loadSeq;
      const manifest = collectSkinImages(targetSkin);
      if (Object.keys(manifest).length === 0) {
        loadedImages = new Map();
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
      const rawDpr = win?.devicePixelRatio ?? (typeof window !== "undefined" ? window.devicePixelRatio : 1);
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

    const spawnPopup = (x: number, y: number, text: string, color: string): void => {
      activePopups.push({ x, y, text, color, ageSec: 0, maxAgeSec: 0.78 });
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        clockSec += dt;
        let write = 0;
        for (let i = 0; i < activePopups.length; i += 1) {
          const p = activePopups[i]!;
          p.ageSec += dt;
          if (p.ageSec < p.maxAgeSec) {
            activePopups[write++] = p;
          }
        }
        activePopups.length = write;

        const stepEvents = stepClawCraneSimulation(simState, dt);
        for (const ev of stepEvents) {
          if (destroyed) return;
          if (ev.kind === "caught") {
            audio.play(ev.plushKind === "koi" ? "win" : "catch");
            spawnPopup(
              ev.x,
              ev.y,
              `+${ev.points}`,
              ev.plushKind === "koi" ? "#FDE047" : "#FFFFFF",
            );
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
          } else if (ev.kind === "missed") {
            audio.play("tick");
            spawnPopup(ev.x, ev.y, "差一点!", "#FCA5A5");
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
              metrics: {
                caughtTotal: ev.caughtTotal,
                maxCombo: ev.maxCombo,
              },
            });
          }
        }

        if (
          simState.status === "running" &&
          (lastProgressEmitSec < 0 ||
            simState.elapsedSec - lastProgressEmitSec >= 0.1)
        ) {
          lastProgressEmitSec = simState.elapsedSec;
          const elapsedMs = Math.round(simState.elapsedSec * 1000);
          const totalMs = Math.round(simState.config.durationSec * 1000);
          const remainingMs = Math.max(0, totalMs - elapsedMs);
          context.emit({
            kind: "progress",
            remainingMs,
            elapsedMs,
            progress: totalMs > 0 ? Math.min(1, elapsedMs / totalMs) : 1,
          });
        }
      },
      render: () => {
        renderFrame();
        if (simState.status !== "running" && activePopups.length === 0) {
          loop.pause();
        }
      },
    });

    const fireDrop = (target?: unknown): void => {
      if (!shouldAcceptClawDropTrigger(simState.status, paused, target)) {
        return;
      }
      void audio.unlock();
      if (triggerClawDrop(simState)) {
        audio.play("tick");
      }
    };

    const handlePointerDown = (): void => {
      fireDrop();
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code === "Space" || event.code === "ArrowDown") {
        if (shouldAcceptClawDropTrigger(simState.status, paused, event.target)) {
          event.preventDefault();
          fireDrop(event.target);
        }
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
        void audio.unlock();
        activePopups.length = 0;
        lastProgressEmitSec = -1;
        startClawCraneSimulation(simState);
        if (loop.getState() === "idle") {
          loop.start();
        } else if (loop.getState() === "paused") {
          loop.resume();
        }
        context.emit({
          kind: "progress",
          remainingMs: Math.round(simState.config.durationSec * 1000),
          elapsedMs: 0,
          progress: 0,
        });
        renderFrame();
      },
      pause(): void {
        paused = true;
        loop.pause();
      },
      resume(): void {
        paused = false;
        if (simState.status === "running") {
          loop.resume();
        }
      },
      reset(): void {
        paused = false;
        activePopups.length = 0;
        lastProgressEmitSec = -1;
        resetClawCraneSimulation(simState);
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveClawCraneSkin(nextSkin);
        loadSkinImages(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode handled by shell overlay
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
        activePopups.length = 0;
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
  DEFAULT_CLAW_CRANE_SKIN,
  clawCraneEngineParamsSchema,
  clawCraneManifest,
  engineParamsSchema,
  resolveClawCraneSkin,
  type ClawCraneEngineParams,
  type ClawCraneSkinConfig,
} from "./manifest.js";
export {
  computeContainRect,
  resolveClawCraneBackdropMode,
  type ClawScorePopup,
  type ContainRect,
} from "./renderer.js";
export {
  createClawCraneConfig,
  createInitialClawCraneState,
  resetClawCraneSimulation,
  startClawCraneSimulation,
  stepClawCraneSimulation,
  triggerClawDrop,
  type ClawCraneConfig,
  type ClawCraneState,
  type ClawPhase,
  type ClawSimulationStatus,
  type ClawStepEvent,
  type PlushItem,
  type PlushKind,
} from "./simulation.js";
