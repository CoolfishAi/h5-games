import {
  AssetLoader,
  type AssetImageLike,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  resolveSurfWaveSkin,
  surfWaveEngineParamsSchema,
  surfWaveManifest,
  type SurfWaveSkinConfig,
} from "./manifest.js";
import { renderSurfWave } from "./renderer.js";
import {
  createSurfWaveState,
  setSurfSteerDir,
  setSurfTargetY,
  startSurfWave,
  stepSurfWave,
} from "./simulation.js";

export const surfWaveModule: GameModule = {
  manifest: surfWaveManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:ns-resize;";
    canvas.setAttribute("aria-label", surfWaveManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createSurfWaveState(durationSec);
    let skin: SurfWaveSkinConfig = resolveSurfWaveSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let pointerActive = false;
    let upPressed = false;
    let downPressed = false;
    let spriteImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: SurfWaveSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.surfImage) {
        spriteImg = undefined;
        return;
      }
      void loader.load({ s: next.surfImage }).then((r) => {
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
      const dir = (downPressed ? 1 : 0) - (upPressed ? 1 : 0);
      setSurfSteerDir(state, dir as -1 | 0 | 1);
    };

    const render = (): void => {
      if (ctx && !destroyed) renderSurfWave(ctx, state, skin, spriteImg);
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
        const res = stepSurfWave(state, dt);
        if (res.hitCoral) audio.play("bomb");
        else if (res.hitRamp || res.collectedShell) audio.play("catch");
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
      setSurfTargetY(state, toLogical(e).y);
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      if (!pointerActive && e.pointerType === "touch") return;
      if (pointerActive || e.pointerType === "mouse") {
        setSurfTargetY(state, toLogical(e).y);
      }
    };

    const onPointerUp = (): void => {
      pointerActive = false;
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "ArrowUp" || e.code === "KeyW") {
        e.preventDefault();
        void audio.unlock();
        upPressed = true;
        syncKeySteer();
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        e.preventDefault();
        void audio.unlock();
        downPressed = true;
        syncKeySteer();
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.code === "ArrowUp" || e.code === "KeyW") {
        upPressed = false;
        syncKeySteer();
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        downPressed = false;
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
        upPressed = false;
        downPressed = false;
        startSurfWave(state);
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
        upPressed = false;
        downPressed = false;
        startSurfWave(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveSurfWaveSkin(next);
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
  DEFAULT_SURF_WAVE_SKIN,
  surfWaveEngineParamsSchema,
  engineParamsSchema,
  surfWaveManifest,
  resolveSurfWaveSkin,
  type SurfWaveEngineParams,
  type SurfWaveSkinConfig,
} from "./manifest.js";
export {
  SURFER_X,
  SURF_LANES,
  WAVE_BOTTOM_Y,
  WAVE_TOP_Y,
  createSurfWaveState,
  setSurfSteerDir,
  setSurfTargetY,
  startSurfWave,
  stepSurfWave,
  type SurfCoral,
  type SurfRamp,
  type SurfShell,
  type SurfWaveState,
  type SurfWaveStepResult,
} from "./simulation.js";
