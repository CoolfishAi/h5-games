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
  iceHockeyManifest,
  resolveIceHockeySkin,
  type IceHockeySkinConfig,
} from "./manifest.js";
import { renderIceHockey } from "./renderer.js";
import {
  createIceHockeyState,
  destroyIceHockey,
  moveIcePaddle,
  pauseIceHockey,
  resetIceHockey,
  resumeIceHockey,
  startIceHockey,
  stepIceHockey,
} from "./simulation.js";

function collectHockeyImages(
  skin: IceHockeySkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.bgImage) out.bgImage = skin.bgImage;
  return out;
}

export const iceHockeyModule: GameModule = {
  manifest: iceHockeyManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createIceHockeyState(durationSec);
    let skin: IceHockeySkinConfig = resolveIceHockeySkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let leftHeld = false;
    let rightHeld = false;
    let upHeld = false;
    let downHeld = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderIceHockey(stage.ctx, state, skin, spriteBank.getAll(), particles);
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
      logicalWidth: iceHockeyManifest.logicalWidth,
      logicalHeight: iceHockeyManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: iceHockeyManifest.name,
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
        moveIcePaddle(state, pt.x, pt.y);
      },
      onPointerMove: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (
          pointerDownId !== null &&
          event.pointerId !== pointerDownId
        ) {
          return;
        }
        if (pointerDownId !== null || event.pointerType === "mouse") {
          moveIcePaddle(state, pt.x, pt.y);
        }
      },
      onPointerUp: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          pointerDownId = null;
        }
      },
      onPointerCancel: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          pointerDownId = null;
        }
      },
      onKeyDown: (event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (event.code === "ArrowLeft" || event.code === "KeyA") {
          event.preventDefault();
          leftHeld = true;
          moveIcePaddle(state, state.targetPlayerX - 48, state.targetPlayerY);
        } else if (event.code === "ArrowRight" || event.code === "KeyD") {
          event.preventDefault();
          rightHeld = true;
          moveIcePaddle(state, state.targetPlayerX + 48, state.targetPlayerY);
        } else if (event.code === "ArrowUp" || event.code === "KeyW") {
          event.preventDefault();
          upHeld = true;
          moveIcePaddle(state, state.targetPlayerX, state.targetPlayerY - 40);
        } else if (event.code === "ArrowDown" || event.code === "KeyS") {
          event.preventDefault();
          downHeld = true;
          moveIcePaddle(state, state.targetPlayerX, state.targetPlayerY + 40);
        }
      },
      onKeyUp: (event) => {
        if (event.code === "ArrowLeft" || event.code === "KeyA") leftHeld = false;
        if (event.code === "ArrowRight" || event.code === "KeyD") rightHeld = false;
        if (event.code === "ArrowUp" || event.code === "KeyW") upHeld = false;
        if (event.code === "ArrowDown" || event.code === "KeyS") downHeld = false;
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
        const keyMove = 640 * dt;
        if (leftHeld || rightHeld || upHeld || downHeld) {
          const dx = (rightHeld ? keyMove : 0) - (leftHeld ? keyMove : 0);
          const dy = (downHeld ? keyMove : 0) - (upHeld ? keyMove : 0);
          moveIcePaddle(
            state,
            state.targetPlayerX + dx,
            state.targetPlayerY + dy,
          );
        }
        particles.update(dt);
        const res = stepIceHockey(state, dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 28 : 10,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 0,
            drag: 0.94,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.scoredGoal) audio.play("win");
        else if (res.concededGoal) audio.play("bomb");
        else if (res.playerHit) audio.play("catch");
        else if (res.aiHit || res.wallHit) audio.play("tick");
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

    void spriteBank.sync(collectHockeyImages(skin));
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        upHeld = false;
        downHeld = false;
        particles.clear();
        startIceHockey(state);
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
        leftHeld = false;
        rightHeld = false;
        upHeld = false;
        downHeld = false;
        pauseIceHockey(state);
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        resumeIceHockey(state);
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        upHeld = false;
        downHeld = false;
        particles.clear();
        resetIceHockey(state);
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
        skin = resolveIceHockeySkin(next);
        void spriteBank.sync(collectHockeyImages(skin));
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        paused = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        upHeld = false;
        downHeld = false;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyIceHockey(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_ICE_HOCKEY_SKIN,
  iceHockeyEngineParamsSchema,
  engineParamsSchema,
  iceHockeyManifest,
  resolveIceHockeySkin,
  type IceHockeyEngineParams,
  type IceHockeySkinConfig,
} from "./manifest.js";
export {
  resolveIceHockeyBackdropMode,
  type IceHockeyBackdropMode,
} from "./renderer.js";
export {
  AI_DEFAULT_Y,
  AI_MALLET_RADIUS,
  AI_MAX_Y,
  AI_MIN_Y,
  GOAL_LEFT,
  GOAL_RIGHT,
  MAX_SCORE,
  PLAYER_DEFAULT_Y,
  PLAYER_MALLET_RADIUS,
  PLAYER_MAX_Y,
  PLAYER_MIN_Y,
  PUCK_RADIUS,
  RINK_BOTTOM,
  RINK_LEFT,
  RINK_RIGHT,
  RINK_TOP,
  createIceHockeyState,
  destroyIceHockey,
  moveIcePaddle,
  pauseIceHockey,
  resetIceHockey,
  resumeIceHockey,
  startIceHockey,
  stepIceHockey,
  type IceHockeyBurstPoint,
  type IceHockeyPopup,
  type IceHockeyRing,
  type IceHockeyState,
  type IceHockeyStepResult,
} from "./simulation.js";
