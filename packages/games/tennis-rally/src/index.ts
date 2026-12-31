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
  resolveTennisRallySkin,
  tennisRallyManifest,
  type TennisRallySkinConfig,
} from "./manifest.js";
import { renderTennisRally } from "./renderer.js";
import { TennisRallySimulation } from "./simulation.js";

export const tennisRallyModule: GameModule = {
  manifest: tennisRallyManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 120 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const sim = new TennisRallySimulation(durationSec);
    let skin: TennisRallySkinConfig = resolveTennisRallySkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let leftPressed = false;
    let rightPressed = false;

    const win = context.container.ownerDocument.defaultView;

    const syncKeys = (): void => {
      const dir = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
      sim.setSteerDir(dir as -1 | 0 | 1);
    };

    const resetInputState = (): void => {
      pointerDownId = null;
      leftPressed = false;
      rightPressed = false;
      sim.setSteerDir(0);
    };

    const handleBlur = (): void => {
      if (destroyed) return;
      resetInputState();
    };
    win?.addEventListener("blur", handleBlur);

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderTennisRally(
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
      ariaLabel: tennisRallyManifest.name,
      onResize: () => {
        if (!destroyed) render();
      },
      onPointerDown: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        void audio.unlock();
        pointerDownId = e.pointerId;
        try {
          stage.canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        sim.setPlayerX(pt.x);
        if (sim.triggerSwing()) {
          audio.play("tick");
        }
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
        sim.setPlayerX(pt.x);
      },
      onPointerUp: (_pt, e) => {
        if (destroyed) return;
        if (pointerDownId !== null && e.pointerId === pointerDownId) {
          pointerDownId = null;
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
          leftPressed = true;
          syncKeys();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          void audio.unlock();
          rightPressed = true;
          syncKeys();
        } else if (e.code === "Space" || e.code === "ArrowUp") {
          e.preventDefault();
          void audio.unlock();
          if (sim.triggerSwing()) {
            audio.play("tick");
          }
        }
      },
      onKeyUp: (e) => {
        if (destroyed) return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          leftPressed = false;
          syncKeys();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          rightPressed = false;
          syncKeys();
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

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
            count: pt.major ? 24 : 10,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 0,
            drag: 0.92,
            shapes: pt.major ? ["star", "circle"] : ["circle"],
          });
        }
        if (res.aceScored || res.cornerBonus) audio.play("catch");
        else if (res.hitKind === "smash" || res.hitKind === "return") audio.play("tick");
        else if (res.missed) audio.play("lose");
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
        skin = resolveTennisRallySkin(next);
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
  DEFAULT_TENNIS_RALLY_SKIN,
  engineParamsSchema,
  resolveTennisRallySkin,
  tennisRallyEngineParamsSchema,
  tennisRallyManifest,
  type TennisRallyEngineParams,
  type TennisRallySkinConfig,
} from "./manifest.js";
export {
  BALL_RADIUS,
  BOT_HALF_W,
  BOT_Y,
  COURT_BOTTOM,
  COURT_LEFT,
  COURT_RIGHT,
  COURT_TOP,
  MAX_SCORE,
  NET_Y,
  PLAYER_HALF_W,
  PLAYER_Y,
  TennisRallySimulation,
  type TennisBurstPoint,
  type TennisCornerZone,
  type TennisHitKind,
  type TennisPopup,
  type TennisRallyPhase,
  type TennisRallyStepResult,
  type TennisTrailPoint,
} from "./simulation.js";
