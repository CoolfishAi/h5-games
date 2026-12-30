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
  fruitSliceEngineParamsSchema,
  fruitSliceManifest,
  resolveFruitSliceSkin,
  type FruitSliceSkinConfig,
} from "./manifest.js";
import {
  renderFruitSliceCanvas,
  resolveFruitSliceBackdropMode,
} from "./renderer.js";
import {
  createFruitSliceSimulation,
  type FruitSliceEvent,
  type FruitSliceStatus,
} from "./simulation.js";

export function shouldAssignFruitSliceRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptFruitSliceInput(
  status: FruitSliceStatus,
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

function collectFruitImages(skin: FruitSliceSkinConfig): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.fruitImage) out.fruitImage = skin.fruitImage;
  if (skin.bonusFruitImage) out.bonusFruitImage = skin.bonusFruitImage;
  if (skin.bombImage) out.bombImage = skin.bombImage;
  return out;
}

export const fruitSliceModule: GameModule = {
  manifest: fruitSliceManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignFruitSliceRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", fruitSliceManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: fruitSliceManifest.logicalWidth,
      logicalHeight: fruitSliceManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = fruitSliceEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createFruitSliceSimulation({
      logicalWidth: fruitSliceManifest.logicalWidth,
      logicalHeight: fruitSliceManifest.logicalHeight,
      durationSec,
      ...(params.fruitPoints !== undefined
        ? { fruitPoints: params.fruitPoints }
        : {}),
      ...(params.bonusPoints !== undefined
        ? { bonusPoints: params.bonusPoints }
        : {}),
      ...(params.bombPenalty !== undefined
        ? { bombPenalty: params.bombPenalty }
        : {}),
      ...(params.spawnIntervalMs !== undefined
        ? { spawnIntervalMs: params.spawnIntervalMs }
        : {}),
    });

    let skin: FruitSliceSkinConfig = resolveFruitSliceSkin(
      context.snapshot.skin,
    );
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    let loadSeq = 0;
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let slicing = false;
    let lastLogicalX = 0;
    let lastLogicalY = 0;
    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderFruitSliceCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: FruitSliceSkinConfig): void => {
      const seq = ++loadSeq;
      const manifest = collectFruitImages(targetSkin);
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

    const handleSimEvents = (events: readonly FruitSliceEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "sliced") {
          audio.play(ev.multiCount >= 2 ? "win" : "catch");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "bomb_hit") {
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
      if (!shouldAcceptFruitSliceInput(sim.getSnapshot().status, paused)) return;
      void audio.unlock();
      const pt = toLogical(event);
      slicing = true;
      lastLogicalX = pt.x;
      lastLogicalY = pt.y;
      handleSimEvents(sim.sliceSegment(pt.x - 16, pt.y, pt.x + 16, pt.y));
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (!slicing) return;
      if (!shouldAcceptFruitSliceInput(sim.getSnapshot().status, paused)) {
        slicing = false;
        return;
      }
      const pt = toLogical(event);
      handleSimEvents(sim.sliceSegment(lastLogicalX, lastLogicalY, pt.x, pt.y));
      lastLogicalX = pt.x;
      lastLogicalY = pt.y;
    };

    const handlePointerEnd = (): void => {
      slicing = false;
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code === "Space") {
        if (
          shouldAcceptFruitSliceInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          event.preventDefault();
          void audio.unlock();
          handleSimEvents(sim.quickSlash());
        }
      }
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    win?.addEventListener("pointerup", handlePointerEnd);
    win?.addEventListener("pointercancel", handlePointerEnd);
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
        slicing = false;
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
        slicing = false;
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
        slicing = false;
        lastProgressEmitSec = -1;
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveFruitSliceSkin(nextSkin);
        loadSkinImages(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        slicing = false;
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
  DEFAULT_FRUIT_SLICE_SKIN,
  engineParamsSchema,
  fruitSliceEngineParamsSchema,
  fruitSliceManifest,
  resolveFruitSliceSkin,
  type FruitSliceEngineParams,
  type FruitSliceSkinConfig,
} from "./manifest.js";
export {
  resolveFruitSliceBackdropMode,
  type FruitSliceBackdropMode,
} from "./renderer.js";
export {
  createFruitSliceSimulation,
  segmentIntersectsCircle,
  type FruitSliceConfig,
  type FruitSliceEvent,
  type FruitSliceSimulation,
  type FruitSliceSnapshot,
  type FruitSliceStatus,
  type FruitTarget,
  type FruitTargetKind,
} from "./simulation.js";
