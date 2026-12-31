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
  dominoChainManifest,
  resolveDominoChainSkin,
  type DominoChainSkinConfig,
} from "./manifest.js";
import { renderDominoChain } from "./renderer.js";
import { DominoChainSimulation } from "./simulation.js";

export const dominoChainModule: GameModule = {
  manifest: dominoChainManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 35;
    const sim = new DominoChainSimulation(durationSec);
    let skin: DominoChainSkinConfig = resolveDominoChainSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;
    let downPt = { x: 0, y: 0 };

    const win = context.container.ownerDocument.defaultView;

    const resetDragState = (): void => {
      pointerDownId = null;
      sim.cancelAim();
    };

    const handleBlur = (): void => {
      if (destroyed) return;
      resetDragState();
    };
    win?.addEventListener("blur", handleBlur);

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderDominoChain(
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
      ariaLabel: dominoChainManifest.name,
      onResize: () => {
        if (!destroyed) render();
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
        if (dragDist < 20) {
          sim.cancelAim();
          if (sim.autoStrike()) {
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
        if (destroyed) return;
        if (pointerDownId === null || e.pointerId === pointerDownId) {
          resetDragState();
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || sim.phase !== "playing") return;
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          void audio.unlock();
          if (sim.autoStrike()) {
            audio.play("tick");
          }
        }
      },
    });
    stage.canvas.style.cursor = "crosshair";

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
            count: pt.major ? 26 : 10,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 240,
            drag: 0.94,
            shapes: pt.major ? ["star", "circle"] : ["rect", "circle"],
          });
        }
        if (res.prizesKnocked > 0 || res.waveCleared) audio.play("catch");
        else if (res.tilesToppled > 0) audio.play("tick");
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
        resetDragState();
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
        resetDragState();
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
        resetDragState();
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
        skin = resolveDominoChainSkin(next);
        void spriteBank.sync({ prop: skin.propImage, bg: skin.bgImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        win?.removeEventListener("blur", handleBlur);
        resetDragState();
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
  DEFAULT_DOMINO_CHAIN_SKIN,
  dominoChainEngineParamsSchema,
  dominoChainManifest,
  engineParamsSchema,
  resolveDominoChainSkin,
  type DominoChainEngineParams,
  type DominoChainSkinConfig,
} from "./manifest.js";
export {
  DominoChainSimulation,
  LAUNCHER_X,
  MAX_ACTIVE_STRIKERS,
  MAX_PULL_RADIUS,
  MAX_SCORE,
  MAX_TOTAL_BODIES,
  STRIKE_COOLDOWN_SEC,
  type DominoBurstPoint,
  type DominoChainPhase,
  type DominoChainStepResult,
  type DominoPiece,
  type DominoPieceKind,
  type DominoPlatform,
  type DominoPopup,
  type StrikerBall,
} from "./simulation.js";
