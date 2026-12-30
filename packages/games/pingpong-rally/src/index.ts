import {
  AssetLoader,
  type AssetImageLike,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  pingpongRallyEngineParamsSchema,
  pingpongRallyManifest,
  resolvePingpongRallySkin,
  type PingpongRallySkinConfig,
} from "./manifest.js";
import { renderPingpongRally } from "./renderer.js";
import {
  createPingpongRallyState,
  movePlayerPaddle,
  setPingpongKeyDir,
  startPingpongRally,
  stepPingpongRally,
} from "./simulation.js";

export const pingpongRallyModule: GameModule = {
  manifest: pingpongRallyManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:ew-resize;";
    canvas.setAttribute("aria-label", pingpongRallyManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createPingpongRallyState(durationSec);
    let skin: PingpongRallySkinConfig = resolvePingpongRallySkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let spriteImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: PingpongRallySkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.paddleImage) {
        spriteImg = undefined;
        return;
      }
      void loader.load({ s: next.paddleImage }).then((r) => {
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

    const toLogicalX = (e: PointerEvent): number => {
      const rect = cachedRect.width > 0 && cachedRect.height > 0 ? cachedRect : context.container.getBoundingClientRect();
      return scaler.toLogicalPoint(e.clientX, e.clientY, {
        left: rect.left,
        top: rect.top,
        width: rect.width || 340,
        height: rect.height || 400,
      }).x;
    };

    const render = (): void => {
      if (ctx && !destroyed) renderPingpongRally(ctx, state, skin, spriteImg);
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
        const res = stepPingpongRally(state, dt);
        if (res.smashTriggered || res.aiBeaten) audio.play("catch");
        else if (res.playerMissed) audio.play("bomb");
        else if (res.playerReturned) audio.play("tick");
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
      movePlayerPaddle(state, toLogicalX(e));
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      movePlayerPaddle(state, toLogicalX(e));
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        e.preventDefault();
        setPingpongKeyDir(state, -1);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        e.preventDefault();
        setPingpongKeyDir(state, 1);
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        if (state.playerKeyDir === -1) setPingpongKeyDir(state, 0);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        if (state.playerKeyDir === 1) setPingpongKeyDir(state, 0);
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
        startPingpongRally(state);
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
        startPingpongRally(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolvePingpongRallySkin(next);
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
  DEFAULT_PINGPONG_RALLY_SKIN,
  pingpongRallyEngineParamsSchema,
  engineParamsSchema,
  pingpongRallyManifest,
  resolvePingpongRallySkin,
  type PingpongRallyEngineParams,
  type PingpongRallySkinConfig,
} from "./manifest.js";
export {
  AI_Y,
  COURT_BOTTOM,
  COURT_LEFT,
  COURT_RIGHT,
  COURT_TOP,
  PLAYER_Y,
  createPingpongRallyState,
  movePlayerPaddle,
  setPingpongKeyDir,
  startPingpongRally,
  stepPingpongRally,
  type PingpongRallyState,
  type PingpongStepResult,
} from "./simulation.js";
