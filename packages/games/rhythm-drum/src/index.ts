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
  rhythmDrumEngineParamsSchema,
  rhythmDrumManifest,
  resolveRhythmDrumSkin,
  type RhythmDrumSkinConfig,
} from "./manifest.js";
import {
  renderRhythmDrum,
  resolveRhythmDrumBackdropMode,
} from "./renderer.js";
import {
  createRhythmDrumState,
  startRhythmDrum,
  stepRhythmDrum,
  strikeDrum,
  type DrumNoteKind,
  type RhythmDrumState,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignRhythmDrumRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptRhythmDrumInput(
  phase: RhythmDrumState["phase"],
  paused: boolean,
  target?: unknown,
): boolean {
  if (phase !== "playing" || paused) return false;
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) return false;
    const rawTag = Reflect.get(target, "tagName");
    if (
      typeof rawTag === "string" &&
      IGNORED_INPUT_TAGS.has(rawTag.toUpperCase())
    ) {
      return false;
    }
    const getAttr = Reflect.get(target, "getAttribute");
    if (
      typeof getAttr === "function" &&
      String(getAttr.call(target, "role") ?? "").toLowerCase() === "button"
    ) {
      return false;
    }
    const closest = Reflect.get(target, "closest");
    if (
      typeof closest === "function" &&
      closest.call(
        target,
        "button,a,[role='button'],input,textarea,select,[contenteditable]",
      )
    ) {
      return false;
    }
  }
  return true;
}

export const rhythmDrumModule: GameModule = {
  manifest: rhythmDrumManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignRhythmDrumRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createRhythmDrumState(durationSec);
    let skin: RhythmDrumSkinConfig = resolveRhythmDrumSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;

    const render = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderRhythmDrum(
        stage.ctx,
        state,
        skin,
        spriteBank.get("drumImage"),
        particles,
      );
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const syncSkinSprites = (next: RhythmDrumSkinConfig): void => {
      void spriteBank.sync({ drumImage: next.drumImage });
    };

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

    const triggerStrike = (kind: DrumNoteKind): void => {
      const res = strikeDrum(state, kind);
      const padX = kind === "don" ? 245 : 505;
      const padY = 650;
      const padColors: readonly [string, ...string[]] =
        kind === "don"
          ? [skin.themePrimary, skin.accentColor, "#FFFFFF"]
          : ["#38BDF8", skin.accentColor, "#FFFFFF"];

      if (res.judge === "perfect") {
        audio.play("catch");
        particles.burst({
          x: state.hitX,
          y: state.laneY,
          count: 20,
          colors: [skin.accentColor, skin.themePrimary, "#FEF08A", "#FFFFFF"],
          speedMin: 120,
          speedMax: 340,
          sizeMin: 5,
          sizeMax: 12,
          lifeMin: 0.28,
          lifeMax: 0.65,
          gravity: 160,
          drag: 0.94,
          shapes: ["star", "circle"],
        });
        particles.burst({
          x: padX,
          y: padY,
          count: 10,
          colors: padColors,
          speedMin: 90,
          speedMax: 240,
          sizeMin: 4,
          sizeMax: 9,
          lifeMin: 0.2,
          lifeMax: 0.45,
          gravity: 120,
          drag: 0.94,
          shapes: ["star", "circle"],
        });
      } else if (res.judge === "good") {
        audio.play("tick");
        particles.burst({
          x: state.hitX,
          y: state.laneY,
          count: 12,
          colors: ["#38BDF8", skin.accentColor, "#FFFFFF"],
          speedMin: 90,
          speedMax: 250,
          sizeMin: 4,
          sizeMax: 9,
          lifeMin: 0.22,
          lifeMax: 0.48,
          gravity: 150,
          drag: 0.94,
          shapes: ["circle", "rect"],
        });
      } else if (res.judge === "wrong") {
        audio.play("bomb");
        particles.burst({
          x: state.hitX,
          y: state.laneY,
          count: 10,
          colors: ["#FB7185", "#EF4444", "#FECDD3"],
          speedMin: 80,
          speedMax: 220,
          sizeMin: 4,
          sizeMax: 8,
          lifeMin: 0.2,
          lifeMax: 0.42,
          gravity: 300,
          drag: 0.92,
          shapes: ["rect"],
        });
      } else {
        audio.play("tick");
        particles.burst({
          x: padX,
          y: padY,
          count: 5,
          colors: padColors,
          speedMin: 60,
          speedMax: 160,
          sizeMin: 3,
          sizeMax: 7,
          lifeMin: 0.16,
          lifeMax: 0.28,
          gravity: 100,
          drag: 0.92,
          shapes: ["circle"],
        });
      }
      emitScore(res.scoreDelta);
      render();
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: rhythmDrumManifest.logicalWidth,
      logicalHeight: rhythmDrumManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: rhythmDrumManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, event) => {
        if (
          destroyed ||
          !shouldAcceptRhythmDrumInput(state.phase, paused, event.target)
        ) {
          return;
        }
        void audio.unlock();
        triggerStrike(pt.x < rhythmDrumManifest.logicalWidth / 2 ? "don" : "ka");
      },
      onKeyDown: (event) => {
        if (
          destroyed ||
          event.repeat ||
          !shouldAcceptRhythmDrumInput(state.phase, paused, event.target)
        ) {
          return;
        }
        if (
          event.code === "KeyF" ||
          event.code === "ArrowLeft" ||
          event.code === "KeyD"
        ) {
          event.preventDefault();
          void audio.unlock();
          triggerStrike("don");
        } else if (
          event.code === "KeyJ" ||
          event.code === "ArrowRight" ||
          event.code === "KeyK"
        ) {
          event.preventDefault();
          void audio.unlock();
          triggerStrike("ka");
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const res = stepRhythmDrum(state, dt);
        emitScore(res.scoreDelta);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
          });
        }
      },
      render: () => {
        render();
        if (state.phase !== "playing" && particles.getActiveCount() === 0) {
          loop.pause();
        }
      },
    });

    syncSkinSprites(skin);
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        particles.clear();
        startRhythmDrum(state);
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
        lastProgressBucket = -1;
        particles.clear();
        startRhythmDrum(state);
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
        skin = resolveRhythmDrumSkin(next);
        syncSkinSprites(skin);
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
  DEFAULT_RHYTHM_DRUM_SKIN,
  rhythmDrumEngineParamsSchema,
  engineParamsSchema,
  rhythmDrumManifest,
  resolveRhythmDrumSkin,
  type RhythmDrumEngineParams,
  type RhythmDrumSkinConfig,
} from "./manifest.js";
export {
  resolveRhythmDrumBackdropMode,
  type RhythmDrumBackdropMode,
} from "./renderer.js";
export {
  DRUM_HIT_X,
  DRUM_LANE_Y,
  GOOD_WINDOW,
  PERFECT_WINDOW,
  createRhythmDrumState,
  spawnDrumNote,
  startRhythmDrum,
  stepRhythmDrum,
  strikeDrum,
  type DrumJudgeKind,
  type DrumNote,
  type DrumNoteKind,
  type DrumStepResult,
  type DrumStrikeResult,
  type RhythmDrumState,
} from "./simulation.js";
