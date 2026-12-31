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
  golfPuttManifest,
  resolveGolfPuttSkin,
  type GolfPuttSkinConfig,
} from "./manifest.js";
import { renderGolfPutt } from "./renderer.js";
import {
  aimGolfPutt,
  createGolfPuttState,
  destroyGolfPutt,
  pauseGolfPutt,
  puttBall,
  resetGolfPutt,
  resumeGolfPutt,
  startGolfPutt,
  stepGolfPutt,
} from "./simulation.js";

function collectGolfImages(skin: GolfPuttSkinConfig): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.bgImage) out.bgImage = skin.bgImage;
  return out;
}

export const golfPuttModule: GameModule = {
  manifest: golfPuttManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 120 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createGolfPuttState(durationSec);
    let skin: GolfPuttSkinConfig = resolveGolfPuttSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderGolfPutt(stage.ctx, state, skin, spriteBank.getAll(), particles);
      }
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: golfPuttManifest.logicalWidth,
      logicalHeight: golfPuttManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: golfPuttManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        pointerDownId = event.pointerId;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        aimGolfPutt(state, pt.x, pt.y);
        render();
      },
      onPointerMove: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId !== null && event.pointerId !== pointerDownId) return;
        if (!state.aiming) return;
        aimGolfPutt(state, pt.x, pt.y);
      },
      onPointerUp: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId !== null && event.pointerId !== pointerDownId) return;
        pointerDownId = null;
        if (!state.aiming) return;
        if (puttBall(state, pt.x, pt.y)) {
          audio.play("tick");
        }
      },
      onPointerCancel: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          pointerDownId = null;
          state.aiming = false;
        }
      },
      onKeyDown: (event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (event.code === "Space") {
          event.preventDefault();
          void audio.unlock();
          if (puttBall(state, state.holeX, state.holeY)) {
            audio.play("tick");
          }
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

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

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        if (destroyed || paused) return;
        particles.update(dt);
        const res = stepGolfPutt(state, dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 26 : 10,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 0,
            drag: 0.94,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.sunk) audio.play("win");
        else if (res.collided) audio.play("tick");
        emitScore(res.scoreDelta);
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

    void spriteBank.sync(collectGolfImages(skin));
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        particles.clear();
        startGolfPutt(state);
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
        pointerDownId = null;
        pauseGolfPutt(state);
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        resumeGolfPutt(state);
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        particles.clear();
        resetGolfPutt(state);
        lastProgressBucket = -1;
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveGolfPuttSkin(next);
        void spriteBank.sync(collectGolfImages(skin));
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        paused = false;
        pointerDownId = null;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyGolfPutt(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_GOLF_PUTT_SKIN,
  golfPuttEngineParamsSchema,
  engineParamsSchema,
  golfPuttManifest,
  resolveGolfPuttSkin,
  type GolfPuttEngineParams,
  type GolfPuttSkinConfig,
} from "./manifest.js";
export {
  resolveGolfPuttBackdropMode,
  type GolfPuttBackdropMode,
} from "./renderer.js";
export {
  BALL_RADIUS,
  BUMPER_RADIUS,
  COURSE_BOTTOM,
  COURSE_LEFT,
  COURSE_RIGHT,
  COURSE_TOP,
  HOLE_RADIUS,
  MAX_SCORE,
  TEE_X,
  TEE_Y,
  aimGolfPutt,
  createGolfPuttState,
  destroyGolfPutt,
  pauseGolfPutt,
  puttBall,
  resetGolfPutt,
  resumeGolfPutt,
  startGolfPutt,
  stepGolfPutt,
  type GolfAngledWall,
  type GolfBurstPoint,
  type GolfPopup,
  type GolfPuttState,
  type GolfPuttStepResult,
  type GolfRing,
  type GolfSandZone,
} from "./simulation.js";
