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
  melonMergeManifest,
  resolveMelonMergeSkin,
  type MelonMergeSkinConfig,
} from "./manifest.js";
import { renderMelonMerge } from "./renderer.js";
import {
  createMelonMergeState,
  destroyMelonMerge,
  dropMelonFruit,
  setMelonDropperX,
  startMelonMerge,
  stepMelonMerge,
} from "./simulation.js";

export const melonMergeModule: GameModule = {
  manifest: melonMergeManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 45;
    const state = createMelonMergeState(durationSec);
    let skin: MelonMergeSkinConfig = resolveMelonMergeSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let pointerActiveId: number | null = null;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderMelonMerge(
          stage.ctx,
          state,
          skin,
          spriteBank.get("melon"),
          particles,
        );
      }
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) {
          render();
        }
      },
    });

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: melonMergeManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (point, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        pointerActiveId = e.pointerId;
        setMelonDropperX(state, point.x);
        render();
      },
      onPointerMove: (point, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerActiveId !== null && e.pointerId !== pointerActiveId) return;
        setMelonDropperX(state, point.x);
      },
      onPointerUp: (point, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerActiveId === null || e.pointerId !== pointerActiveId) return;
        pointerActiveId = null;
        if (dropMelonFruit(state, point.x)) {
          audio.play("tick");
        }
      },
      onPointerCancel: (_point, e) => {
        if (pointerActiveId !== null && e.pointerId === pointerActiveId) {
          pointerActiveId = null;
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (e.code === "ArrowLeft" || e.code === "KeyA") {
          e.preventDefault();
          setMelonDropperX(state, state.dropperX - 36);
        } else if (e.code === "ArrowRight" || e.code === "KeyD") {
          e.preventDefault();
          setMelonDropperX(state, state.dropperX + 36);
        } else if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          void audio.unlock();
          if (dropMelonFruit(state)) {
            audio.play("tick");
          }
        }
      },
    });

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
        particles.update(dt);
        const res = stepMelonMerge(state, dt);
        for (const pt of res.mergePoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 28 : 14,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.melonSynthesized || res.mergeCount > 0) audio.play("catch");
        else if (res.overflowCleared) audio.play("bomb");
        emitScore(res.scoreDelta);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
          });
          loop.pause();
        }
      },
      render,
    });

    void spriteBank.sync({ melon: skin.melonImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerActiveId = null;
        particles.clear();
        startMelonMerge(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        paused = true;
        pointerActiveId = null;
        loop.pause();
      },
      resume(): void {
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        pointerActiveId = null;
        particles.clear();
        startMelonMerge(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveMelonMergeSkin(next);
        void spriteBank.sync({ melon: skin.melonImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyMelonMerge(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_MELON_MERGE_SKIN,
  melonMergeEngineParamsSchema,
  engineParamsSchema,
  melonMergeManifest,
  resolveMelonMergeSkin,
  type MelonMergeEngineParams,
  type MelonMergeSkinConfig,
} from "./manifest.js";
export {
  DROP_COOLDOWN_SEC,
  FRUIT_TIERS,
  JAR_BOTTOM,
  JAR_LEFT,
  JAR_RIGHT,
  JAR_TOP,
  createMelonMergeState,
  destroyMelonMerge,
  dropMelonFruit,
  getFruitTierSpec,
  setMelonDropperX,
  startMelonMerge,
  stepMelonMerge,
  type FruitTierSpec,
  type MelonFruit,
  type MelonMergeState,
  type MelonStepResult,
} from "./simulation.js";
