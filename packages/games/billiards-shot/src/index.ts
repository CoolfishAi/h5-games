import {
  AssetLoader,
  type AssetImageLike,
  AudioController,
  FixedTimestepLoop,
  ViewportScaler,
} from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import {
  billiardsShotEngineParamsSchema,
  billiardsShotManifest,
  resolveBilliardsShotSkin,
  type BilliardsShotSkinConfig,
} from "./manifest.js";
import { renderBilliardsShot } from "./renderer.js";
import {
  aimBilliardsCue,
  createBilliardsShotState,
  shootBilliardsCue,
  shootBilliardsTowardNearest,
  startBilliardsShot,
  stepBilliardsShot,
} from "./simulation.js";

export const billiardsShotModule: GameModule = {
  manifest: billiardsShotManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:crosshair;";
    canvas.setAttribute("aria-label", billiardsShotManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createBilliardsShotState(durationSec);
    let skin: BilliardsShotSkinConfig = resolveBilliardsShotSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let spriteImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;

    const loadSprite = (next: BilliardsShotSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.ballImage) {
        spriteImg = undefined;
        return;
      }
      void loader.load({ s: next.ballImage }).then((r) => {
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

    const render = (): void => {
      if (ctx && !destroyed) renderBilliardsShot(ctx, state, skin, spriteImg);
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
        const res = stepBilliardsShot(state, dt);
        if (res.pocketedCount > 0) audio.play("catch");
        else if (res.scratched) audio.play("bomb");
        else if (res.collided) audio.play("tick");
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
      aimBilliardsCue(state, pt.x, pt.y);
      render();
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
      if (!state.aiming) return;
      const pt = toLogical(e);
      aimBilliardsCue(state, pt.x, pt.y);
    };

    const onPointerUp = (e: PointerEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
      pointerDownId = null;
      if (!state.aiming) return;
      const pt = toLogical(e);
      aimBilliardsCue(state, pt.x, pt.y);
      if (shootBilliardsCue(state)) {
        audio.play("tick");
      }
    };

    const onPointerCancel = (): void => {
      pointerDownId = null;
      state.aiming = false;
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        void audio.unlock();
        if (shootBilliardsTowardNearest(state)) {
          audio.play("tick");
        }
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    win?.addEventListener("pointermove", onPointerMove);
    win?.addEventListener("pointerup", onPointerUp);
    win?.addEventListener("pointercancel", onPointerCancel);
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
        pointerDownId = null;
        startBilliardsShot(state);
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
        startBilliardsShot(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveBilliardsShotSkin(next);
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
  DEFAULT_BILLIARDS_SHOT_SKIN,
  billiardsShotEngineParamsSchema,
  engineParamsSchema,
  billiardsShotManifest,
  resolveBilliardsShotSkin,
  type BilliardsShotEngineParams,
  type BilliardsShotSkinConfig,
} from "./manifest.js";
export {
  BILLIARDS_POCKETS,
  aimBilliardsCue,
  createBilliardsShotState,
  isBilliardsTableSettled,
  shootBilliardsCue,
  shootBilliardsTowardNearest,
  startBilliardsShot,
  stepBilliardsShot,
  type BilliardsBall,
  type BilliardsPocket,
  type BilliardsShotState,
  type BilliardsStepResult,
} from "./simulation.js";
