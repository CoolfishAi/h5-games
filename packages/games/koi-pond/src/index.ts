import {
  AudioController,
  FixedTimestepLoop,
  ParticleSystem,
  SkinSpriteBank,
  createCanvasStage,
} from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  koiPondEngineParamsSchema,
  koiPondManifest,
  resolveKoiPondSkin,
  type KoiPondSkinConfig,
} from "./manifest.js";
import { renderKoiPondCanvas } from "./renderer.js";
import {
  createKoiPondState,
  stepKoiPond,
  type KoiPondPhase,
} from "./simulation.js";

export function shouldAcceptKoiPondInput(
  phase: KoiPondPhase,
  paused: boolean,
  target?: unknown,
): boolean {
  if (paused || phase === "requesting" || phase === "swimming") {
    return false;
  }
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) return false;
    const rawTag = Reflect.get(target, "tagName");
    const tag = typeof rawTag === "string" ? rawTag.toUpperCase() : "";
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      tag === "BUTTON" ||
      tag === "A"
    ) {
      return false;
    }
    const getAttr = Reflect.get(target, "getAttribute");
    if (
      typeof getAttr === "function" &&
      String(getAttr.call(target, "role") ?? "").toLowerCase() === "button"
    ) {
      return false;
    }
    const closest = Reflect.get(target, "closest");
    if (
      typeof closest === "function" &&
      closest.call(
        target,
        "button,a,[role='button'],input,textarea,select,[contenteditable]",
      )
    ) {
      return false;
    }
  }
  return true;
}

export const koiPondModule: GameModule = {
  manifest: koiPondManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (!computedPosition || computedPosition === "static") {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 120 });
    const parsedParams = koiPondEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const state = createKoiPondState(params.swimDurationMs);

    let skin: KoiPondSkinConfig = resolveKoiPondSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let swimSparkAccumSec = 0;

    const render = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderKoiPondCanvas(
        stage.ctx,
        state,
        skin,
        spriteBank.get("koi"),
        particles,
      );
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const triggerDraw = (target?: unknown): void => {
      if (destroyed || !shouldAcceptKoiPondInput(state.phase, paused, target)) {
        return;
      }
      void audio.unlock();
      state.phase = "requesting";
      context.emit({ kind: "draw_request", source: "wheel_spin" });
      render();
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: koiPondManifest.logicalWidth,
      logicalHeight: koiPondManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: koiPondManifest.name,
      onResize: () => {
        render();
      },
      onPointerUp: (_pt, event) => {
        triggerDraw(event.target);
      },
      onKeyDown: (event) => {
        if (event.code === "Space" || event.code === "Enter") {
          if (shouldAcceptKoiPondInput(state.phase, paused, event.target)) {
            event.preventDefault();
            triggerDraw(event.target);
          }
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";
    stage.canvas.style.touchAction = "manipulation";
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const wasSwimming = state.phase === "swimming";
        const done = stepKoiPond(state, dt);
        if (wasSwimming && !done && state.phase === "swimming") {
          swimSparkAccumSec += dt;
          if (swimSparkAccumSec >= 0.09) {
            swimSparkAccumSec -= 0.09;
            particles.burst({
              x: state.koiX,
              y: state.koiY,
              count: 4,
              colors: ["#FDA4AF", "#FBCFE8", skin.accentColor, "#BAE6FD", "#FFFFFF"],
              speedMin: 25,
              speedMax: 95,
              sizeMin: 3,
              sizeMax: 8,
              lifeMin: 0.35,
              lifeMax: 0.75,
              gravity: 15,
              drag: 0.96,
              shapes: ["circle", "star"],
            });
          }
        }
        if (done && !destroyed) {
          const isWin = state.outcome?.kind === "win";
          particles.burst({
            x: state.koiX,
            y: state.koiY,
            count: isWin ? 34 : 16,
            colors: isWin
              ? [skin.accentColor, "#FEF08A", "#F97316", "#FDA4AF", "#FFFFFF"]
              : [skin.themePrimary, "#67E8F9", "#FBCFE8", "#FFFFFF"],
            speedMin: isWin ? 90 : 60,
            speedMax: isWin ? 300 : 200,
            sizeMin: isWin ? 5 : 4,
            sizeMax: isWin ? 12 : 9,
            lifeMin: 0.4,
            lifeMax: isWin ? 1.0 : 0.8,
            gravity: isWin ? 60 : 40,
            drag: 0.95,
            shapes: isWin ? ["star", "circle"] : ["circle", "star"],
          });
          audio.play(isWin ? "win" : "lose");
          context.emit({ kind: "reveal_complete", prizeId: state.targetPrizeId });
        }
      },
      render,
    });

    void spriteBank.sync({ koi: skin.koiImage });
    render();
    loop.start();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        if (loop.getState() === "paused") {
          loop.resume();
        } else if (loop.getState() === "idle") {
          loop.start();
        }
        triggerDraw();
      },
      pause(): void {
        paused = true;
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        if (loop.getState() === "paused") {
          loop.resume();
        } else if (loop.getState() === "idle") {
          loop.start();
        }
      },
      reset(): void {
        paused = false;
        particles.clear();
        swimSparkAccumSec = 0;
        state.phase = "idle";
        state.swimElapsedSec = 0;
        state.targetPrizeId = null;
        state.outcome = null;
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveKoiPondSkin(nextSkin);
        void spriteBank.sync({ koi: skin.koiImage });
        render();
      },
      dispatch(command: ShellCommand): void {
        if (destroyed || command.kind !== "reveal_draw") return;
        if (state.phase === "swimming") return;
        state.phase = "swimming";
        state.swimElapsedSec = 0;
        state.targetPrizeId = command.prizeId;
        state.outcome = command.outcome;
        swimSparkAccumSec = 0;
        particles.burst({
          x: 375,
          y: 450,
          count: 18,
          colors: [skin.accentColor, "#FEF08A", "#67E8F9", "#FFFFFF"],
          speedMin: 70,
          speedMax: 220,
          sizeMin: 4,
          sizeMax: 10,
          lifeMin: 0.4,
          lifeMax: 0.85,
          gravity: 30,
          drag: 0.95,
          shapes: ["circle", "star"],
        });
        if (!paused) {
          void audio.unlock();
          if (loop.getState() === "paused") {
            loop.resume();
          } else if (loop.getState() === "idle") {
            loop.start();
          }
        }
        render();
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_KOI_POND_SKIN,
  engineParamsSchema,
  koiPondEngineParamsSchema,
  koiPondManifest,
  resolveKoiPondSkin,
  type KoiPondEngineParams,
  type KoiPondSkinConfig,
} from "./manifest.js";
export {
  createKoiPondState,
  stepKoiPond,
  type KoiPondPhase,
  type KoiPondState,
} from "./simulation.js";
