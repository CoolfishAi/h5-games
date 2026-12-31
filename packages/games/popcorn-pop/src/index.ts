import {
  AssetLoader,
  type AssetImageLike,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  popcornPopManifest,
  resolvePopcornPopSkin,
  type PopcornPopSkinConfig,
} from "./manifest.js";
import { renderPopcornPop } from "./renderer.js";
import {
  createPopcornPopState,
  hitPopcornAt,
  popHighestGoldenKernel,
  startPopcornPop,
  stepPopcornPop,
} from "./simulation.js";

export const popcornPopModule: GameModule = {
  manifest: popcornPopManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair;";
    canvas.setAttribute("aria-label", popcornPopManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
    });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createPopcornPopState(durationSec);
    let skin: PopcornPopSkinConfig = resolvePopcornPopSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let pointerDown = false;
    let boxImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: PopcornPopSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.boxImage) {
        boxImg = undefined;
        return;
      }
      void loader.load({ box: next.boxImage }).then((report) => {
        if (!destroyed && seq === skinLoadSeq) {
          boxImg = report.images.get("box");
          render();
        }
      });
    };

    const syncSize = (): void => {
      if (!ctx || destroyed) return;
      cachedRect = context.container.getBoundingClientRect();
      const dpr = win && Number.isFinite(win.devicePixelRatio) ? win.devicePixelRatio : 1;
      scaler.applyToCanvas(
        canvas,
        ctx,
        Math.max(1, Math.round(cachedRect.width || 340)),
        Math.max(1, Math.round(cachedRect.height || 400)),
        dpr,
      );
    };

    const render = (): void => {
      if (ctx && !destroyed) {
        renderPopcornPop(ctx, state, skin, boxImg);
      }
    };

    const emitScore = (delta: number): void => {
      if (delta !== 0 && !destroyed) {
        context.emit({ kind: "score", score: state.score, delta, combo: state.combo });
      }
    };

    let lastProgressBucket = -1;
    const emitProgress = (): void => {
      if (destroyed) return;
      const totalMs = Math.max(1, Math.round(state.durationSec * 1000));
      const elapsedMs = Math.min(totalMs, Math.round(state.elapsedSec * 1000));
      const bucket = Math.floor(elapsedMs / 100);
      if (bucket === lastProgressBucket && elapsedMs < totalMs) return;
      lastProgressBucket = bucket;
      context.emit({
        kind: "progress",
        remainingMs: Math.max(0, totalMs - elapsedMs),
        elapsedMs,
        progress: Math.min(1, elapsedMs / totalMs),
      });
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        const res = stepPopcornPop(state, dt);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
          });
          loop.pause();
        }
      },
      render,
    });

    const toLogicalPoint = (clientX: number, clientY: number): { x: number; y: number } => {
      const w = cachedRect.width || 340;
      const h = cachedRect.height || 408;
      const scale = Math.min(w / 750, h / 900);
      const offsetX = (w - 750 * scale) / 2;
      const offsetY = (h - 900 * scale) / 2;
      return {
        x: (clientX - cachedRect.left - offsetX) / Math.max(0.001, scale),
        y: (clientY - cachedRect.top - offsetY) / Math.max(0.001, scale),
      };
    };

    const applyPopAt = (clientX: number, clientY: number): void => {
      const pt = toLogicalPoint(clientX, clientY);
      const res = hitPopcornAt(state, pt.x, pt.y);
      if (res.sfx) audio.play(res.sfx);
      emitScore(res.scoreDelta);
      render();
    };

    const onPointerDown = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      pointerDown = true;
      void audio.unlock();
      applyPopAt(e.clientX, e.clientY);
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (destroyed || paused || !pointerDown || state.phase !== "playing") return;
      applyPopAt(e.clientX, e.clientY);
    };

    const onPointerUp = (): void => {
      pointerDown = false;
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        void audio.unlock();
        const res = popHighestGoldenKernel(state);
        if (res.sfx) audio.play(res.sfx);
        emitScore(res.scoreDelta);
        render();
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    win?.addEventListener("pointerup", onPointerUp);
    win?.addEventListener("pointercancel", onPointerUp);
    win?.addEventListener("keydown", onKeyDown);
    loadSprite(skin);
    syncSize();
    render();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(() => {
        syncSize();
        render();
      });
      ro.observe(context.container);
    }

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDown = false;
        startPopcornPop(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        paused = true;
        pointerDown = false;
        loop.pause();
      },
      resume(): void {
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        pointerDown = false;
        startPopcornPop(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolvePopcornPopSkin(next);
        loadSprite(skin);
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        pointerDown = false;
        loop.destroy();
        ro?.disconnect();
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        win?.removeEventListener("pointerup", onPointerUp);
        win?.removeEventListener("pointercancel", onPointerUp);
        win?.removeEventListener("keydown", onKeyDown);
        loader.clear();
        void audio.dispose();
        if (canvas.parentElement === context.container) {
          context.container.removeChild(canvas);
        }
      },
    };
  },
};

export {
  DEFAULT_POPCORN_POP_SKIN,
  popcornPopEngineParamsSchema,
  engineParamsSchema,
  popcornPopManifest,
  resolvePopcornPopSkin,
  type PopcornPopEngineParams,
  type PopcornPopSkinConfig,
} from "./manifest.js";
export {
  CARAMEL_PUFF_POINTS,
  GOLDEN_KERNEL_POINTS,
  createPopcornPopState,
  hitPopcornAt,
  popHighestGoldenKernel,
  spawnPopcornKernel,
  startPopcornPop,
  stepPopcornPop,
  type PopcornHitResult,
  type PopcornKernel,
  type PopcornKernelKind,
  type PopcornPopState,
  type PopcornStepResult,
} from "./simulation.js";
