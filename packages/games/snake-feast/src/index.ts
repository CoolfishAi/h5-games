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
  resolveSnakeFeastSkin,
  snakeFeastEngineParamsSchema,
  snakeFeastManifest,
  type SnakeFeastSkinConfig,
} from "./manifest.js";
import {
  renderSnakeFeast,
  resolveSnakeFeastBackdropMode,
} from "./renderer.js";
import {
  createSnakeFeastState,
  setSnakeDir,
  startSnakeFeast,
  steerSnakeToward,
  stepSnakeFeast,
  type SnakeFeastState,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignSnakeFeastRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptSnakeFeastInput(
  phase: SnakeFeastState["phase"],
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

export const snakeFeastModule: GameModule = {
  manifest: snakeFeastManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignSnakeFeastRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });
    const state = createSnakeFeastState(
      context.snapshot.rules.gameDurationSec ?? 35,
    );
    let skin: SnakeFeastSkinConfig = resolveSnakeFeastSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let swipeOrigin: { x: number; y: number } | null = null;
    let activePointerId: number | null = null;

    const render = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderSnakeFeast(
        stage.ctx,
        state,
        skin,
        spriteBank.get("bgImage"),
        particles,
      );
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const syncSkinSprites = (next: SnakeFeastSkinConfig): void => {
      void spriteBank.sync({ bgImage: next.bgImage });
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

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: snakeFeastManifest.logicalWidth,
      logicalHeight: snakeFeastManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: snakeFeastManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, event) => {
        if (
          destroyed ||
          !shouldAcceptSnakeFeastInput(state.phase, paused, event.target)
        ) {
          return;
        }
        void audio.unlock();
        activePointerId = event.pointerId;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        swipeOrigin = { x: pt.x, y: pt.y };
        steerSnakeToward(state, pt.x, pt.y);
      },
      onPointerMove: (pt, event) => {
        if (!swipeOrigin) return;
        if (activePointerId !== null && event.pointerId !== activePointerId) {
          return;
        }
        if (destroyed || !shouldAcceptSnakeFeastInput(state.phase, paused)) {
          swipeOrigin = null;
          activePointerId = null;
          return;
        }
        const dx = pt.x - swipeOrigin.x;
        const dy = pt.y - swipeOrigin.y;
        if (Math.hypot(dx, dy) >= 28) {
          if (Math.abs(dx) > Math.abs(dy)) {
            setSnakeDir(state, dx > 0 ? 1 : -1, 0);
          } else {
            setSnakeDir(state, 0, dy > 0 ? 1 : -1);
          }
          swipeOrigin = { x: pt.x, y: pt.y };
        }
      },
      onPointerUp: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          swipeOrigin = null;
          activePointerId = null;
        }
      },
      onPointerCancel: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          swipeOrigin = null;
          activePointerId = null;
        }
      },
      onKeyDown: (event) => {
        if (
          destroyed ||
          !shouldAcceptSnakeFeastInput(state.phase, paused, event.target)
        ) {
          return;
        }
        if (event.code === "ArrowUp" || event.code === "KeyW") {
          event.preventDefault();
          setSnakeDir(state, 0, -1);
        } else if (event.code === "ArrowDown" || event.code === "KeyS") {
          event.preventDefault();
          setSnakeDir(state, 0, 1);
        } else if (event.code === "ArrowLeft" || event.code === "KeyA") {
          event.preventDefault();
          setSnakeDir(state, -1, 0);
        } else if (event.code === "ArrowRight" || event.code === "KeyD") {
          event.preventDefault();
          setSnakeDir(state, 1, 0);
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const res = stepSnakeFeast(state, dt);
        if (res.ateAt) {
          audio.play("catch");
          const px = 75 + res.ateAt.x * 50 + 25;
          const py = 100 + res.ateAt.y * 50 + 25;
          particles.burst({
            x: px,
            y: py,
            count: 18,
            colors: [skin.accentColor, skin.themePrimary, "#FEF08A", "#FFFFFF"],
            speedMin: 80,
            speedMax: 260,
            sizeMin: 4,
            sizeMax: 11,
            lifeMin: 0.25,
            lifeMax: 0.62,
            gravity: 120,
            drag: 0.94,
            shapes: ["star", "circle"],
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
        swipeOrigin = null;
        activePointerId = null;
        particles.clear();
        startSnakeFeast(state);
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
        swipeOrigin = null;
        activePointerId = null;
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
        swipeOrigin = null;
        activePointerId = null;
        lastProgressBucket = -1;
        particles.clear();
        startSnakeFeast(state);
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
        skin = resolveSnakeFeastSkin(next);
        syncSkinSprites(skin);
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        swipeOrigin = null;
        activePointerId = null;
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
  DEFAULT_SNAKE_FEAST_SKIN,
  snakeFeastEngineParamsSchema,
  engineParamsSchema,
  snakeFeastManifest,
  resolveSnakeFeastSkin,
  type SnakeFeastEngineParams,
  type SnakeFeastSkinConfig,
} from "./manifest.js";
export {
  resolveSnakeFeastBackdropMode,
  type SnakeFeastBackdropMode,
} from "./renderer.js";
export {
  createSnakeFeastState,
  setSnakeDir,
  startSnakeFeast,
  steerSnakeToward,
  stepSnakeFeast,
  type Pt,
  type SnakeFeastState,
  type SnakeStepResult,
} from "./simulation.js";
