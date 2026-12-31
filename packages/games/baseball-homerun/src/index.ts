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
  baseballHomerunEngineParamsSchema,
  baseballHomerunManifest,
  resolveBaseballHomerunSkin,
  type BaseballHomerunSkinConfig,
} from "./manifest.js";
import {
  renderBaseballHomerun,
  resolveBaseballHomerunBackdropMode,
} from "./renderer.js";
import {
  STRIKE_ZONE_Y,
  createBaseballHomerunState,
  startBaseballHomerun,
  stepBaseballHomerun,
  swingBaseballBat,
  type BaseballHomerunState,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignBaseballHomerunRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptBaseballHomerunInput(
  phase: BaseballHomerunState["phase"],
  paused: boolean,
  target?: unknown,
): boolean {
  if (phase !== "playing" || paused) return false;
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) return false;
    const rawTag = Reflect.get(target, "tagName");
    if (
      typeof rawTag === "string" &&
      IGNORED_INPUT_TAGS.has(rawTag.toUpperCase())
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

export const baseballHomerunModule: GameModule = {
  manifest: baseballHomerunManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignBaseballHomerunRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 180 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createBaseballHomerunState(durationSec);
    let skin: BaseballHomerunSkinConfig = resolveBaseballHomerunSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let trailAccumSec = 0;

    const render = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderBaseballHomerun(
        stage.ctx,
        state,
        skin,
        spriteBank.get("batImage"),
        particles,
      );
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const syncSkinSprites = (next: BaseballHomerunSkinConfig): void => {
      void spriteBank.sync({ batImage: next.batImage });
    };

    const emitScore = (delta: number): void => {
      if (delta !== 0 && !destroyed) {
        context.emit({
          kind: "score",
          score: state.score,
          delta,
          combo: state.combo,
        });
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

    const handleSwing = (): void => {
      if (destroyed || paused || state.phase !== "playing") return;
      void audio.unlock();
      const res = swingBaseballBat(state);
      if (!res.swung) return;
      if (res.outcome === "homerun") {
        audio.play("catch");
        particles.burst({
          x: state.ballX,
          y: STRIKE_ZONE_Y,
          count: 28,
          colors: [skin.accentColor, skin.themePrimary, "#F59E0B", "#FFFFFF"],
          speedMin: 140,
          speedMax: 400,
          sizeMin: 5,
          sizeMax: 13,
          lifeMin: 0.35,
          lifeMax: 0.8,
          gravity: 260,
          drag: 0.94,
          shapes: ["star", "circle", "rect"],
        });
        particles.burst({
          x: 375 + state.flyVx * 0.45,
          y: 190,
          count: 22,
          colors: [skin.accentColor, "#38BDF8", "#F43F5E", "#FFFFFF"],
          speedMin: 110,
          speedMax: 340,
          sizeMin: 5,
          sizeMax: 12,
          lifeMin: 0.35,
          lifeMax: 0.82,
          gravity: 220,
          drag: 0.94,
          shapes: ["star", "circle"],
        });
      } else if (res.outcome === "hit") {
        audio.play("tick");
        particles.burst({
          x: state.ballX,
          y: state.ballY,
          count: 14,
          colors: ["#34D399", skin.accentColor, "#FFFFFF"],
          speedMin: 100,
          speedMax: 260,
          sizeMin: 4,
          sizeMax: 9,
          lifeMin: 0.25,
          lifeMax: 0.55,
          gravity: 240,
          drag: 0.94,
          shapes: ["star", "circle"],
        });
      } else if (res.outcome === "strike") {
        audio.play("bomb");
        particles.burst({
          x: 375,
          y: STRIKE_ZONE_Y,
          count: 8,
          colors: ["#FDA4AF", "#CBD5E1", "#FFFFFF"],
          speedMin: 60,
          speedMax: 160,
          sizeMin: 3,
          sizeMax: 7,
          lifeMin: 0.2,
          lifeMax: 0.4,
          gravity: 180,
          drag: 0.92,
          shapes: ["circle", "rect"],
        });
      } else {
        audio.play("tick");
      }
      emitScore(res.scoreDelta);
      render();
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: baseballHomerunManifest.logicalWidth,
      logicalHeight: baseballHomerunManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: baseballHomerunManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (_pt, event) => {
        if (
          destroyed ||
          !shouldAcceptBaseballHomerunInput(state.phase, paused, event.target)
        ) {
          return;
        }
        handleSwing();
      },
      onKeyDown: (event) => {
        if (
          destroyed ||
          !shouldAcceptBaseballHomerunInput(state.phase, paused, event.target)
        ) {
          return;
        }
        if (event.code === "Space") {
          event.preventDefault();
          handleSwing();
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const res = stepBaseballHomerun(state, dt);
        if (
          state.phase === "playing" &&
          state.pitchStatus === "hit_fly" &&
          state.flyIsHomerun
        ) {
          trailAccumSec += dt;
          if (trailAccumSec >= 0.04) {
            trailAccumSec -= 0.04;
            particles.burst({
              x: state.ballX,
              y: state.ballY,
              count: 2,
              colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"],
              speedMin: 40,
              speedMax: 120,
              sizeMin: 4,
              sizeMax: 8,
              lifeMin: 0.18,
              lifeMax: 0.34,
              gravity: 80,
              drag: 0.94,
              shapes: ["star", "circle"],
            });
          }
        } else {
          trailAccumSec = 0;
        }
        if (res.missedStrike) audio.play("bomb");
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
          });
        }
      },
      render: () => {
        render();
        if (state.phase !== "playing" && particles.getActiveCount() === 0) {
          loop.pause();
        }
      },
    });

    syncSkinSprites(skin);
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        trailAccumSec = 0;
        particles.clear();
        startBaseballHomerun(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        if (destroyed) return;
        paused = true;
        trailAccumSec = 0;
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        trailAccumSec = 0;
        lastProgressBucket = -1;
        particles.clear();
        startBaseballHomerun(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveBaseballHomerunSkin(next);
        syncSkinSprites(skin);
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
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
  DEFAULT_BASEBALL_HOMERUN_SKIN,
  baseballHomerunEngineParamsSchema,
  engineParamsSchema,
  baseballHomerunManifest,
  resolveBaseballHomerunSkin,
  type BaseballHomerunEngineParams,
  type BaseballHomerunSkinConfig,
} from "./manifest.js";
export {
  resolveBaseballHomerunBackdropMode,
  type BaseballHomerunBackdropMode,
} from "./renderer.js";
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
