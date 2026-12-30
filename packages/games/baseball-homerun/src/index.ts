import {
  AssetLoader,
  type AssetImageLike,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  baseballHomerunEngineParamsSchema,
  baseballHomerunManifest,
  resolveBaseballHomerunSkin,
  type BaseballHomerunSkinConfig,
} from "./manifest.js";
import { renderBaseballHomerun } from "./renderer.js";
import {
  createBaseballHomerunState,
  startBaseballHomerun,
  stepBaseballHomerun,
  swingBaseballBat,
} from "./simulation.js";

export const baseballHomerunModule: GameModule = {
  manifest: baseballHomerunManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:pointer;";
    canvas.setAttribute("aria-label", baseballHomerunManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createBaseballHomerunState(durationSec);
    let skin: BaseballHomerunSkinConfig = resolveBaseballHomerunSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let batImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: BaseballHomerunSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.batImage) {
        batImg = undefined;
        return;
      }
      void loader.load({ s: next.batImage }).then((r) => {
        if (!destroyed && seq === skinLoadSeq) {
          batImg = r.images.get("s");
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
      if (ctx && !destroyed) renderBaseballHomerun(ctx, state, skin, batImg);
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
        const res = stepBaseballHomerun(state, dt);
        if (res.missedStrike) audio.play("bomb");
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({ kind: "finish", score: state.score, durationMs: Math.round(state.elapsedSec * 1000) });
          loop.pause();
        }
      },
      render,
    });

    const handleSwing = (): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      void audio.unlock();
      const res = swingBaseballBat(state);
      if (!res.swung) return;
      if (res.outcome === "homerun") audio.play("catch");
      else if (res.outcome === "hit") audio.play("tick");
      else if (res.outcome === "strike") audio.play("bomb");
      else audio.play("tick");
      emitScore(res.scoreDelta);
    };

    const onPointerDown = (): void => {
      handleSwing();
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        handleSwing();
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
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
        startBaseballHomerun(state);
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
        startBaseballHomerun(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveBaseballHomerunSkin(next);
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
  DEFAULT_BASEBALL_HOMERUN_SKIN,
  baseballHomerunEngineParamsSchema,
  engineParamsSchema,
  baseballHomerunManifest,
  resolveBaseballHomerunSkin,
  type BaseballHomerunEngineParams,
  type BaseballHomerunSkinConfig,
} from "./manifest.js";
export {
  GOOD_WINDOW_PX,
  MOUND_Y,
  PERFECT_WINDOW_PX,
  STRIKE_ZONE_Y,
  createBaseballHomerunState,
  startBaseballHomerun,
  stepBaseballHomerun,
  swingBaseballBat,
  type BaseballHomerunState,
  type BaseballStepResult,
  type PitchKind,
  type SwingOutcome,
  type SwingResult,
} from "./simulation.js";
