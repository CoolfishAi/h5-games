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
  kayakRapidsManifest,
  resolveKayakRapidsSkin,
  type KayakRapidsSkinConfig,
} from "./manifest.js";
import { renderKayakRapids } from "./renderer.js";
import { KayakRapidsSimulation } from "./simulation.js";

export const kayakRapidsModule: GameModule = {
  manifest: kayakRapidsManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 130 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const sim = new KayakRapidsSimulation(durationSec);
    let skin: KayakRapidsSkinConfig = resolveKayakRapidsSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let swipeStartX = 0;
    let swiped = false;

    const win = context.container.ownerDocument.defaultView;

    const resetSwipe = (): void => {
      pointerDownId = null;
      swiped = false;
    };

    const handleBlur = (): void => {
      if (destroyed) return;
      resetSwipe();
    };
    win?.addEventListener("blur", handleBlur);

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderKayakRapids(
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
      ariaLabel: kayakRapidsManifest.name,
      onResize: () => {
        if (!destroyed) render();
      },
      onPointerDown: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        void audio.unlock();
        pointerDownId = e.pointerId;
        swipeStartX = pt.x;
        swiped = false;
        try {
          stage.canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        sim.steerByLogicalX(pt.x);
        audio.play("tick");
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (pointerDownId === null || e.pointerId !== pointerDownId) return;
        const dx = pt.x - swipeStartX;
        if (!swiped && Math.abs(dx) >= 34) {
          swiped = true;
          sim.shiftLane(dx > 0 ? 1 : -1);
          swipeStartX = pt.x;
          audio.play("tick");
        }
      },
      onPointerUp: (_pt, e) => {
        if (destroyed) return;
        if (pointerDownId !== null && e.pointerId === pointerDownId) {
          resetSwipe();
        }
      },
      onPointerCancel: (_pt, e) => {
        if (destroyed) return;
        if (pointerDownId === null || e.pointerId === pointerDownId) {
          resetSwipe();
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          void audio.unlock();
          sim.shiftLane(-1);
          audio.play("tick");
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          void audio.unlock();
          sim.shiftLane(1);
          audio.play("tick");
        } else if (e.code === "Digit1") {
          sim.setLane(0);
        } else if (e.code === "Digit2") {
          sim.setLane(1);
        } else if (e.code === "Digit3") {
          sim.setLane(2);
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
            count: pt.major ? 22 : 12,
            colors: [pt.color, "#E0F2FE", "#FFFFFF"],
            gravity: 120,
            drag: 0.93,
            shapes: pt.major ? ["star", "circle"] : ["circle"],
          });
        }
        if (res.gatesPassed > 0 || res.buoysCollected > 0) audio.play("catch");
        else if (res.hazardHit) audio.play("lose");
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
        resetSwipe();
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
        resetSwipe();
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
        resetSwipe();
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
        skin = resolveKayakRapidsSkin(next);
        void spriteBank.sync({ prop: skin.propImage, bg: skin.bgImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        win?.removeEventListener("blur", handleBlur);
        resetSwipe();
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
  DEFAULT_KAYAK_RAPIDS_SKIN,
  engineParamsSchema,
  kayakRapidsEngineParamsSchema,
  kayakRapidsManifest,
  resolveKayakRapidsSkin,
  type KayakRapidsEngineParams,
  type KayakRapidsSkinConfig,
} from "./manifest.js";
export {
  KAYAK_RADIUS,
  KAYAK_Y,
  KayakRapidsSimulation,
  LANE_XS,
  MAX_SCORE,
  RIVER_LEFT,
  RIVER_RIGHT,
  type KayakRapidsPhase,
  type KayakRapidsStepResult,
  type RiverBurstPoint,
  type RiverItem,
  type RiverItemKind,
  type RiverPopup,
} from "./simulation.js";
