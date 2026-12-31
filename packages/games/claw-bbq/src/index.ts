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
  clawBbqManifest,
  resolveClawBbqSkin,
  type ClawBbqSkinConfig,
} from "./manifest.js";
import { renderClawBbq } from "./renderer.js";
import {
  createClawBbqState,
  hitTestBbqSlot,
  startClawBbq,
  stepClawBbq,
  tapBbqSlot,
  type BbqSlotIndex,
} from "./simulation.js";

const KEY_TO_SLOT: Readonly<Record<string, BbqSlotIndex>> = {
  Digit1: 0,
  KeyA: 0,
  Digit2: 1,
  KeyS: 1,
  Digit3: 2,
  KeyD: 2,
  Digit4: 3,
  KeyF: 3,
};

export const clawBbqModule: GameModule = {
  manifest: clawBbqManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createClawBbqState(durationSec);
    let skin: ClawBbqSkinConfig = resolveClawBbqSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderClawBbq(stage.ctx, state, skin, spriteBank.get("prop"), particles);
      }
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const triggerSlot = (slotIdx: BbqSlotIndex): void => {
      const prevCombo = state.combo;
      const res = tapBbqSlot(state, slotIdx);
      if (res.burst) {
        particles.burst({
          x: res.burst.x,
          y: res.burst.y,
          count: res.burst.major ? 22 : 12,
          colors: [res.burst.color, skin.themePrimary, skin.accentColor],
          gravity: -120,
          drag: 0.94,
          shapes: res.burst.major ? ["star", "circle"] : ["circle"],
        });
      }
      if (res.judge === "perfect") audio.play("catch");
      else if (res.judge === "good") audio.play("tick");
      else if (res.judge === "burnt") audio.play("bomb");

      if ((res.scoreDelta !== 0 || state.combo !== prevCombo) && !destroyed) {
        context.emit({
          kind: "score",
          score: state.score,
          delta: res.scoreDelta,
          combo: state.combo,
        });
      }
      render();
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: clawBbqManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        const slotIdx = hitTestBbqSlot(pt.x, pt.y);
        if (slotIdx !== null) {
          triggerSlot(slotIdx);
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing" || e.repeat) return;
        const slotIdx = KEY_TO_SLOT[e.code];
        if (slotIdx !== undefined) {
          e.preventDefault();
          void audio.unlock();
          triggerSlot(slotIdx);
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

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
        const prevCombo = state.combo;
        const res = stepClawBbq(state, dt);
        for (const pt of res.bursts) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: 14,
            colors: [pt.color, "#94A3B8", skin.themePrimary],
            gravity: -90,
            drag: 0.94,
          });
        }
        if (res.burntSlots.length > 0) {
          audio.play("bomb");
        }
        if (state.combo !== prevCombo && !destroyed) {
          context.emit({
            kind: "score",
            score: state.score,
            delta: 0,
            combo: state.combo,
          });
        }
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
            metrics: {
              perfectCount: state.perfectCount,
              goodCount: state.goodCount,
              burntCount: state.burntCount,
            },
          });
          loop.pause();
        }
      },
      render,
    });

    void spriteBank.sync({ prop: skin.propImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        particles.clear();
        startClawBbq(state);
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
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        particles.clear();
        startClawBbq(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveClawBbqSkin(next);
        void spriteBank.sync({ prop: skin.propImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_CLAW_BBQ_SKIN,
  clawBbqEngineParamsSchema,
  engineParamsSchema,
  clawBbqManifest,
  resolveClawBbqSkin,
  type ClawBbqEngineParams,
  type ClawBbqSkinConfig,
} from "./manifest.js";
export {
  BBQ_BURNT_THRESHOLD,
  BBQ_GOOD_LOW,
  BBQ_GOOD_POINTS,
  BBQ_PERFECT_BASE,
  BBQ_PERFECT_HIGH,
  BBQ_PERFECT_LOW,
  BBQ_SLOT_RECTS,
  createClawBbqState,
  hitTestBbqSlot,
  startClawBbq,
  stepClawBbq,
  tapBbqSlot,
  type BbqBurstPoint,
  type BbqJudgeKind,
  type BbqSkewerSlot,
  type BbqSlotIndex,
  type BbqSlotRect,
  type BbqStepResult,
  type BbqTapResult,
  type ClawBbqState,
} from "./simulation.js";
