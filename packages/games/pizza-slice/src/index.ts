import { AssetLoader, type AssetImageLike, AudioController, FixedTimestepLoop, ViewportScaler } from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  pizzaSliceEngineParamsSchema,
  pizzaSliceManifest,
  resolvePizzaSliceSkin,
  type PizzaSliceSkinConfig,
} from "./manifest.js";
import { renderPizzaSlice } from "./renderer.js";
import {
  createPizzaSliceState,
  slicePizza,
  slicePizzaBySwipe,
  startPizzaSlice,
  stepPizzaSlice,
} from "./simulation.js";

export const pizzaSliceModule: GameModule = {
  manifest: pizzaSliceManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair;";
    canvas.setAttribute("aria-label", pizzaSliceManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createPizzaSliceState(durationSec);
    let skin: PizzaSliceSkinConfig = resolvePizzaSliceSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let pizzaImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: PizzaSliceSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.pizzaImage) {
        pizzaImg = undefined;
        return;
      }
      void loader.load({ pizza: next.pizzaImage }).then((report) => {
        if (!destroyed && seq === skinLoadSeq) {
          pizzaImg = report.images.get("pizza");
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
        renderPizzaSlice(ctx, state, skin, pizzaImg);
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

    const handleActionResult = (res: ReturnType<typeof slicePizza>): void => {
      if (res.outcome === "served") audio.play("win");
      else if (res.outcome === "sliced") audio.play("catch");
      else if (res.outcome === "hazard") audio.play("bomb");
      else audio.play("tick");
      emitScore(res.scoreDelta);
      render();
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        const res = stepPizzaSlice(state, dt);
        emitScore(res.scoreDelta);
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

    const toLogical = (e: PointerEvent): { lx: number; ly: number } => {
      const w = cachedRect.width || 340;
      const h = cachedRect.height || 400;
      return {
        lx: ((e.clientX - cachedRect.left) / w) * 750,
        ly: ((e.clientY - cachedRect.top) / h) * 900,
      };
    };

    let swipeStart: { lx: number; ly: number } | null = null;

    const onPointerDown = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      void audio.unlock();
      swipeStart = toLogical(e);
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") {
        swipeStart = null;
        return;
      }
      const end = toLogical(e);
      if (swipeStart) {
        const start = swipeStart;
        swipeStart = null;
        const res = slicePizzaBySwipe(state, start.lx, start.ly, end.lx, end.ly);
        handleActionResult(res);
      } else {
        const res = slicePizza(state, end.lx, end.ly);
        handleActionResult(res);
      }
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        void audio.unlock();
        handleActionResult(slicePizza(state));
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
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
        swipeStart = null;
        startPizzaSlice(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        paused = true;
        swipeStart = null;
        loop.pause();
      },
      resume(): void {
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        swipeStart = null;
        startPizzaSlice(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolvePizzaSliceSkin(next);
        loadSprite(skin);
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        ro?.disconnect();
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointerup", onPointerUp);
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
  DEFAULT_PIZZA_SLICE_SKIN,
  pizzaSliceEngineParamsSchema,
  engineParamsSchema,
  pizzaSliceManifest,
  resolvePizzaSliceSkin,
  type PizzaSliceEngineParams,
  type PizzaSliceSkinConfig,
} from "./manifest.js";
export {
  createPizzaSliceState,
  diameterAngleDistance,
  getChiliSparkPositions,
  hasAlignedUncutLine,
  normalizeDiameterAngle,
  slicePizza,
  slicePizzaBySwipe,
  startPizzaSlice,
  stepPizzaSlice,
  type PizzaActionResult,
  type PizzaCutLine,
  type PizzaSliceState,
  type PizzaStepResult,
} from "./simulation.js";
