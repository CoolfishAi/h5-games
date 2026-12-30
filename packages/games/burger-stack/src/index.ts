import { AssetLoader, type AssetImageLike, AudioController, FixedTimestepLoop, ViewportScaler } from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  burgerStackEngineParamsSchema,
  burgerStackManifest,
  resolveBurgerStackSkin,
  type BurgerStackSkinConfig,
} from "./manifest.js";
import { renderBurgerStack } from "./renderer.js";
import {
  createBurgerStackState,
  moveBurgerPlateTo,
  setBurgerPlateKeyDir,
  startBurgerStack,
  stepBurgerStack,
} from "./simulation.js";

export const burgerStackModule: GameModule = {
  manifest: burgerStackManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:ew-resize;";
    canvas.setAttribute("aria-label", burgerStackManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createBurgerStackState(durationSec);
    let skin: BurgerStackSkinConfig = resolveBurgerStackSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let burgerImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: BurgerStackSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.burgerImage) {
        burgerImg = undefined;
        return;
      }
      void loader.load({ burger: next.burgerImage }).then((report) => {
        if (!destroyed && seq === skinLoadSeq) {
          burgerImg = report.images.get("burger");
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
        renderBurgerStack(ctx, state, skin, burgerImg);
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
        const res = stepBurgerStack(state, dt);
        if (res.sfx) audio.play(res.sfx);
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

    const toLogicalX = (clientX: number): number => {
      const w = cachedRect.width || 340;
      return ((clientX - cachedRect.left) / w) * 750;
    };

    const onPointerDown = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      void audio.unlock();
      moveBurgerPlateTo(state, toLogicalX(e.clientX));
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      moveBurgerPlateTo(state, toLogicalX(e.clientX));
    };

    const pressedKeys = new Set<string>();
    const syncKeyDir = (): void => {
      const left = pressedKeys.has("ArrowLeft") || pressedKeys.has("KeyA");
      const right = pressedKeys.has("ArrowRight") || pressedKeys.has("KeyD");
      setBurgerPlateKeyDir(state, (right ? 1 : 0) - (left ? 1 : 0));
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "KeyA" || e.code === "KeyD") {
        e.preventDefault();
        pressedKeys.add(e.code);
        syncKeyDir();
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      if (pressedKeys.delete(e.code)) {
        syncKeyDir();
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    win?.addEventListener("keydown", onKeyDown);
    win?.addEventListener("keyup", onKeyUp);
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
        pressedKeys.clear();
        startBurgerStack(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        paused = true;
        pressedKeys.clear();
        setBurgerPlateKeyDir(state, 0);
        loop.pause();
      },
      resume(): void {
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        pressedKeys.clear();
        startBurgerStack(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveBurgerStackSkin(next);
        loadSprite(skin);
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        pressedKeys.clear();
        loop.destroy();
        ro?.disconnect();
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        win?.removeEventListener("keydown", onKeyDown);
        win?.removeEventListener("keyup", onKeyUp);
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
  DEFAULT_BURGER_STACK_SKIN,
  burgerStackEngineParamsSchema,
  engineParamsSchema,
  burgerStackManifest,
  resolveBurgerStackSkin,
  type BurgerStackEngineParams,
  type BurgerStackSkinConfig,
} from "./manifest.js";
export {
  createBurgerStackState,
  moveBurgerPlateTo,
  setBurgerPlateKeyDir,
  spawnBurgerItem,
  startBurgerStack,
  stepBurgerStack,
  type BurgerIngredientKind,
  type BurgerStackState,
  type BurgerStepResult,
  type FallingBurgerItem,
  type FallingItemKind,
} from "./simulation.js";
