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
  bubbleShooterManifest,
  resolveBubbleShooterSkin,
  type BubbleShooterSkinConfig,
} from "./manifest.js";
import { renderBubbleShooter } from "./renderer.js";
import {
  LAUNCHER_X,
  LAUNCHER_Y,
  aimBubbleAt,
  createBubbleShooterState,
  destroyBubbleShooter,
  fireBubble,
  pauseBubbleShooter,
  resetBubbleShooter,
  resumeBubbleShooter,
  setBubbleAimTurnDir,
  startBubbleShooter,
  stepBubbleShooter,
} from "./simulation.js";

function collectBubbleImages(
  skin: BubbleShooterSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.bgImage) out.bgImage = skin.bgImage;
  return out;
}

export const bubbleShooterModule: GameModule = {
  manifest: bubbleShooterManifest,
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
    const particles = new ParticleSystem({ maxParticles: 180 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 35;
    const state = createBubbleShooterState(durationSec);

    let skin: BubbleShooterSkinConfig = resolveBubbleShooterSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let leftPressed = false;
    let rightPressed = false;

    const syncTurnKeys = (): void => {
      const dir: -1 | 0 | 1 =
        rightPressed === leftPressed ? 0 : rightPressed ? 1 : -1;
      setBubbleAimTurnDir(state, dir);
    };

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderBubbleShooter(
          stage.ctx,
          state,
          skin,
          spriteBank.get("bgImage"),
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

    const emitLaunchBurst = (): void => {
      particles.burst({
        x: LAUNCHER_X + Math.cos(state.aimAngle) * 34,
        y: LAUNCHER_Y + Math.sin(state.aimAngle) * 34,
        count: 7,
        colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"],
        speedMin: 60,
        speedMax: 180,
        angleMin: state.aimAngle - 0.5,
        angleMax: state.aimAngle + 0.5,
        lifeMin: 0.16,
        lifeMax: 0.34,
        gravity: 160,
        drag: 0.94,
        shapes: ["circle", "star"],
      });
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: bubbleShooterManifest.logicalWidth,
      logicalHeight: bubbleShooterManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: bubbleShooterManifest.name,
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
        aimBubbleAt(state, pt.x, pt.y);
        render();
      },
      onPointerMove: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId !== null && event.pointerId !== pointerDownId) return;
        if (pointerDownId !== null || event.pointerType === "mouse") {
          aimBubbleAt(state, pt.x, pt.y);
        }
      },
      onPointerUp: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId === null || event.pointerId !== pointerDownId) return;
        pointerDownId = null;
        if (fireBubble(state, pt.x, pt.y)) {
          audio.play("tick");
          emitLaunchBurst();
        }
      },
      onPointerCancel: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          pointerDownId = null;
        }
      },
      onKeyDown: (event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (
          event.code === "Space" ||
          event.code === "Enter" ||
          event.code === "ArrowUp"
        ) {
          event.preventDefault();
          void audio.unlock();
          if (fireBubble(state)) {
            audio.play("tick");
            emitLaunchBurst();
          }
        } else if (event.code === "ArrowLeft" || event.code === "KeyA") {
          event.preventDefault();
          leftPressed = true;
          syncTurnKeys();
        } else if (event.code === "ArrowRight" || event.code === "KeyD") {
          event.preventDefault();
          rightPressed = true;
          syncTurnKeys();
        }
      },
      onKeyUp: (event) => {
        if (event.code === "ArrowLeft" || event.code === "KeyA") {
          leftPressed = false;
          syncTurnKeys();
        } else if (event.code === "ArrowRight" || event.code === "KeyD") {
          rightPressed = false;
          syncTurnKeys();
        }
      },
    });
    stage.canvas.style.cursor = "crosshair";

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
        const res = stepBubbleShooter(state, dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 16 : 8,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            speedMin: pt.major ? 85 : 55,
            speedMax: pt.major ? 260 : 170,
            gravity: 340,
            drag: 0.95,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.droppedCount > 0 || res.boardCleared) {
          audio.play("win");
        } else if (res.poppedCount > 0) {
          audio.play("catch");
        } else if (res.wallBounced || res.snapped) {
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
            metrics: { maxCombo: state.maxCombo },
          });
          loop.pause();
        }
      },
      render,
    });

    void spriteBank.sync(collectBubbleImages(skin));
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        leftPressed = false;
        rightPressed = false;
        particles.clear();
        void audio.unlock();
        startBubbleShooter(state);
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
        pauseBubbleShooter(state);
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        resumeBubbleShooter(state);
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        leftPressed = false;
        rightPressed = false;
        particles.clear();
        resetBubbleShooter(state);
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveBubbleShooterSkin(next);
        void spriteBank.sync(collectBubbleImages(skin));
        render();
      },
      dispatch(_cmd: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        pointerDownId = null;
        leftPressed = false;
        rightPressed = false;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyBubbleShooter(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_BUBBLE_SHOOTER_SKIN,
  bubbleShooterEngineParamsSchema,
  bubbleShooterManifest,
  engineParamsSchema,
  resolveBubbleShooterSkin,
  type BubbleShooterEngineParams,
  type BubbleShooterSkinConfig,
} from "./manifest.js";
export {
  renderBubbleShooter,
  resolveBubbleBackdropMode,
  type BubbleBackdropMode,
  type BubbleShooterRenderArgs,
} from "./renderer.js";
export {
  ARENA_LEFT,
  ARENA_RIGHT,
  BUBBLE_COLORS,
  BUBBLE_RADIUS,
  CEILING_Y,
  COLS,
  FLOOR_Y,
  LAUNCHER_X,
  LAUNCHER_Y,
  MAX_SCORE,
  ROW_SPACING,
  SHOT_SPEED,
  aimBubbleAt,
  cellPos,
  createBubbleShooterState,
  destroyBubbleShooter,
  fireBubble,
  isBubbleShooterDestroyed,
  pauseBubbleShooter,
  resetBubbleShooter,
  resumeBubbleShooter,
  rowColCount,
  setBubbleAimTurnDir,
  startBubbleShooter,
  stepBubbleShooter,
  type BubbleBurstPoint,
  type BubbleCell,
  type BubblePopup,
  type BubbleShooterPhase,
  type BubbleShooterState,
  type BubbleShooterStepResult,
  type BubbleShot,
  type FallingBubble,
} from "./simulation.js";
