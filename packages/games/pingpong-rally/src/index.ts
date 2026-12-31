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
  pingpongRallyManifest,
  resolvePingpongRallySkin,
  type PingpongRallySkinConfig,
} from "./manifest.js";
import { renderPingpongRally } from "./renderer.js";
import {
  createPingpongRallyState,
  destroyPingpongRally,
  movePlayerPaddle,
  pausePingpongRally,
  resetPingpongRally,
  resumePingpongRally,
  setPingpongKeyDir,
  startPingpongRally,
  stepPingpongRally,
} from "./simulation.js";

function collectPingpongImages(
  skin: PingpongRallySkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.paddleImage) out.paddleImage = skin.paddleImage;
  if (skin.bgImage) out.bgImage = skin.bgImage;
  return out;
}

export const pingpongRallyModule: GameModule = {
  manifest: pingpongRallyManifest,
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
    const particles = new ParticleSystem({ maxParticles: 160 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createPingpongRallyState(durationSec);

    let skin: PingpongRallySkinConfig = resolvePingpongRallySkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let leftPressed = false;
    let rightPressed = false;

    const syncKeyDir = (): void => {
      const dir: -1 | 0 | 1 =
        rightPressed === leftPressed ? 0 : rightPressed ? 1 : -1;
      setPingpongKeyDir(state, dir);
    };

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderPingpongRally(
          stage.ctx,
          state,
          skin,
          {
            paddleImage: spriteBank.get("paddleImage"),
            bgImage: spriteBank.get("bgImage"),
          },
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
      logicalWidth: pingpongRallyManifest.logicalWidth,
      logicalHeight: pingpongRallyManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: pingpongRallyManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        movePlayerPaddle(state, pt.x);
      },
      onPointerMove: (pt) => {
        if (destroyed || paused || state.phase !== "playing") return;
        movePlayerPaddle(state, pt.x);
      },
      onKeyDown: (event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (event.code === "ArrowLeft" || event.code === "KeyA") {
          event.preventDefault();
          leftPressed = true;
          syncKeyDir();
        } else if (event.code === "ArrowRight" || event.code === "KeyD") {
          event.preventDefault();
          rightPressed = true;
          syncKeyDir();
        }
      },
      onKeyUp: (event) => {
        if (event.code === "ArrowLeft" || event.code === "KeyA") {
          leftPressed = false;
          syncKeyDir();
        } else if (event.code === "ArrowRight" || event.code === "KeyD") {
          rightPressed = false;
          syncKeyDir();
        }
      },
    });
    stage.canvas.style.cursor = "ew-resize";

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
        const res = stepPingpongRally(state, dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 22 : 10,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            speedMin: pt.major ? 95 : 65,
            speedMax: pt.major ? 280 : 190,
            gravity: 260,
            drag: 0.95,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.smashTriggered || res.aiBeaten) audio.play("catch");
        else if (res.playerMissed) audio.play("bomb");
        else if (res.playerReturned || res.aiReturned || res.wallBounced) {
          audio.play("tick");
        }
        emitScore(res.scoreDelta);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
            metrics: { maxCombo: state.maxCombo, maxRally: state.maxRally },
          });
          loop.pause();
        }
      },
      render,
    });

    void spriteBank.sync(collectPingpongImages(skin));
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        leftPressed = false;
        rightPressed = false;
        particles.clear();
        void audio.unlock();
        startPingpongRally(state);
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
        leftPressed = false;
        rightPressed = false;
        syncKeyDir();
        pausePingpongRally(state);
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        resumePingpongRally(state);
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        leftPressed = false;
        rightPressed = false;
        particles.clear();
        resetPingpongRally(state);
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolvePingpongRallySkin(next);
        void spriteBank.sync(collectPingpongImages(skin));
        render();
      },
      dispatch(_cmd: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        leftPressed = false;
        rightPressed = false;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyPingpongRally(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_PINGPONG_RALLY_SKIN,
  engineParamsSchema,
  pingpongRallyEngineParamsSchema,
  pingpongRallyManifest,
  resolvePingpongRallySkin,
  type PingpongRallyEngineParams,
  type PingpongRallySkinConfig,
} from "./manifest.js";
export {
  renderPingpongRally,
  type PingpongRenderImages,
} from "./renderer.js";
export {
  AI_PADDLE_W,
  AI_Y,
  BALL_RADIUS,
  COURT_BOTTOM,
  COURT_LEFT,
  COURT_RIGHT,
  COURT_TOP,
  MAX_SCORE,
  NET_Y,
  PADDLE_H,
  PLAYER_PADDLE_W,
  PLAYER_Y,
  createPingpongRallyState,
  destroyPingpongRally,
  isPingpongRallyDestroyed,
  movePlayerPaddle,
  pausePingpongRally,
  resetPingpongRally,
  resumePingpongRally,
  setPingpongKeyDir,
  startPingpongRally,
  stepPingpongRally,
  type PingpongBurstPoint,
  type PingpongPopup,
  type PingpongRallyPhase,
  type PingpongRallyState,
  type PingpongRing,
  type PingpongStepResult,
  type PingpongTrailPoint,
} from "./simulation.js";
