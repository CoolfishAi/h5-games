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
  boxingPunchManifest,
  resolveBoxingPunchSkin,
  type BoxingPunchSkinConfig,
} from "./manifest.js";
import { renderBoxingPunch } from "./renderer.js";
import { BoxingPunchSimulation, type PunchSide } from "./simulation.js";

export const boxingPunchModule: GameModule = {
  manifest: boxingPunchManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 130 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const sim = new BoxingPunchSimulation(durationSec);
    let skin: BoxingPunchSkinConfig = resolveBoxingPunchSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderBoxingPunch(
          stage.ctx,
          sim,
          skin,
          spriteBank.get("glove"),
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

    const emitScore = (delta: number): void => {
      if (delta !== 0 && !destroyed) {
        context.emit({
          kind: "score",
          score: sim.score,
          delta,
          combo: sim.combo,
        });
      }
    };

    const triggerPunch = (side: PunchSide): void => {
      if (destroyed || paused || sim.phase !== "playing") return;
      void audio.unlock();
      const res = sim.punch(side);
      if (res.grade === "perfect") {
        audio.play("catch");
        particles.burst({
          x: res.hitX,
          y: res.hitY,
          count: 22,
          colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"],
          gravity: 220,
          drag: 0.94,
          shapes: ["star", "rect"],
        });
      } else if (res.grade === "good") {
        audio.play("tick");
        particles.burst({
          x: res.hitX,
          y: res.hitY,
          count: 10,
          colors: ["#38BDF8", "#FFFFFF", skin.accentColor],
          gravity: 200,
          drag: 0.94,
          shapes: ["circle", "rect"],
        });
      } else {
        audio.play("bomb");
      }
      emitScore(res.scoreDelta);
      render();
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: boxingPunchManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        const side: PunchSide =
          pt.x < 280 ? "left" : pt.x > 470 ? "right" : "center";
        triggerPunch(side);
      },
      onKeyDown: (e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          triggerPunch("left");
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          triggerPunch("right");
        } else if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          triggerPunch("center");
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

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
        const res = sim.step(dt);
        if (res.missedCues > 0) audio.play("lose");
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

    void spriteBank.sync({ glove: skin.gloveImage, bg: skin.bgImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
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
        skin = resolveBoxingPunchSkin(next);
        void spriteBank.sync({ glove: skin.gloveImage, bg: skin.bgImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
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
  DEFAULT_BOXING_PUNCH_SKIN,
  boxingPunchEngineParamsSchema,
  boxingPunchManifest,
  engineParamsSchema,
  resolveBoxingPunchSkin,
  type BoxingPunchEngineParams,
  type BoxingPunchSkinConfig,
} from "./manifest.js";
export {
  BAG_CENTER_OFFSET_Y,
  BAG_PIVOT_X,
  BAG_PIVOT_Y,
  BoxingPunchSimulation,
  GOOD_WINDOW,
  MAX_ACTIVE_CUES,
  MAX_SCORE,
  PERFECT_WINDOW,
  SWEET_SPOT_PROGRESS,
  type BoxingBurstPoint,
  type BoxingPhase,
  type BoxingPopup,
  type BoxingRingWave,
  type BoxingStepResult,
  type GloveStrikeAnim,
  type PunchActionResult,
  type PunchGrade,
  type PunchSide,
  type PunchTargetCue,
} from "./simulation.js";
