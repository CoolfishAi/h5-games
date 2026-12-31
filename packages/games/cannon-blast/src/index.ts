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
  cannonBlastManifest,
  resolveCannonBlastSkin,
  type CannonBlastSkinConfig,
} from "./manifest.js";
import { renderCannonBlast } from "./renderer.js";
import {
  CANNON_X,
  CANNON_Y,
  aimCannonAt,
  createCannonBlastState,
  destroyCannonBlast,
  fireCannonBall,
  setCannonTurnDir,
  startCannonBlast,
  stepCannonBlast,
} from "./simulation.js";

export const cannonBlastModule: GameModule = {
  manifest: cannonBlastManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createCannonBlastState(durationSec);
    let skin: CannonBlastSkinConfig = resolveCannonBlastSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let leftPressed = false;
    let rightPressed = false;

    const syncTurnKeys = (): void => {
      const dir: -1 | 0 | 1 =
        rightPressed === leftPressed ? 0 : rightPressed ? 1 : -1;
      setCannonTurnDir(state, dir);
    };

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderCannonBlast(
          stage.ctx,
          state,
          skin,
          spriteBank.get("cannon"),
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

    const emitMuzzleBurst = (): void => {
      const mx = CANNON_X + Math.cos(state.aimAngle) * 56;
      const my = CANNON_Y + Math.sin(state.aimAngle) * 56;
      particles.burst({
        x: mx,
        y: my,
        count: 8,
        colors: [skin.accentColor, "#FFFFFF", skin.themePrimary],
        speedMin: 80,
        speedMax: 220,
        angleMin: state.aimAngle - 0.55,
        angleMax: state.aimAngle + 0.55,
        lifeMin: 0.18,
        lifeMax: 0.36,
        gravity: 220,
        drag: 0.94,
        shapes: ["circle", "star"],
      });
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: cannonBlastManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        pointerDownId = e.pointerId;
        try {
          stage.canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        aimCannonAt(state, pt.x, pt.y);
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
        if (pointerDownId !== null || e.pointerType === "mouse") {
          aimCannonAt(state, pt.x, pt.y);
        }
      },
      onPointerUp: (pt, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId === null || e.pointerId !== pointerDownId) return;
        pointerDownId = null;
        aimCannonAt(state, pt.x, pt.y);
        if (fireCannonBall(state)) {
          audio.play("tick");
          emitMuzzleBurst();
        }
      },
      onPointerCancel: (_pt, e) => {
        if (pointerDownId === null || e.pointerId === pointerDownId) {
          pointerDownId = null;
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          void audio.unlock();
          if (fireCannonBall(state)) {
            audio.play("tick");
            emitMuzzleBurst();
          }
        } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          leftPressed = true;
          syncTurnKeys();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          rightPressed = true;
          syncTurnKeys();
        }
      },
      onKeyUp: (e) => {
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          leftPressed = false;
          syncTurnKeys();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          rightPressed = false;
          syncTurnKeys();
        }
      },
    });
    stage.canvas.style.cursor = "crosshair";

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
        particles.update(dt);
        const res = stepCannonBlast(state, dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 22 : 12,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 300,
            drag: 0.95,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.destroyedChest || res.waveCleared) audio.play("catch");
        else if (res.destroyedCrate || res.bouncedWall) audio.play("tick");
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

    void spriteBank.sync({ cannon: skin.cannonImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        leftPressed = false;
        rightPressed = false;
        particles.clear();
        startCannonBlast(state);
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
        leftPressed = false;
        rightPressed = false;
        syncTurnKeys();
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        pointerDownId = null;
        leftPressed = false;
        rightPressed = false;
        particles.clear();
        startCannonBlast(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveCannonBlastSkin(next);
        void spriteBank.sync({ cannon: skin.cannonImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyCannonBlast(state);
        stage.destroy();
        void audio.dispose();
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
  destroyCannonBlast,
  fireCannonBall,
  setCannonTurnDir,
  startCannonBlast,
  stepCannonBlast,
  type CannonBall,
  type CannonBlastState,
  type CannonBlastStepResult,
  type CannonBlock,
  type CannonBlockKind,
  type CannonBurstPoint,
  type CannonDebris,
} from "./simulation.js";
