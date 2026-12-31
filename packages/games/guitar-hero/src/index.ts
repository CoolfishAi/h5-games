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
  guitarHeroManifest,
  resolveGuitarHeroSkin,
  type GuitarHeroSkinConfig,
} from "./manifest.js";
import { renderGuitarHero } from "./renderer.js";
import {
  GUITAR_LANE_CENTERS,
  createGuitarHeroState,
  mapLogicalXToGuitarLane,
  startGuitarHero,
  stepGuitarHero,
  strumGuitarLane,
  type GuitarLaneIndex,
} from "./simulation.js";

const KEY_TO_LANE: Readonly<Record<string, GuitarLaneIndex>> = {
  KeyD: 0,
  Digit1: 0,
  KeyF: 1,
  Digit2: 1,
  KeyJ: 2,
  Digit3: 2,
  KeyK: 3,
  Digit4: 3,
};

export const guitarHeroModule: GameModule = {
  manifest: guitarHeroManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createGuitarHeroState(durationSec);
    let skin: GuitarHeroSkinConfig = resolveGuitarHeroSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderGuitarHero(stage.ctx, state, skin, spriteBank.get("prop"), particles);
      }
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const triggerLane = (lane: GuitarLaneIndex): void => {
      const prevCombo = state.combo;
      const res = strumGuitarLane(state, lane);
      const lx = GUITAR_LANE_CENTERS[lane];

      if (res.judge === "perfect") {
        audio.play("catch");
        particles.burst({
          x: lx,
          y: state.judgeY,
          count: 20,
          colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"],
          gravity: 160,
          drag: 0.94,
          shapes: ["star", "circle"],
        });
      } else if (res.judge === "great") {
        audio.play("tick");
        particles.burst({
          x: lx,
          y: state.judgeY,
          count: 10,
          colors: ["#FACC15", skin.accentColor],
          gravity: 180,
          drag: 0.95,
          shapes: ["circle"],
        });
      } else {
        audio.play("bomb");
      }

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
      ariaLabel: guitarHeroManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        triggerLane(mapLogicalXToGuitarLane(pt.x));
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing" || e.repeat) return;
        const lane = KEY_TO_LANE[e.code];
        if (lane !== undefined) {
          e.preventDefault();
          void audio.unlock();
          triggerLane(lane);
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
        const res = stepGuitarHero(state, dt);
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
              greatCount: state.greatCount,
              maxCombo: state.maxCombo,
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
        startGuitarHero(state);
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
        startGuitarHero(state);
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
        skin = resolveGuitarHeroSkin(next);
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
  DEFAULT_GUITAR_HERO_SKIN,
  guitarHeroEngineParamsSchema,
  engineParamsSchema,
  guitarHeroManifest,
  resolveGuitarHeroSkin,
  type GuitarHeroEngineParams,
  type GuitarHeroSkinConfig,
} from "./manifest.js";
export {
  GUITAR_GREAT_POINTS,
  GUITAR_GREAT_WINDOW,
  GUITAR_JUDGE_Y,
  GUITAR_LANE_CENTERS,
  GUITAR_LANE_KEYS,
  GUITAR_PERFECT_POINTS,
  GUITAR_PERFECT_WINDOW,
  GUITAR_STRING_NAMES,
  createGuitarHeroState,
  getGuitarComboMultiplier,
  mapLogicalXToGuitarLane,
  spawnGuitarNote,
  startGuitarHero,
  stepGuitarHero,
  strumGuitarLane,
  type GuitarHeroState,
  type GuitarJudgeKind,
  type GuitarLaneIndex,
  type GuitarNote,
  type GuitarShockwave,
  type GuitarStepResult,
  type GuitarStrikeResult,
} from "./simulation.js";
