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
  bowlingStrikeManifest,
  resolveBowlingStrikeSkin,
  type BowlingStrikeSkinConfig,
} from "./manifest.js";
import { renderBowlingStrike } from "./renderer.js";
import {
  createBowlingStrikeState,
  destroyBowlingStrike,
  rollBowlingBall,
  startBowlingStrike,
  stepBowlingStrike,
} from "./simulation.js";

export const bowlingStrikeModule: GameModule = {
  manifest: bowlingStrikeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 120 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createBowlingStrikeState(durationSec);
    let skin: BowlingStrikeSkinConfig = resolveBowlingStrikeSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderBowlingStrike(
          stage.ctx,
          state,
          skin,
          spriteBank.get("ball"),
          particles,
        );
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
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: bowlingStrikeManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        if (rollBowlingBall(state, pt.x)) {
          audio.play("tick");
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          void audio.unlock();
          if (rollBowlingBall(state)) {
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
        particles.update(dt);
        const res = stepBowlingStrike(state, dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 26 : 10,
            colors: [pt.color, skin.themePrimary, skin.accentColor, "#FFFFFF"],
            gravity: 0,
            drag: 0.94,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.strike) audio.play("win");
        else if (res.pinsKnocked > 0) audio.play("catch");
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

    void spriteBank.sync({ ball: skin.ballImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        particles.clear();
        startBowlingStrike(state);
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
        particles.clear();
        startBowlingStrike(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveBowlingStrikeSkin(next);
        void spriteBank.sync({ ball: skin.ballImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyBowlingStrike(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_BOWLING_STRIKE_SKIN,
  bowlingStrikeEngineParamsSchema,
  engineParamsSchema,
  bowlingStrikeManifest,
  resolveBowlingStrikeSkin,
  type BowlingStrikeEngineParams,
  type BowlingStrikeSkinConfig,
} from "./manifest.js";
export {
  BALL_RADIUS,
  LANE_LEFT,
  LANE_RIGHT,
  LANE_TOP,
  PIN_RADIUS,
  createBowlingStrikeState,
  destroyBowlingStrike,
  rollBowlingBall,
  startBowlingStrike,
  stepBowlingStrike,
  type BowlingBurstPoint,
  type BowlingPin,
  type BowlingPopup,
  type BowlingStepResult,
  type BowlingStrikeState,
} from "./simulation.js";
