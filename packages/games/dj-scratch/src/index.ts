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
  djScratchManifest,
  resolveDjScratchSkin,
  type DjScratchSkinConfig,
} from "./manifest.js";
import { renderDjScratch } from "./renderer.js";
import {
  createDjScratchState,
  startDjScratch,
  stepDjScratch,
  tapDjLane,
  type DjLaneIndex,
} from "./simulation.js";

export const djScratchModule: GameModule = {
  manifest: djScratchManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:pointer;";
    canvas.setAttribute("aria-label", djScratchManifest.name);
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
    const state = createDjScratchState(durationSec);
    let skin: DjScratchSkinConfig = resolveDjScratchSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let deckImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: DjScratchSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.deckImage) {
        deckImg = undefined;
        return;
      }
      void loader.load({ deck: next.deckImage }).then((report) => {
        if (!destroyed && seq === skinLoadSeq) {
          deckImg = report.images.get("deck");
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
        renderDjScratch(ctx, state, skin, deckImg);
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

    const triggerLane = (lane: DjLaneIndex): void => {
      const prevCombo = state.combo;
      const res = tapDjLane(state, lane);
      if (res.judge === "perfect") audio.play("catch");
      else if (res.judge === "good") audio.play("tick");
      else audio.play("bomb");
      if (res.scoreDelta !== 0 || state.combo !== prevCombo) {
        context.emit({
          kind: "score",
          score: state.score,
          delta: res.scoreDelta,
          combo: state.combo,
        });
      }
      render();
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        const prevCombo = state.combo;
        const res = stepDjScratch(state, dt);
        if (state.combo !== prevCombo && !destroyed) {
          context.emit({
            kind: "score",
            score: state.score,
            delta: 0,
            combo: state.combo,
          });
        }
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

    const onPointerDown = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      void audio.unlock();
      const w = cachedRect.width || 340;
      const lx = ((e.clientX - cachedRect.left) / w) * 750;
      const lane: DjLaneIndex = lx < 280 ? 0 : lx < 470 ? 1 : 2;
      triggerLane(lane);
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing" || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "KeyA" || e.code === "Digit1") {
        e.preventDefault();
        void audio.unlock();
        triggerLane(0);
      } else if (e.code === "KeyS" || e.code === "Digit2") {
        e.preventDefault();
        void audio.unlock();
        triggerLane(1);
      } else if (e.code === "KeyD" || e.code === "Digit3") {
        e.preventDefault();
        void audio.unlock();
        triggerLane(2);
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
        startDjScratch(state);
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
        startDjScratch(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveDjScratchSkin(next);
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
  DEFAULT_DJ_SCRATCH_SKIN,
  djScratchEngineParamsSchema,
  engineParamsSchema,
  djScratchManifest,
  resolveDjScratchSkin,
  type DjScratchEngineParams,
  type DjScratchSkinConfig,
} from "./manifest.js";
export {
  DJ_GOOD_POINTS,
  DJ_GOOD_WINDOW,
  DJ_JUDGE_Y,
  DJ_LANE_CENTERS,
  DJ_LANE_LABELS,
  DJ_PERFECT_BASE,
  DJ_PERFECT_WINDOW,
  createDjScratchState,
  spawnDjNote,
  startDjScratch,
  stepDjScratch,
  tapDjLane,
  type DjBeatNote,
  type DjHitFlash,
  type DjJudgeKind,
  type DjLaneIndex,
  type DjScratchState,
  type DjStepResult,
  type DjStrikeResult,
} from "./simulation.js";
