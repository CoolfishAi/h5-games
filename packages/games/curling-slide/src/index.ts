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
  curlingSlideManifest,
  resolveCurlingSlideSkin,
  type CurlingSlideSkinConfig,
} from "./manifest.js";
import { renderCurlingSlide } from "./renderer.js";
import { CurlingSlideSimulation } from "./simulation.js";

export const curlingSlideModule: GameModule = {
  manifest: curlingSlideManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 110 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 35;
    const sim = new CurlingSlideSimulation(durationSec);
    let skin: CurlingSlideSkinConfig = resolveCurlingSlideSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let spaceCharging = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderCurlingSlide(
          stage.ctx,
          sim,
          skin,
          spriteBank.get("stone"),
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
      ariaLabel: curlingSlideManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        void audio.unlock();
        if (sim.turnState === "sliding") {
          if (sim.sweepIce()) {
            audio.play("tick");
          }
          render();
          return;
        }
        pointerDownId = e.pointerId;
        try {
          stage.canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        sim.beginCharge(pt.x);
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
        if (sim.turnState === "charging" || sim.turnState === "ready") {
          sim.setAimTargetX(pt.x);
        }
      },
      onPointerUp: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
        pointerDownId = null;
        if (sim.turnState === "charging") {
          sim.setAimTargetX(pt.x);
          if (sim.releaseLaunch()) {
            audio.play("tick");
          }
          render();
        }
      },
      onPointerCancel: (_pt, e) => {
        if (pointerDownId === null || e.pointerId !== pointerDownId) return;
        pointerDownId = null;
        if (sim.turnState === "charging" && !spaceCharging) {
          sim.turnState = "ready";
          sim.chargePower = 0.54;
          sim.chargeDir = 1;
          render();
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          sim.setAimTargetX(375 + sim.aimOffsetX - 24);
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          sim.setAimTargetX(375 + sim.aimOffsetX + 24);
        } else if (e.code === "Space" || e.code === "ArrowUp") {
          e.preventDefault();
          void audio.unlock();
          if (sim.turnState === "sliding") {
            if (sim.sweepIce()) audio.play("tick");
          } else if (sim.turnState === "ready" && !spaceCharging) {
            spaceCharging = true;
            sim.beginCharge();
          }
        }
      },
      onKeyUp: (e) => {
        if (e.code === "Space" || e.code === "ArrowUp") {
          if (spaceCharging && sim.turnState === "charging") {
            spaceCharging = false;
            if (sim.releaseLaunch()) audio.play("tick");
          }
          spaceCharging = false;
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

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
            count: pt.major ? 22 : 6,
            colors: [pt.color, "#FFFFFF", skin.themePrimary],
            gravity: 0,
            drag: 0.92,
            speedMin: 40,
            speedMax: pt.major ? 260 : 120,
            shapes: pt.major ? ["star", "circle"] : ["circle"],
          });
        }
        if (res.ringResult && res.ringResult !== "miss") audio.play("catch");
        else if (res.ringResult === "miss") audio.play("lose");
        else if (res.stoneCollided) audio.play("tick");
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

    void spriteBank.sync({ stone: skin.stoneImage, bg: skin.bgImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        spaceCharging = false;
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
        spaceCharging = false;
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
        spaceCharging = false;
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
        skin = resolveCurlingSlideSkin(next);
        void spriteBank.sync({ stone: skin.stoneImage, bg: skin.bgImage });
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
  DEFAULT_CURLING_SLIDE_SKIN,
  curlingSlideEngineParamsSchema,
  curlingSlideManifest,
  engineParamsSchema,
  resolveCurlingSlideSkin,
  type CurlingSlideEngineParams,
  type CurlingSlideSkinConfig,
} from "./manifest.js";
export {
  BASE_DECEL,
  BULLSEYE_RADIUS,
  CurlingSlideSimulation,
  HOUSE_X,
  HOUSE_Y,
  INNER_RING_RADIUS,
  LAUNCH_X,
  LAUNCH_Y,
  MAX_RESTING_STONES,
  MAX_SCORE,
  OUTER_RING_RADIUS,
  RINK_BOTTOM,
  RINK_LEFT,
  RINK_RIGHT,
  RINK_TOP,
  STONE_RADIUS,
  SWEEP_DECEL,
  type CurlingBurstPoint,
  type CurlingPhase,
  type CurlingPopup,
  type CurlingStepResult,
  type CurlingStone,
  type HouseRingResult,
  type StoneTurnState,
} from "./simulation.js";
