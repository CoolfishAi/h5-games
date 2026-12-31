import {
  AssetLoader,
  type AssetImageLike,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  resolveSkiSlalomSkin,
  skiSlalomEngineParamsSchema,
  skiSlalomManifest,
  type SkiSlalomSkinConfig,
} from "./manifest.js";
import { renderSkiSlalom } from "./renderer.js";
import {
  createSkiSlalomState,
  setSkiSteerDir,
  setSkiTargetX,
  startSkiSlalom,
  stepSkiSlalom,
} from "./simulation.js";

export const skiSlalomModule: GameModule = {
  manifest: skiSlalomManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:ew-resize;";
    canvas.setAttribute("aria-label", skiSlalomManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createSkiSlalomState(durationSec);
    let skin: SkiSlalomSkinConfig = resolveSkiSlalomSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let pointerActive = false;
    let leftPressed = false;
    let rightPressed = false;
    let spriteImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: SkiSlalomSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.skierImage) {
        spriteImg = undefined;
        return;
      }
      void loader.load({ s: next.skierImage }).then((r) => {
        if (!destroyed && seq === skinLoadSeq) {
          spriteImg = r.images.get("s");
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

    const toLogical = (e: PointerEvent): { x: number; y: number } => {
      const rect = cachedRect.width > 0 && cachedRect.height > 0 ? cachedRect : context.container.getBoundingClientRect();
      return scaler.toLogicalPoint(e.clientX, e.clientY, {
        left: rect.left,
        top: rect.top,
        width: rect.width || 340,
        height: rect.height || 400,
      });
    };

    const syncKeySteer = (): void => {
      const dir = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
      setSkiSteerDir(state, dir as -1 | 0 | 1);
    };

    const render = (): void => {
      if (ctx && !destroyed) renderSkiSlalom(ctx, state, skin, spriteImg);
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
        const res = stepSkiSlalom(state, dt);
        if (res.hitHazard) audio.play("bomb");
        else if (res.passedGate) audio.play("catch");
        emitScore(res.scoreDelta);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({ kind: "finish", score: state.score, durationMs: Math.round(state.elapsedSec * 1000) });
          loop.pause();
        }
      },
      render,
    });

    const onPointerDown = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      void audio.unlock();
      pointerActive = true;
      setSkiTargetX(state, toLogical(e).x);
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      if (!pointerActive && e.pointerType === "touch") return;
      if (pointerActive || e.pointerType === "mouse") {
        setSkiTargetX(state, toLogical(e).x);
      }
    };

    const onPointerUp = (): void => {
      pointerActive = false;
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        e.preventDefault();
        void audio.unlock();
        leftPressed = true;
        syncKeySteer();
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        e.preventDefault();
        void audio.unlock();
        rightPressed = true;
        syncKeySteer();
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        leftPressed = false;
        syncKeySteer();
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        rightPressed = false;
        syncKeySteer();
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    win?.addEventListener("pointermove", onPointerMove);
    win?.addEventListener("pointerup", onPointerUp);
    win?.addEventListener("pointercancel", onPointerUp);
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
        pointerActive = false;
        leftPressed = false;
        rightPressed = false;
        startSkiSlalom(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        paused = true;
        loop.pause();
      },
      resume(): void {
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        pointerActive = false;
        leftPressed = false;
        rightPressed = false;
        startSkiSlalom(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveSkiSlalomSkin(next);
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
        win?.removeEventListener("pointermove", onPointerMove);
        win?.removeEventListener("pointerup", onPointerUp);
        win?.removeEventListener("pointercancel", onPointerUp);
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
  DEFAULT_SKI_SLALOM_SKIN,
  skiSlalomEngineParamsSchema,
  engineParamsSchema,
  skiSlalomManifest,
  resolveSkiSlalomSkin,
  type SkiSlalomEngineParams,
  type SkiSlalomSkinConfig,
} from "./manifest.js";
export {
  SKIER_Y,
  SKI_MAX_X,
  SKI_MIN_X,
  createSkiSlalomState,
  setSkiSteerDir,
  setSkiTargetX,
  startSkiSlalom,
  stepSkiSlalom,
  type SkiGate,
  type SkiGateColor,
  type SkiHazard,
  type SkiHazardKind,
  type SkiSlalomState,
  type SkiSlalomStepResult,
} from "./simulation.js";
