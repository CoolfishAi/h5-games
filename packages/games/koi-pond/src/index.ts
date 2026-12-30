import { AssetLoader, AudioController, FixedTimestepLoop, ViewportScaler, type AssetImageLike } from "@h5-games/canvas-kit";
import type { GameModule, GameRuntime, GameRuntimeContext, ShellCommand } from "@h5-games/contract";
import { koiPondEngineParamsSchema, koiPondManifest, resolveKoiPondSkin, type KoiPondSkinConfig } from "./manifest.js";
import { renderKoiPondCanvas } from "./renderer.js";
import { createKoiPondState, stepKoiPond } from "./simulation.js";

export const koiPondModule: GameModule = {
  manifest: koiPondManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    if (!context.container.style.position || context.container.style.position === "static") {
      context.container.style.position = "relative";
    }
    const canvas = doc.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:manipulation;cursor:pointer;";
    canvas.setAttribute("aria-label", koiPondManifest.name);
    context.container.textContent = "";
    context.container.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    const scaler = new ViewportScaler({ logicalWidth: 750, logicalHeight: 900, maxDpr: 2, fit: "contain" });
    const audio = new AudioController({ muted: context.muted });
    const loader = new AssetLoader({ timeoutMs: 4000 });
    const parsedParams = koiPondEngineParamsSchema.safeParse(context.snapshot.engineParams);
    const params = parsedParams.success ? parsedParams.data : {};
    const state = createKoiPondState(params.swimDurationMs);

    let skin: KoiPondSkinConfig = resolveKoiPondSkin(context.snapshot.skin);
    let koiImg: AssetImageLike | undefined;
    let skinLoadSeq = 0;
    let destroyed = false;
    let paused = false;

    const loadKoi = (next: KoiPondSkinConfig): void => {
      skinLoadSeq += 1;
      const seq = skinLoadSeq;
      if (!next.koiImage) {
        koiImg = undefined;
        return;
      }
      void loader.load({ koi: next.koiImage }).then((report) => {
        if (!destroyed && seq === skinLoadSeq) {
          koiImg = report.images.get("koi");
          render();
        }
      });
    };

    const syncSize = (): void => {
      if (!ctx || destroyed) return;
      const rect = context.container.getBoundingClientRect();
      const dpr = win && Number.isFinite(win.devicePixelRatio) ? win.devicePixelRatio : 1;
      scaler.applyToCanvas(canvas, ctx, Math.max(1, Math.round(rect.width || 340)), Math.max(1, Math.round(rect.height || 300)), dpr);
    };

    const render = (): void => {
      if (!ctx || destroyed) return;
      renderKoiPondCanvas(ctx, state, skin, koiImg);
    };

    const triggerDraw = (): void => {
      if (destroyed || paused || state.phase === "requesting" || state.phase === "swimming") return;
      void audio.unlock();
      state.phase = "requesting";
      context.emit({ kind: "draw_request", source: "wheel_spin" });
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        const done = stepKoiPond(state, dt);
        if (done && !destroyed) {
          audio.play(state.outcome?.kind === "win" ? "win" : "lose");
          context.emit({ kind: "reveal_complete", prizeId: state.targetPrizeId });
        }
      },
      render,
    });

    canvas.addEventListener("pointerup", triggerDraw);
    loadKoi(skin);
    syncSize();
    render();
    loop.start();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(() => {
        syncSize();
        render();
      });
      ro.observe(context.container);
    }

    return {
      start: triggerDraw,
      pause(): void {
        paused = true;
        loop.pause();
      },
      resume(): void {
        paused = false;
        loop.resume();
      },
      reset(): void {
        state.phase = "idle";
        state.swimElapsedSec = 0;
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveKoiPondSkin(nextSkin);
        loadKoi(skin);
        render();
      },
      dispatch(command: ShellCommand): void {
        if (destroyed || command.kind !== "reveal_draw") return;
        state.phase = "swimming";
        state.swimElapsedSec = 0;
        state.targetPrizeId = command.prizeId;
        state.outcome = command.outcome;
        if (loop.getState() === "paused") loop.resume();
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        ro?.disconnect();
        canvas.removeEventListener("pointerup", triggerDraw);
        loader.clear();
        void audio.dispose();
        if (canvas.parentElement === context.container) context.container.removeChild(canvas);
      },
    };
  },
};

export { DEFAULT_KOI_POND_SKIN, koiPondEngineParamsSchema, koiPondManifest, resolveKoiPondSkin, type KoiPondSkinConfig } from "./manifest.js";
export { createKoiPondState, stepKoiPond, type KoiPondPhase, type KoiPondState } from "./simulation.js";
