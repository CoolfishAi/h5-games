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
  goldMinerEngineParamsSchema,
  goldMinerManifest,
  resolveGoldMinerSkin,
  type GoldMinerSkinConfig,
} from "./manifest.js";
import { renderGoldMinerCanvas } from "./renderer.js";
import {
  createGoldMinerSimulation,
  type GoldMinerEvent,
  type GoldMinerStatus,
} from "./simulation.js";

export function shouldAssignGoldMinerRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptGoldMinerInput(
  status: GoldMinerStatus,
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

function collectMinerImages(skin: GoldMinerSkinConfig): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.hookImage) out.hookImage = skin.hookImage;
  if (skin.goldImage) out.goldImage = skin.goldImage;
  if (skin.diamondImage) out.diamondImage = skin.diamondImage;
  if (skin.hazardImage) out.hazardImage = skin.hazardImage;
  return out;
}

export const goldMinerModule: GameModule = {
  manifest: goldMinerManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignGoldMinerRelativePosition(computedPosition)) {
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
    canvas.setAttribute("aria-label", goldMinerManifest.name);

    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: goldMinerManifest.logicalWidth,
      logicalHeight: goldMinerManifest.logicalHeight,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const assetLoader = new AssetLoader({ timeoutMs: 4000 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = goldMinerEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createGoldMinerSimulation({
      logicalWidth: goldMinerManifest.logicalWidth,
      logicalHeight: goldMinerManifest.logicalHeight,
      durationSec,
      ...(params.goldPoints !== undefined
        ? { goldPoints: params.goldPoints }
        : {}),
      ...(params.diamondPoints !== undefined
        ? { diamondPoints: params.diamondPoints }
        : {}),
      ...(params.hazardPenalty !== undefined
        ? { hazardPenalty: params.hazardPenalty }
        : {}),
      ...(params.swingSpeed !== undefined
        ? { swingSpeed: params.swingSpeed }
        : {}),
    });

    let skin: GoldMinerSkinConfig = resolveGoldMinerSkin(context.snapshot.skin);
    let loadedImages: ReadonlyMap<string, AssetImageLike> = new Map();
    let skinLoadSeq = 0;
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let lastMeasuredWidth = 0;
    let lastMeasuredHeight = 0;
    let lastMeasuredDpr = 0;
    let pendingResizeRaf: number | null = null;

    const renderFrame = (): void => {
      if (!ctx || destroyed) return;
      renderGoldMinerCanvas({
        ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: loadedImages,
      });
    };

    const loadSkinImages = (targetSkin: GoldMinerSkinConfig): void => {
      const seq = ++skinLoadSeq;
      const manifest = collectMinerImages(targetSkin);
      if (Object.keys(manifest).length === 0) {
        loadedImages = new Map();
        renderFrame();
        return;
      }
      void assetLoader.load(manifest).then((report) => {
        if (!destroyed && seq === skinLoadSeq) {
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

    const handleEvents = (events: readonly GoldMinerEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "hook_launch") {
          audio.play("tick");
        } else if (ev.kind === "ore_collected") {
          audio.play(ev.oreKind === "diamond" ? "win" : "catch");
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

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        const events = sim.step(dt * 1000);
        handleEvents(events);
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
      if (!shouldAcceptGoldMinerInput(sim.getSnapshot().status, paused)) return;
      void audio.unlock();
      handleEvents(sim.launchHook());
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code === "Space") {
        if (
          shouldAcceptGoldMinerInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          event.preventDefault();
          void audio.unlock();
          handleEvents(sim.launchHook());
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
        lastProgressEmitSec = -1;
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveGoldMinerSkin(nextSkin);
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
  DEFAULT_GOLD_MINER_SKIN,
  engineParamsSchema,
  goldMinerEngineParamsSchema,
  goldMinerManifest,
  resolveGoldMinerSkin,
  type GoldMinerEngineParams,
  type GoldMinerSkinConfig,
} from "./manifest.js";
export {
  resolveGoldMinerBackdropMode,
  type GoldMinerBackdropMode,
} from "./renderer.js";
export {
  createGoldMinerSimulation,
  type GoldMinerConfig,
  type GoldMinerEvent,
  type GoldMinerSimulation,
  type GoldMinerSnapshot,
  type GoldMinerStatus,
  type HookState,
  type OreItem,
  type OreKind,
} from "./simulation.js";
