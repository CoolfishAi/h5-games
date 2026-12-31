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
  resolveTrampolineFlipSkin,
  trampolineFlipManifest,
  type TrampolineFlipSkinConfig,
} from "./manifest.js";
import { renderTrampolineFlip } from "./renderer.js";
import { TrampolineFlipSimulation } from "./simulation.js";

export const trampolineFlipModule: GameModule = {
  manifest: trampolineFlipManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 130 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const sim = new TrampolineFlipSimulation(durationSec);
    let skin: TrampolineFlipSkinConfig = resolveTrampolineFlipSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let spaceHeld = false;
    let leftHeld = false;
    let rightHeld = false;

    const win = context.container.ownerDocument.defaultView;

    const syncControls = (): void => {
      sim.setHoldingSpin(pointerDownId !== null || spaceHeld);
      const dir = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
      sim.setSteerDir(dir as -1 | 0 | 1);
    };

    const resetInputState = (): void => {
      pointerDownId = null;
      spaceHeld = false;
      leftHeld = false;
      rightHeld = false;
      sim.setHoldingSpin(false);
      sim.setSteerDir(0);
      sim.setPointerTargetX(null);
    };

    const handleBlur = (): void => {
      if (destroyed) return;
      resetInputState();
    };
    win?.addEventListener("blur", handleBlur);

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderTrampolineFlip(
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
      ariaLabel: trampolineFlipManifest.name,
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
        sim.setPointerTargetX(pt.x);
        syncControls();
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId === null || e.pointerId !== pointerDownId) return;
        sim.setPointerTargetX(pt.x);
      },
      onPointerUp: (_pt, e) => {
        if (destroyed) return;
        if (pointerDownId !== null && e.pointerId === pointerDownId) {
          pointerDownId = null;
          sim.setPointerTargetX(null);
          syncControls();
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
        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
          e.preventDefault();
          void audio.unlock();
          spaceHeld = true;
          syncControls();
        } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          leftHeld = true;
          syncControls();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          rightHeld = true;
          syncControls();
        }
      },
      onKeyUp: (e) => {
        if (destroyed) return;
        if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
          spaceHeld = false;
          syncControls();
        } else if (e.code === "ArrowLeft" || e.code === "KeyA") {
          leftHeld = false;
          syncControls();
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          rightHeld = false;
          syncControls();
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
            gravity: 160,
            drag: 0.94,
            shapes: pt.major ? ["star", "circle"] : ["circle"],
          });
        }
        if (res.landing === "perfect" || res.starsCollected > 0) audio.play("catch");
        else if (res.landing === "wipeout") audio.play("lose");
        else if (res.flipMilestone > 0 || res.landing === "safe") audio.play("tick");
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
        skin = resolveTrampolineFlipSkin(next);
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
  DEFAULT_TRAMPOLINE_FLIP_SKIN,
  engineParamsSchema,
  resolveTrampolineFlipSkin,
  trampolineFlipEngineParamsSchema,
  trampolineFlipManifest,
  type TrampolineFlipEngineParams,
  type TrampolineFlipSkinConfig,
} from "./manifest.js";
export {
  ACROBAT_RADIUS,
  BASE_BOUNCE_SPEED,
  GRAVITY_PX_S2,
  MAX_BOUNCE_SPEED,
  MAX_SCORE,
  SPIN_RATE_RAD_S,
  SWEET_ZONE_HALF_W,
  TRAMPOLINE_CENTER_X,
  TRAMPOLINE_HALF_W,
  TRAMPOLINE_Y,
  TrampolineFlipSimulation,
  normalizeAngleRad,
  type FlipBurstPoint,
  type FlipPopup,
  type LandingOutcome,
  type SkyStarRing,
  type TrampolineFlipPhase,
  type TrampolineFlipStepResult,
} from "./simulation.js";
