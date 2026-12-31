import {
  AssetLoader,
  type AssetImageLike,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  cannonBlastEngineParamsSchema,
  cannonBlastManifest,
  resolveCannonBlastSkin,
  type CannonBlastSkinConfig,
} from "./manifest.js";
import { renderCannonBlast } from "./renderer.js";
import {
  aimCannonAt,
  createCannonBlastState,
  fireCannonBall,
  setCannonTurnDir,
  startCannonBlast,
  stepCannonBlast,
} from "./simulation.js";

export const cannonBlastModule: GameModule = {
  manifest: cannonBlastManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair;";
    canvas.setAttribute("aria-label", cannonBlastManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createCannonBlastState(durationSec);
    let skin: CannonBlastSkinConfig = resolveCannonBlastSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let leftPressed = false;
    let rightPressed = false;
    let spriteImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: CannonBlastSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.cannonImage) {
        spriteImg = undefined;
        return;
      }
      void loader.load({ s: next.cannonImage }).then((r) => {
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

    const syncTurnKeys = (): void => {
      const dir = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
      setCannonTurnDir(state, dir as -1 | 0 | 1);
    };

    const render = (): void => {
      if (ctx && !destroyed) renderCannonBlast(ctx, state, skin, spriteImg);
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
        const res = stepCannonBlast(state, dt);
        if (res.destroyedChest || res.waveCleared) audio.play("catch");
        else if (res.destroyedCrate || res.bouncedWall) audio.play("tick");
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
      pointerDownId = e.pointerId;
      const pt = toLogical(e);
      aimCannonAt(state, pt.x, pt.y);
      render();
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
      if (pointerDownId !== null || e.pointerType === "mouse") {
        const pt = toLogical(e);
        aimCannonAt(state, pt.x, pt.y);
      }
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      if (pointerDownId === null || e.pointerId !== pointerDownId) return;
      pointerDownId = null;
      const pt = toLogical(e);
      aimCannonAt(state, pt.x, pt.y);
      if (fireCannonBall(state)) {
        audio.play("tick");
      }
    };

    const onPointerCancel = (): void => {
      pointerDownId = null;
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        void audio.unlock();
        if (fireCannonBall(state)) audio.play("tick");
      } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
        e.preventDefault();
        leftPressed = true;
        syncTurnKeys();
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        e.preventDefault();
        rightPressed = true;
        syncTurnKeys();
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        leftPressed = false;
        syncTurnKeys();
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        rightPressed = false;
        syncTurnKeys();
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    win?.addEventListener("pointermove", onPointerMove);
    win?.addEventListener("pointerup", onPointerUp);
    win?.addEventListener("pointercancel", onPointerCancel);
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
        pointerDownId = null;
        leftPressed = false;
        rightPressed = false;
        startCannonBlast(state);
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
        pointerDownId = null;
        leftPressed = false;
        rightPressed = false;
        startCannonBlast(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveCannonBlastSkin(next);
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
        win?.removeEventListener("pointercancel", onPointerCancel);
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
  DEFAULT_CANNON_BLAST_SKIN,
  cannonBlastEngineParamsSchema,
  engineParamsSchema,
  cannonBlastManifest,
  resolveCannonBlastSkin,
  type CannonBlastEngineParams,
  type CannonBlastSkinConfig,
} from "./manifest.js";
export {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BALL_RADIUS,
  BALL_SPEED,
  CANNON_X,
  CANNON_Y,
  aimCannonAt,
  buildCannonWave,
  createCannonBlastState,
  fireCannonBall,
  setCannonTurnDir,
  startCannonBlast,
  stepCannonBlast,
  type CannonBall,
  type CannonBlastState,
  type CannonBlastStepResult,
  type CannonBlock,
  type CannonBlockKind,
} from "./simulation.js";
