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
  droneDeliveryManifest,
  resolveDroneDeliverySkin,
  type DroneDeliverySkinConfig,
} from "./manifest.js";
import { renderDroneDelivery } from "./renderer.js";
import { DroneDeliverySimulation } from "./simulation.js";

export const droneDeliveryModule: GameModule = {
  manifest: droneDeliveryManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 120 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const sim = new DroneDeliverySimulation(durationSec);
    let skin: DroneDeliverySkinConfig = resolveDroneDeliverySkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let leftPressed = false;
    let rightPressed = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderDroneDelivery(
          stage.ctx,
          sim,
          skin,
          spriteBank.get("drone"),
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

    const syncKeySteer = (): void => {
      const dir = (rightPressed ? 1 : 0) - (leftPressed ? 1 : 0);
      sim.setSteerDir(dir as -1 | 0 | 1);
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: droneDeliveryManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        void audio.unlock();
        sim.setTargetX(pt.x);
        if (sim.dropParcel()) {
          audio.play("tick");
        }
        render();
      },
      onPointerMove: (pt) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        sim.setTargetX(pt.x);
      },
      onKeyDown: (e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          void audio.unlock();
          leftPressed = true;
          syncKeySteer();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          void audio.unlock();
          rightPressed = true;
          syncKeySteer();
        } else if (
          e.code === "Space" ||
          e.code === "ArrowDown" ||
          e.code === "KeyS" ||
          e.code === "Enter"
        ) {
          e.preventDefault();
          void audio.unlock();
          if (sim.dropParcel()) {
            audio.play("tick");
          }
        }
      },
      onKeyUp: (e) => {
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          leftPressed = false;
          syncKeySteer();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          rightPressed = false;
          syncKeySteer();
        }
      },
    });
    stage.canvas.style.cursor = "ew-resize";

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
            count: pt.major ? 22 : 12,
            colors: [pt.color, skin.themePrimary, "#FFFFFF"],
            gravity: 200,
            drag: 0.94,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.deliveries > 0) audio.play("catch");
        else if (res.missedDeliveries > 0) audio.play("lose");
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

    void spriteBank.sync({ drone: skin.droneImage, bg: skin.bgImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        leftPressed = false;
        rightPressed = false;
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
        leftPressed = false;
        rightPressed = false;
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
        leftPressed = false;
        rightPressed = false;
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
        skin = resolveDroneDeliverySkin(next);
        void spriteBank.sync({ drone: skin.droneImage, bg: skin.bgImage });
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
  DEFAULT_DRONE_DELIVERY_SKIN,
  droneDeliveryEngineParamsSchema,
  droneDeliveryManifest,
  engineParamsSchema,
  resolveDroneDeliverySkin,
  type DroneDeliveryEngineParams,
  type DroneDeliverySkinConfig,
} from "./manifest.js";
export {
  DRONE_MAX_X,
  DRONE_MIN_X,
  DRONE_Y,
  DROP_COOLDOWN_SEC,
  DroneDeliverySimulation,
  LANDING_Y,
  MAX_ACTIVE_PARCELS,
  MAX_SCORE,
  PARCEL_GRAVITY,
  PARCEL_INITIAL_VY,
  type DeliveryBurstPoint,
  type DeliveryLandingKind,
  type DeliveryParcel,
  type DeliveryPopup,
  type DronePhase,
  type DroneStepResult,
  type RooftopBeacon,
} from "./simulation.js";
