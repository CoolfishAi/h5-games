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
  marbleMazeManifest,
  resolveMarbleMazeSkin,
  type MarbleMazeSkinConfig,
} from "./manifest.js";
import { renderMarbleMaze } from "./renderer.js";
import { MarbleMazeSimulation } from "./simulation.js";

export const marbleMazeModule: GameModule = {
  manifest: marbleMazeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 130 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 35;
    const sim = new MarbleMazeSimulation(durationSec);
    let skin: MarbleMazeSkinConfig = resolveMarbleMazeSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let dragOrigin = { x: 0, y: 0 };
    const keys = { left: false, right: false, up: false, down: false };

    const win = context.container.ownerDocument.defaultView;

    const syncKeyTilt = (): void => {
      if (destroyed) return;
      const gx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const gy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (pointerDownId === null) {
        sim.setTilt(gx, gy);
      }
    };

    const resetInputState = (): void => {
      pointerDownId = null;
      keys.left = false;
      keys.right = false;
      keys.up = false;
      keys.down = false;
      sim.setTilt(0, 0);
    };

    const handleBlur = (): void => {
      if (destroyed) return;
      resetInputState();
    };
    win?.addEventListener("blur", handleBlur);

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderMarbleMaze(
          stage.ctx,
          sim,
          skin,
          spriteBank.get("prop"),
          spriteBank.get("bg"),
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
      ariaLabel: marbleMazeManifest.name,
      onResize: () => {
        if (!destroyed) render();
      },
      onPointerDown: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        void audio.unlock();
        pointerDownId = e.pointerId;
        dragOrigin = { x: pt.x, y: pt.y };
        try {
          stage.canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        sim.tiltTowardPoint(pt.x, pt.y);
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId === null || e.pointerId !== pointerDownId) return;
        const dx = pt.x - dragOrigin.x;
        const dy = pt.y - dragOrigin.y;
        if (Math.hypot(dx, dy) >= 16) {
          sim.setTilt(dx / 110, dy / 110);
        } else {
          sim.tiltTowardPoint(pt.x, pt.y);
        }
      },
      onPointerUp: (_pt, e) => {
        if (destroyed) return;
        if (pointerDownId !== null && e.pointerId === pointerDownId) {
          pointerDownId = null;
          syncKeyTilt();
        }
      },
      onPointerCancel: (_pt, e) => {
        if (destroyed) return;
        if (pointerDownId === null || e.pointerId === pointerDownId) {
          resetInputState();
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          void audio.unlock();
          keys.left = true;
          syncKeyTilt();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          void audio.unlock();
          keys.right = true;
          syncKeyTilt();
        } else if (e.code === "ArrowUp" || e.code === "KeyW") {
          e.preventDefault();
          void audio.unlock();
          keys.up = true;
          syncKeyTilt();
        } else if (e.code === "ArrowDown" || e.code === "KeyS") {
          e.preventDefault();
          void audio.unlock();
          keys.down = true;
          syncKeyTilt();
        }
      },
      onKeyUp: (e) => {
        if (destroyed) return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          keys.left = false;
          syncKeyTilt();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          keys.right = false;
          syncKeyTilt();
        } else if (e.code === "ArrowUp" || e.code === "KeyW") {
          keys.up = false;
          syncKeyTilt();
        } else if (e.code === "ArrowDown" || e.code === "KeyS") {
          keys.down = false;
          syncKeyTilt();
        }
      },
    });
    stage.canvas.style.cursor = "grab";

    const emitScore = (delta: number, comboChanged = false): void => {
      if ((delta !== 0 || comboChanged) && !destroyed) {
        context.emit({
          kind: "score",
          score: sim.score,
          delta,
          combo: sim.combo,
        });
      }
    };

    let lastProgressBucket = -1;
    const emitProgress = (): void => {
      if (destroyed) return;
      const totalMs = Math.max(1, Math.round(sim.durationSec * 1000));
      const elapsedMs = Math.min(totalMs, Math.round(sim.elapsedSec * 1000));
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
        const prevCombo = sim.combo;
        const res = sim.step(dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 28 : 12,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 0,
            drag: 0.93,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.boardCleared) audio.play("win");
        else if (res.starsCollected > 0) audio.play("catch");
        else if (res.bumperHits > 0 || res.collided) audio.play("tick");
        emitScore(res.scoreDelta, sim.combo !== prevCombo);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: sim.score,
            durationMs: Math.round(sim.elapsedSec * 1000),
          });
          loop.pause();
        }
      },
      render,
    });

    void spriteBank.sync({ prop: skin.propImage, bg: skin.bgImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        resetInputState();
        particles.clear();
        sim.start();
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
        resetInputState();
        sim.pause();
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        sim.resume();
        if (sim.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        resetInputState();
        particles.clear();
        sim.reset();
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveMarbleMazeSkin(next);
        void spriteBank.sync({ prop: skin.propImage, bg: skin.bgImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        win?.removeEventListener("blur", handleBlur);
        resetInputState();
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        sim.destroy();
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_MARBLE_MAZE_SKIN,
  engineParamsSchema,
  marbleMazeEngineParamsSchema,
  marbleMazeManifest,
  resolveMarbleMazeSkin,
  type MarbleMazeEngineParams,
  type MarbleMazeSkinConfig,
} from "./manifest.js";
export {
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_RIGHT,
  BOARD_TOP,
  GOAL_RADIUS,
  MARBLE_RADIUS,
  MAX_MARBLE_SPEED,
  MAX_SCORE,
  MarbleMazeSimulation,
  STAR_RADIUS,
  type MarbleMazePhase,
  type MarbleMazeStepResult,
  type MazeBumper,
  type MazeBurstPoint,
  type MazePopup,
  type MazeStar,
  type MazeWall,
} from "./simulation.js";
