import {
  AssetLoader,
  AudioController,
  type AssetImageLike,
  type LogicalPoint,
} from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  DEFAULT_FOIL_RECT,
  ScratchCardController,
  type ScratchRect,
} from "./coverage.js";
import { mountScratchStage } from "./dom-stage.js";
import {
  eraseFoilStroke,
  renderFoilLayer,
  type ScratchStroke,
} from "./foil-renderer.js";
import {
  resolveScratchSkin,
  scratchCardManifest,
  scratchEngineParamsSchema,
  type ScratchSkinConfig,
} from "./manifest.js";
import {
  SCRATCH_BRUSH_RADIUS,
  renderPrizeTicket,
} from "./ticket-renderer.js";

const SCRATCH_SFX_INTERVAL_MS = 90;

function isPointInsideRect(point: LogicalPoint, rect: ScratchRect): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

export const scratchCardModule: GameModule = {
  manifest: scratchCardManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    let skin: ScratchSkinConfig = resolveScratchSkin(context.snapshot.skin);
    let foilImage: AssetImageLike | undefined;
    let loadedFoilUrl = "";
    let foilLoadVersion = 0;
    let destroyed = false;
    let paused = false;
    let pointerDown = false;
    let lastPoint: LogicalPoint | null = null;
    let lastTickAtMs = 0;
    const strokes: ScratchStroke[] = [];

    const parsedParams = scratchEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const engineParams = parsedParams.success ? parsedParams.data : {};

    const controller = new ScratchCardController({
      foilRect: DEFAULT_FOIL_RECT,
      ...(engineParams.revealThreshold !== undefined
        ? { revealThreshold: engineParams.revealThreshold }
        : {}),
      onEmit: (event) => {
        if (!destroyed) {
          context.emit(event);
        }
      },
      onPlaySfx: (effect) => {
        audio.play(effect);
      },
    });

    const stage = mountScratchStage({
      container: context.container,
      name: scratchCardManifest.name,
      logicalWidth: scratchCardManifest.logicalWidth,
      logicalHeight: scratchCardManifest.logicalHeight,
      onResized: () => {
        renderAll();
      },
    });

    const renderTicket = (): void => {
      if (!stage.ticketCtx || destroyed) {
        return;
      }
      renderPrizeTicket({
        ctx: stage.ticketCtx,
        skin,
        state: controller.getState(),
        foilRect: controller.getFoilRect(),
        revealThreshold: controller.getRevealThreshold(),
      });
    };

    const renderFoil = (): void => {
      if (!stage.foilCtx || destroyed) {
        return;
      }
      renderFoilLayer({
        ctx: stage.foilCtx,
        skin,
        state: controller.getState(),
        foilRect: controller.getFoilRect(),
        strokes,
        foilImage,
      });
    };

    const loadFoilImage = (targetSkin: ScratchSkinConfig): void => {
      if (targetSkin.foilImage === loadedFoilUrl) {
        return;
      }
      foilLoadVersion += 1;
      const version = foilLoadVersion;
      loadedFoilUrl = targetSkin.foilImage;
      foilImage = undefined;
      if (!targetSkin.foilImage) {
        return;
      }
      void assetLoader.load({ foilImage: targetSkin.foilImage }).then((report) => {
        if (destroyed || version !== foilLoadVersion) {
          return;
        }
        foilImage = report.images.get("foilImage");
        renderFoil();
      });
    };

    const renderAll = (): void => {
      renderTicket();
      renderFoil();
      stage.syncQuickReveal(
        controller.getState().kind === "scratching" && !paused,
        skin.accentColor,
      );
    };

    const resetInternal = (): void => {
      pointerDown = false;
      lastPoint = null;
      strokes.length = 0;
      controller.reset();
      renderAll();
    };

    const startDrawFlow = (): void => {
      if (destroyed || paused) {
        return;
      }
      void audio.unlock();
      if (controller.getState().kind === "revealed") {
        resetInternal();
      }
      if (controller.requestDraw()) {
        audio.play("tick");
        renderAll();
      }
    };

    const applyStroke = (x0: number, y0: number, x1: number, y1: number): void => {
      if (destroyed || paused || controller.getState().kind !== "scratching") {
        return;
      }
      strokes.push({ x0, y0, x1, y1, radius: SCRATCH_BRUSH_RADIUS });
      if (stage.foilCtx) {
        eraseFoilStroke(
          stage.foilCtx,
          controller.getFoilRect(),
          x0,
          y0,
          x1,
          y1,
          SCRATCH_BRUSH_RADIUS,
        );
      }
      const next = controller.applyScratchPoint(x0, y0, x1, y1, SCRATCH_BRUSH_RADIUS);
      if (next.kind === "revealed") {
        pointerDown = false;
        lastPoint = null;
        renderAll();
        return;
      }
      const now = Date.now();
      if (
        now - lastTickAtMs >= SCRATCH_SFX_INTERVAL_MS &&
        isPointInsideRect({ x: x1, y: y1 }, controller.getFoilRect())
      ) {
        lastTickAtMs = now;
        audio.play("tick");
      }
      renderTicket();
    };

    const handlePointerDown = (event: PointerEvent): void => {
      if (destroyed || paused) {
        return;
      }
      void audio.unlock();
      const point = stage.scaler.toLogicalPoint(
        event.clientX,
        event.clientY,
        stage.foilCanvas.getBoundingClientRect(),
      );
      const current = controller.getState();

      if (current.kind === "idle" || current.kind === "revealed") {
        const insideFoil = isPointInsideRect(point, controller.getFoilRect());
        startDrawFlow();
        const afterStart = controller.getState();
        if (
          insideFoil &&
          (afterStart.kind === "requesting" || afterStart.kind === "scratching")
        ) {
          pointerDown = true;
          lastPoint = point;
          stage.foilCanvas.setPointerCapture?.(event.pointerId);
          if (afterStart.kind === "scratching") {
            applyStroke(point.x, point.y, point.x, point.y);
          }
        }
        return;
      }

      if (current.kind === "scratching") {
        pointerDown = true;
        lastPoint = point;
        stage.foilCanvas.setPointerCapture?.(event.pointerId);
        applyStroke(point.x, point.y, point.x, point.y);
      }
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (!pointerDown || destroyed || paused) {
        return;
      }
      const point = stage.scaler.toLogicalPoint(
        event.clientX,
        event.clientY,
        stage.foilCanvas.getBoundingClientRect(),
      );
      if (controller.getState().kind !== "scratching") {
        lastPoint = point;
        return;
      }
      const prev = lastPoint ?? point;
      lastPoint = point;
      applyStroke(prev.x, prev.y, point.x, point.y);
    };

    const handlePointerRelease = (): void => {
      pointerDown = false;
      lastPoint = null;
    };

    const handleQuickRevealClick = (): void => {
      if (destroyed || paused) {
        return;
      }
      void audio.unlock();
      if (controller.revealAll()) {
        pointerDown = false;
        lastPoint = null;
        renderAll();
      }
    };

    stage.foilCanvas.addEventListener("pointerdown", handlePointerDown);
    stage.foilCanvas.addEventListener("pointermove", handlePointerMove);
    stage.foilCanvas.addEventListener("pointerup", handlePointerRelease);
    stage.foilCanvas.addEventListener("pointercancel", handlePointerRelease);
    stage.quickRevealBtn.addEventListener("click", handleQuickRevealClick);

    loadFoilImage(skin);
    stage.syncSize();
    renderAll();

    return {
      start(): void {
        startDrawFlow();
      },
      pause(): void {
        paused = true;
        pointerDown = false;
        lastPoint = null;
        stage.syncQuickReveal(false, skin.accentColor);
      },
      resume(): void {
        paused = false;
        renderAll();
      },
      reset(): void {
        resetInternal();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveScratchSkin(nextSkin);
        loadFoilImage(skin);
        renderAll();
      },
      dispatch(command: ShellCommand): void {
        if (destroyed) {
          return;
        }
        if (controller.dispatch(command)) {
          strokes.length = 0;
          renderAll();
        }
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        stage.foilCanvas.removeEventListener("pointerdown", handlePointerDown);
        stage.foilCanvas.removeEventListener("pointermove", handlePointerMove);
        stage.foilCanvas.removeEventListener("pointerup", handlePointerRelease);
        stage.foilCanvas.removeEventListener("pointercancel", handlePointerRelease);
        stage.quickRevealBtn.removeEventListener("click", handleQuickRevealClick);
        stage.dispose();
        assetLoader.clear();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_SCRATCH_SKIN,
  resolveScratchSkin,
  scratchCardManifest,
  type ScratchSkinConfig,
} from "./manifest.js";
export {
  DEFAULT_FOIL_RECT,
  DEFAULT_GRID_COLS,
  DEFAULT_GRID_ROWS,
  DEFAULT_REVEAL_THRESHOLD,
  ScratchCardController,
  ScratchCoverageGrid,
  type ScratchCardControllerOptions,
  type ScratchCoverageGridOptions,
  type ScratchPhaseState,
  type ScratchRect,
} from "./coverage.js";
export {
  FOIL_CORNER_RADIUS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  SCRATCH_BRUSH_RADIUS,
} from "./ticket-renderer.js";
export {
  computeCoverFitRect,
  renderFoilLayer,
  type RenderFoilLayerParams,
  type ScratchStroke,
} from "./foil-renderer.js";
