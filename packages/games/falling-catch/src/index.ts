import {
  AssetLoader,
  AudioController,
  FixedTimestepLoop,
  ObjectPool,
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
  fallingCatchEngineParamsSchema,
  fallingCatchManifest,
  resolveFallingCatchSkin,
  type FallingCatchSkinConfig,
} from "./manifest.js";
import {
  createBlankScorePopup,
  renderFallingCatchCanvas,
  resetScorePopup,
  type ScorePopup,
} from "./renderer.js";
import {
  createBlankFallingItem,
  createInitialSimulationState,
  createSimulationConfig,
  resetFallingItem,
  resetSimulationState,
  startSimulationState,
  stepFallingCatchSimulation,
  type FallingItem,
} from "./simulation.js";

export function shouldAssignRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

function collectSkinImageManifest(
  skin: FallingCatchSkinConfig,
): Record<string, string> {
  const manifest: Record<string, string> = {};
  if (skin.catcherImage) {
    manifest.catcherImage = skin.catcherImage;
  }
  if (skin.goodItemImage) {
    manifest.goodItemImage = skin.goodItemImage;
  }
  if (skin.bonusItemImage) {
    manifest.bonusItemImage = skin.bonusItemImage;
  }
  if (skin.hazardItemImage) {
    manifest.hazardItemImage = skin.hazardItemImage;
  }
  return manifest;
}

export const fallingCatchModule: GameModule = {
  manifest: fallingCatchManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", fallingCatchManifest.name);

    context.container.innerHTML = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: fallingCatchManifest.logicalWidth,
      logicalHeight: fallingCatchManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });
    const itemPool = new ObjectPool<FallingItem>({
      create: createBlankFallingItem,
      reset: resetFallingItem,
      initialSize: 24,
      maxSize: 64,
    });
    const popupPool = new ObjectPool<ScorePopup>({
      create: createBlankScorePopup,
      reset: resetScorePopup,
      initialSize: 16,
      maxSize: 48,
    });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = fallingCatchEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const engineParams = parsedParams.success ? parsedParams.data : {};
    const simConfig = createSimulationConfig({
      logicalWidth: fallingCatchManifest.logicalWidth,
      logicalHeight: fallingCatchManifest.logicalHeight,
      durationSec,
      ...(engineParams.goodPoints !== undefined
        ? { goodPoints: engineParams.goodPoints }
        : {}),
      ...(engineParams.bonusPoints !== undefined
        ? { bonusPoints: engineParams.bonusPoints }
        : {}),
      ...(engineParams.hazardPenalty !== undefined
        ? { hazardPenalty: engineParams.hazardPenalty }
        : {}),
      ...(engineParams.spawnIntervalMs !== undefined
        ? { initialSpawnIntervalSec: engineParams.spawnIntervalMs / 1000 }
        : {}),
    });
    const simState = createInitialSimulationState(simConfig);

    let skin: FallingCatchSkinConfig = resolveFallingCatchSkin(
      context.snapshot.skin,
    );
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    const activePopups: ScorePopup[] = [];

    let pointerTargetX: number | null = null;
    let activePointerId: number | null = null;
    const pressedKeys = new Set<string>();
    let clockSec = 0;
    let catcherBounceSec = 0;
    let flashKind: "none" | "bonus" | "hazard" = "none";
    let flashAlpha = 0;
    let lastProgressEmitSec = -1;
    let destroyed = false;

    const loadSkinImages = (targetSkin: FallingCatchSkinConfig): void => {
      const manifest = collectSkinImageManifest(targetSkin);
      if (Object.keys(manifest).length === 0) {
        loadedImages = new Map();
        return;
      }
      void assetLoader.load(manifest).then((report) => {
        if (!destroyed) {
          loadedImages = report.images;
          renderFrame();
        }
      });
    };

    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let cachedCanvasRect: DOMRect | null = null;
    let pendingResizeRaf: number | null = null;

    const refreshCanvasRect = (): DOMRect => {
      const rect = canvas.getBoundingClientRect();
      cachedCanvasRect = rect;
      return rect;
    };

    const invalidateCanvasRect = (): void => {
      cachedCanvasRect = null;
    };

    const syncCanvasSize = (): void => {
      if (!ctx || destroyed) {
        return;
      }
      const rect = context.container.getBoundingClientRect();
      const width = Math.round(rect.width > 0 ? rect.width : 375);
      const height = Math.round(rect.height > 0 ? rect.height : 560);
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
      cachedCanvasRect = canvas.getBoundingClientRect();
    };

    const renderFrame = (): void => {
      if (!ctx || destroyed) {
        return;
      }
      renderFallingCatchCanvas({
        ctx,
        state: simState,
        skin,
        popups: activePopups,
        images: loadedImages,
        clockSec,
        catcherBounceSec,
        flashKind,
        flashAlpha,
      });
    };

    const spawnPopup = (x: number, y: number, text: string, color: string): void => {
      const popup = popupPool.acquire();
      popup.x = x;
      popup.y = y;
      popup.text = text;
      popup.color = color;
      popup.ageSec = 0;
      popup.maxAgeSec = 0.72;
      activePopups.push(popup);
    };

    const clearPopups = (): void => {
      for (const popup of activePopups) {
        popupPool.release(popup);
      }
      activePopups.length = 0;
    };

    const getKeyboardMoveDir = (): -1 | 0 | 1 => {
      const left = pressedKeys.has("ArrowLeft") || pressedKeys.has("KeyA");
      const right = pressedKeys.has("ArrowRight") || pressedKeys.has("KeyD");
      if (left && !right) {
        return -1;
      }
      if (right && !left) {
        return 1;
      }
      return 0;
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        clockSec += dt;

        if (catcherBounceSec > 0) {
          catcherBounceSec = Math.max(0, catcherBounceSec - dt);
        }
        if (flashAlpha > 0) {
          flashAlpha = Math.max(0, flashAlpha - dt * 2.2);
          if (flashAlpha <= 0.01) {
            flashKind = "none";
          }
        }

        // Advance floating popups
        let popupWrite = 0;
        for (let i = 0; i < activePopups.length; i += 1) {
          const popup = activePopups[i];
          if (!popup) {
            continue;
          }
          popup.ageSec += dt;
          if (popup.ageSec >= popup.maxAgeSec) {
            popupPool.release(popup);
            continue;
          }
          activePopups[popupWrite] = popup;
          popupWrite += 1;
        }
        activePopups.length = popupWrite;

        const moveDir = getKeyboardMoveDir();
        if (moveDir !== 0) {
          pointerTargetX = null;
        }

        const stepEvents = stepFallingCatchSimulation(
          simState,
          { targetX: pointerTargetX, moveDir },
          dt,
          {
            acquireItem: () => itemPool.acquire(),
            releaseItem: (item) => itemPool.release(item),
          },
        );

        for (const ev of stepEvents) {
          if (destroyed) {
            return;
          }
          if (ev.kind === "caught") {
            catcherBounceSec = 0.18;
            if (ev.itemKind === "good") {
              audio.play("catch");
              spawnPopup(ev.x, ev.y, `+${ev.rawDelta}`, "#FFF8DC");
            } else if (ev.itemKind === "bonus") {
              audio.play("win");
              flashKind = "bonus";
              flashAlpha = 0.55;
              spawnPopup(ev.x, ev.y, `+${ev.rawDelta}`, "#FFD166");
            } else {
              audio.play("bomb");
              flashKind = "hazard";
              flashAlpha = 0.65;
              spawnPopup(ev.x, ev.y, `${ev.rawDelta}`, "#FCA5A5");
            }

            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
          } else {
            const durationMs = ev.durationMs;
            context.emit({
              kind: "progress",
              remainingMs: 0,
              elapsedMs: durationMs,
              progress: 1,
            });
            context.emit({
              kind: "finish",
              score: ev.score,
              durationMs,
              metrics: {
                caughtGood: ev.metrics.caughtGood,
                caughtBonus: ev.metrics.caughtBonus,
                hitHazard: ev.metrics.hitHazard,
                maxCombo: ev.metrics.maxCombo,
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
        if (
          simState.status !== "running" &&
          activePopups.length === 0 &&
          flashAlpha <= 0 &&
          catcherBounceSec <= 0
        ) {
          loop.pause();
        }
      },
    });

    const updatePointerFromEvent = (event: PointerEvent): void => {
      const rect = cachedCanvasRect ?? refreshCanvasRect();
      const logical = scaler.toLogicalPoint(event.clientX, event.clientY, rect);
      pointerTargetX = logical.x;
    };

    const handlePointerDown = (event: PointerEvent): void => {
      void audio.unlock();
      activePointerId = event.pointerId;
      refreshCanvasRect();
      if (typeof canvas.setPointerCapture === "function") {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore pointer capture errors on synthetic or unsupported events.
        }
      }
      updatePointerFromEvent(event);
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (activePointerId === event.pointerId || event.buttons > 0) {
        updatePointerFromEvent(event);
      }
    };

    const handlePointerUp = (event: PointerEvent): void => {
      if (activePointerId === event.pointerId) {
        activePointerId = null;
      }
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        event.code === "ArrowLeft" ||
        event.code === "ArrowRight" ||
        event.code === "KeyA" ||
        event.code === "KeyD"
      ) {
        pressedKeys.add(event.code);
      }
    };

    const handleKeyUp = (event: KeyboardEvent): void => {
      pressedKeys.delete(event.code);
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointercancel", handlePointerUp);
    win?.addEventListener("keydown", handleKeyDown);
    win?.addEventListener("keyup", handleKeyUp);
    win?.addEventListener("scroll", invalidateCanvasRect, { passive: true });
    win?.addEventListener("resize", invalidateCanvasRect);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(() => {
        if (destroyed || pendingResizeRaf !== null) {
          return;
        }
        invalidateCanvasRect();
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
        if (destroyed) {
          return;
        }
        void audio.unlock();
        clearPopups();
        pointerTargetX = null;
        lastProgressEmitSec = -1;
        catcherBounceSec = 0;
        flashKind = "none";
        flashAlpha = 0;
        startSimulationState(simState, (item) => itemPool.release(item));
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
        loop.pause();
      },
      resume(): void {
        loop.resume();
      },
      reset(): void {
        clearPopups();
        pointerTargetX = null;
        lastProgressEmitSec = -1;
        catcherBounceSec = 0;
        flashKind = "none";
        flashAlpha = 0;
        resetSimulationState(simState, (item) => itemPool.release(item));
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveFallingCatchSkin(nextSkin);
        loadSkinImages(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode handles draw result in the shell overlay.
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
        canvas.removeEventListener("pointermove", handlePointerMove);
        canvas.removeEventListener("pointerup", handlePointerUp);
        canvas.removeEventListener("pointercancel", handlePointerUp);
        win?.removeEventListener("keydown", handleKeyDown);
        win?.removeEventListener("keyup", handleKeyUp);
        win?.removeEventListener("scroll", invalidateCanvasRect);
        win?.removeEventListener("resize", invalidateCanvasRect);
        cachedCanvasRect = null;
        clearPopups();
        resetSimulationState(simState, (item) => itemPool.release(item));
        itemPool.releaseAll();
        popupPool.releaseAll();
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
  DEFAULT_FALLING_CATCH_SKIN,
  fallingCatchManifest,
  resolveFallingCatchSkin,
  type FallingCatchSkinConfig,
} from "./manifest.js";
export {
  computeContainRect,
  resolveFallingCatchBackdropMode,
  type ContainRect,
} from "./renderer.js";
export {
  DEFAULT_SIMULATION_CONFIG,
  clampCatcherX,
  createBlankFallingItem,
  createInitialSimulationState,
  createSimulationConfig,
  getCatcherHitbox,
  getItemHitbox,
  resetFallingItem,
  resetSimulationState,
  startSimulationState,
  stepFallingCatchSimulation,
  type FallingCatchMetrics,
  type FallingItem,
  type FallingItemKind,
  type SimulationConfig,
  type SimulationHooks,
  type SimulationInput,
  type SimulationState,
  type SimulationStatus,
  type SimulationStepEvent,
} from "./simulation.js";
