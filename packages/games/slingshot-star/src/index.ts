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
  resolveSlingshotStarSkin,
  slingshotStarManifest,
  type SlingshotStarSkinConfig,
} from "./manifest.js";
import { renderSlingshotStar } from "./renderer.js";
import { SlingshotStarSimulation } from "./simulation.js";

export const slingshotStarModule: GameModule = {
  manifest: slingshotStarManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 35;
    const sim = new SlingshotStarSimulation(durationSec);
    let skin: SlingshotStarSkinConfig = resolveSlingshotStarSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let downPt = { x: 0, y: 0 };

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderSlingshotStar(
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
      ariaLabel: slingshotStarManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        void audio.unlock();
        pointerDownId = e.pointerId;
        downPt = { x: pt.x, y: pt.y };
        try {
          stage.canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        sim.beginAim(pt.x, pt.y);
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
        if (!sim.aiming) return;
        sim.updateAim(pt.x, pt.y);
      },
      onPointerUp: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId === null || e.pointerId !== pointerDownId) return;
        pointerDownId = null;
        const dragDist = Math.hypot(pt.x - downPt.x, pt.y - downPt.y);
        if (dragDist < 18) {
          sim.aiming = false;
          if (sim.autoAimFire()) {
            audio.play("tick");
          }
          render();
          return;
        }
        if (sim.aiming) {
          sim.updateAim(pt.x, pt.y);
          if (sim.releaseLaunch()) {
            audio.play("tick");
          }
          render();
        }
      },
      onPointerCancel: (_pt, e) => {
        if (pointerDownId === null || e.pointerId === pointerDownId) {
          pointerDownId = null;
          sim.aiming = false;
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          void audio.unlock();
          if (sim.autoAimFire()) {
            audio.play("tick");
          }
        }
      },
    });
    stage.canvas.style.cursor = "crosshair";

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
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 26 : 14,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 240,
            drag: 0.95,
            shapes: pt.major ? ["star", "circle"] : ["rect", "circle"],
          });
        }
        if (res.coresCollected > 0 || res.waveCleared) audio.play("catch");
        else if (res.blocksBroken > 0 || res.collided) audio.play("tick");
        emitScore(res.scoreDelta);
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
        pointerDownId = null;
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
        pointerDownId = null;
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
        pointerDownId = null;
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
        skin = resolveSlingshotStarSkin(next);
        void spriteBank.sync({ prop: skin.propImage, bg: skin.bgImage });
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
  DEFAULT_SLINGSHOT_STAR_SKIN,
  engineParamsSchema,
  resolveSlingshotStarSkin,
  slingshotStarEngineParamsSchema,
  slingshotStarManifest,
  type SlingshotStarEngineParams,
  type SlingshotStarSkinConfig,
} from "./manifest.js";
export {
  GRAVITY_PX_S2,
  GROUND_Y,
  LAUNCH_SPEED_SCALE,
  MAX_ACTIVE_ORBS,
  MAX_PULL_RADIUS,
  MAX_SCORE,
  RELOAD_COOLDOWN_SEC,
  SLING_ANCHOR_X,
  SLING_ANCHOR_Y,
  SlingshotStarSimulation,
  TOWER_PLATFORM_LEFT,
  TOWER_PLATFORM_RIGHT,
  type CrystalBlock,
  type PlasmaOrb,
  type SlingshotBurstPoint,
  type SlingshotPhase,
  type SlingshotPopup,
  type SlingshotStepResult,
  type StarCore,
} from "./simulation.js";
