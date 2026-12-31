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
  flappyBirdManifest,
  resolveFlappyBirdSkin,
  type FlappyBirdSkinConfig,
} from "./manifest.js";
import { renderFlappyBird } from "./renderer.js";
import {
  createFlappyBirdState,
  flapBird,
  startFlappyBird,
  stepFlappyBird,
  type FlappyBirdState,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignFlappyRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptFlappyInput(
  phase: FlappyBirdState["phase"],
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

export const flappyBirdModule: GameModule = {
  manifest: flappyBirdManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignFlappyRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const state = createFlappyBirdState(durationSec);
    let skin: FlappyBirdSkinConfig = resolveFlappyBirdSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let lastProgressBucket = -1;

    const render = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderFlappyBird(
        stage.ctx,
        state,
        skin,
        spriteBank.get("mascotImage"),
        particles,
      );
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const syncSkinSprites = (next: FlappyBirdSkinConfig): void => {
      void spriteBank.sync({
        mascotImage: next.mascotImage,
      });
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

    const triggerFlap = (target?: unknown): void => {
      if (destroyed || !shouldAcceptFlappyInput(state.phase, paused, target)) {
        return;
      }
      void audio.unlock();
      if (flapBird(state)) {
        audio.play("tick");
        particles.burst({
          x: 192,
          y: state.birdY + 12,
          count: 7,
          colors: [skin.accentColor, "#FFFFFF", skin.themePrimary],
          speedMin: 80,
          speedMax: 210,
          angleMin: Math.PI * 0.65,
          angleMax: Math.PI * 1.15,
          sizeMin: 4,
          sizeMax: 8,
          lifeMin: 0.18,
          lifeMax: 0.4,
          gravity: 180,
          drag: 0.94,
          shapes: ["circle", "rect"],
        });
      }
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: flappyBirdManifest.logicalWidth,
      logicalHeight: flappyBirdManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: flappyBirdManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (_pt, event) => {
        triggerFlap(event.target);
      },
      onKeyDown: (event) => {
        if (
          (event.code === "Space" || event.code === "ArrowUp") &&
          !destroyed &&
          shouldAcceptFlappyInput(state.phase, paused, event.target)
        ) {
          event.preventDefault();
          triggerFlap(event.target);
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        if (state.phase !== "playing") {
          return;
        }
        const prevHurtFlash = state.hurtFlash;
        const res = stepFlappyBird(state, dt);
        if (res.scoreDelta > 0) {
          audio.play("catch");
          particles.burst({
            x: 210,
            y: state.birdY,
            count: 16,
            colors: [
              skin.accentColor,
              "#FEF08A",
              skin.themePrimary,
              "#FFFFFF",
            ],
            speedMin: 100,
            speedMax: 310,
            sizeMin: 5,
            sizeMax: 11,
            lifeMin: 0.3,
            lifeMax: 0.65,
            gravity: 260,
            drag: 0.95,
            shapes: ["star", "circle"],
          });
        }
        if (prevHurtFlash <= 0 && state.hurtFlash > 0) {
          audio.play("bomb");
          particles.burst({
            x: 210,
            y: state.birdY,
            count: 18,
            colors: ["#EF4444", "#F97316", skin.accentColor, "#FFFFFF"],
            speedMin: 110,
            speedMax: 330,
            sizeMin: 4,
            sizeMax: 10,
            lifeMin: 0.25,
            lifeMax: 0.58,
            gravity: 380,
            drag: 0.93,
            shapes: ["star", "rect", "circle"],
          });
        }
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
        void audio.unlock();
        startFlappyBird(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") {
          loop.start();
        } else if (loop.getState() === "paused") {
          loop.resume();
        }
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
        if (state.phase === "playing") {
          loop.resume();
        }
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        lastProgressBucket = -1;
        particles.clear();
        startFlappyBird(state);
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
        skin = resolveFlappyBirdSkin(next);
        syncSkinSprites(skin);
        render();
      },
      dispatch(_cmd: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        paused = true;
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
  DEFAULT_FLAPPY_BIRD_SKIN,
  engineParamsSchema,
  flappyBirdEngineParamsSchema,
  flappyBirdManifest,
  resolveFlappyBirdSkin,
  type FlappyBirdEngineParams,
  type FlappyBirdSkinConfig,
} from "./manifest.js";
export {
  resolveFlappyBirdBackdropMode,
  type FlappyBirdBackdropMode,
} from "./renderer.js";
export {
  createFlappyBirdState,
  flapBird,
  startFlappyBird,
  stepFlappyBird,
  type FlappyBirdState,
  type PipeGate,
} from "./simulation.js";
