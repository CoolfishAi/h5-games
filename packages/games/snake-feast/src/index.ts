import { AudioController, FixedTimestepLoop, ViewportScaler } from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { snakeFeastEngineParamsSchema, snakeFeastManifest, resolveSnakeFeastSkin, type SnakeFeastSkinConfig } from "./manifest.js";
import { renderSnakeFeast } from "./renderer.js";
import { createSnakeFeastState, steerSnakeToward, setSnakeDir, startSnakeFeast, stepSnakeFeast } from "./simulation.js";

export const snakeFeastModule: GameModule = {
  manifest: snakeFeastManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") context.container.style.position = "relative";
    const canvas = doc.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:pointer;";
    canvas.setAttribute("aria-label", snakeFeastManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const state = createSnakeFeastState(context.snapshot.rules.gameDurationSec ?? 35);
    let skin: SnakeFeastSkinConfig = resolveSnakeFeastSkin(context.snapshot.skin);
    let cachedRect = context.container.getBoundingClientRect();
    let destroyed = false;
    let paused = false;
    const loadSprite = (_next: SnakeFeastSkinConfig): void => {};
    const syncSize = (): void => {
      if (!ctx || destroyed) return;
      cachedRect = context.container.getBoundingClientRect();
      const dpr = win && Number.isFinite(win.devicePixelRatio) ? win.devicePixelRatio : 1;
      scaler.applyToCanvas(canvas, ctx, Math.max(1, Math.round(cachedRect.width || 340)), Math.max(1, Math.round(cachedRect.height || 400)), dpr);
    };
    const render = (): void => { if (ctx && !destroyed) renderSnakeFeast(ctx, state, skin); };
    const emitScore = (delta: number): void => {
      if (delta !== 0 && !destroyed) context.emit({ kind: "score", score: state.score, delta, combo: state.combo });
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
        const res = stepSnakeFeast(state, dt);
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
      const lx = ((e.clientX - cachedRect.left) / (cachedRect.width || 340)) * 750;
      const ly = ((e.clientY - cachedRect.top) / (cachedRect.height || 400)) * 900;
      void lx; void ly;
      steerSnakeToward(state, lx, ly);
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "ArrowUp") setSnakeDir(state, 0, -1); else if (e.code === "ArrowDown") setSnakeDir(state, 0, 1); else if (e.code === "ArrowLeft") setSnakeDir(state, -1, 0); else if (e.code === "ArrowRight") setSnakeDir(state, 1, 0);
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    win?.addEventListener("keydown", onKeyDown);
    loadSprite(skin);
    syncSize();
    render();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") { ro = new ResizeObserver(() => { syncSize(); render(); }); ro.observe(context.container); }
    return {
      start(): void {
        if (destroyed) return; paused = false; startSnakeFeast(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start(); else loop.resume();
        render();
      },
      pause(): void { paused = true; loop.pause(); },
      resume(): void { paused = false; if (state.phase === "playing") loop.resume(); },
      reset(): void { startSnakeFeast(state); state.phase = "idle"; loop.pause(); render(); },
      setMuted(m: boolean): void { audio.setMuted(m); },
      applySkin(next: Readonly<Record<string, string>>): void { skin = resolveSnakeFeastSkin(next); loadSprite(skin); render(); },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return; destroyed = true; loop.destroy(); ro?.disconnect();
        canvas.removeEventListener("pointerdown", onPointerDown);
        win?.removeEventListener("keydown", onKeyDown);
        void audio.dispose();
        if (canvas.parentElement === context.container) context.container.removeChild(canvas);
      },
    };
  },
};

export { DEFAULT_SNAKE_FEAST_SKIN, snakeFeastEngineParamsSchema, engineParamsSchema, snakeFeastManifest, resolveSnakeFeastSkin, type SnakeFeastSkinConfig } from "./manifest.js";
export { createSnakeFeastState, startSnakeFeast, stepSnakeFeast } from "./simulation.js";
