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
  brickBreakerEngineParamsSchema,
  brickBreakerManifest,
  resolveBrickBreakerSkin,
  type BrickBreakerSkinConfig,
} from "./manifest.js";
import {
  renderBrickBreakerCanvas,
  resolveBrickBreakerBackdropMode,
} from "./renderer.js";
import {
  createBrickBreakerSimulation,
  type BrickBreakerEvent,
  type BrickBreakerStatus,
} from "./simulation.js";

const BLOCKED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignBrickBreakerRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptBrickBreakerInput(
  status: BrickBreakerStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) return false;
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) return false;
    const rawTag = Reflect.get(target, "tagName");
    if (
      typeof rawTag === "string" &&
      BLOCKED_INPUT_TAGS.has(rawTag.toUpperCase())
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

function collectBrickImages(
  skin: BrickBreakerSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.orbImage) out.orbImage = skin.orbImage;
  return out;
}

export const brickBreakerModule: GameModule = {
  manifest: brickBreakerManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignBrickBreakerRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = brickBreakerEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createBrickBreakerSimulation({
      logicalWidth: brickBreakerManifest.logicalWidth,
      logicalHeight: brickBreakerManifest.logicalHeight,
      durationSec,
      ...(params.brickPoints !== undefined
        ? { brickPoints: params.brickPoints }
        : {}),
      ...(params.goldBrickPoints !== undefined
        ? { goldBrickPoints: params.goldBrickPoints }
        : {}),
      ...(params.ballSpeed !== undefined ? { ballSpeed: params.ballSpeed } : {}),
    });

    let skin: BrickBreakerSkinConfig = resolveBrickBreakerSkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let pointerDownId: number | null = null;
    let leftHeld = false;
    let rightHeld = false;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderBrickBreakerCanvas({
        ctx: stage.ctx,
        snapshot: sim.getSnapshot(),
        skin,
        images: spriteBank.getAll(),
        particles,
      });
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) renderFrame();
      },
    });

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: brickBreakerManifest.logicalWidth,
      logicalHeight: brickBreakerManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: brickBreakerManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (destroyed) return;
        if (!shouldAcceptBrickBreakerInput(sim.getSnapshot().status, paused)) {
          return;
        }
        void audio.unlock();
        pointerDownId = event.pointerId;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        sim.setPaddleX(pt.x);
      },
      onPointerMove: (pt, event) => {
        if (destroyed || pointerDownId === null) return;
        if (event.pointerId !== pointerDownId) return;
        if (!shouldAcceptBrickBreakerInput(sim.getSnapshot().status, paused)) {
          pointerDownId = null;
          return;
        }
        sim.setPaddleX(pt.x);
      },
      onPointerUp: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          pointerDownId = null;
        }
      },
      onPointerCancel: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          pointerDownId = null;
        }
      },
      onKeyDown: (event) => {
        if (destroyed) return;
        if (
          !shouldAcceptBrickBreakerInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          return;
        }
        if (event.code === "ArrowLeft" || event.code === "KeyA") {
          event.preventDefault();
          leftHeld = true;
          sim.movePaddleBy(-28);
        } else if (event.code === "ArrowRight" || event.code === "KeyD") {
          event.preventDefault();
          rightHeld = true;
          sim.movePaddleBy(28);
        }
      },
      onKeyUp: (event) => {
        if (event.code === "ArrowLeft" || event.code === "KeyA") leftHeld = false;
        if (event.code === "ArrowRight" || event.code === "KeyD") rightHeld = false;
      },
    });
    stage.canvas.style.cursor = "pointer";

    const handleSimEvents = (events: readonly BrickBreakerEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "brick_hit") {
          audio.play(ev.brickKind === "gold" ? "win" : "catch");
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: ev.brickKind === "gold" ? 18 : 12,
            colors:
              ev.brickKind === "gold"
                ? [skin.accentColor, "#FEF08A", "#FFFFFF"]
                : [skin.brickAccent, skin.paddleColor, "#FFFFFF"],
            speedMin: 80,
            speedMax: 270,
            gravity: 260,
            drag: 0.95,
            shapes: ev.brickKind === "gold" ? ["star", "circle"] : ["circle", "rect"],
          });
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "wave_cleared") {
          audio.play("win");
          particles.burst({
            x: brickBreakerManifest.logicalWidth / 2,
            y: 340,
            count: 30,
            colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"],
            speedMin: 120,
            speedMax: 360,
            gravity: 220,
            drag: 0.94,
            shapes: ["star", "circle"],
          });
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: sim.getSnapshot().combo,
          });
        } else if (ev.kind === "ball_missed") {
          audio.play("bomb");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: 0,
          });
        } else if (ev.kind === "paddle_bounce") {
          audio.play("tick");
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 8,
            colors: [skin.paddleColor, "#FFFFFF"],
            speedMin: 60,
            speedMax: 180,
            gravity: 120,
            drag: 0.94,
            shapes: ["circle"],
          });
        } else if (ev.kind === "wall_bounce") {
          audio.play("tick");
        } else {
          context.emit({
            kind: "progress",
            remainingMs: 0,
            elapsedMs: ev.durationMs,
            progress: 1,
          });
          context.emit({
            kind: "finish",
            score: ev.score,
            durationMs: ev.durationMs,
            metrics: ev.metrics,
          });
        }
      }
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        if (destroyed || paused) return;
        particles.update(dt);
        if (sim.getSnapshot().status === "running") {
          const moveSpeed = 620 * dt;
          if (leftHeld) sim.movePaddleBy(-moveSpeed);
          if (rightHeld) sim.movePaddleBy(moveSpeed);
        }
        const events = sim.step(dt * 1000);
        handleSimEvents(events);
        const snap = sim.getSnapshot();
        if (
          snap.status === "running" &&
          (lastProgressEmitSec < 0 ||
            snap.elapsedSec - lastProgressEmitSec >= 0.1)
        ) {
          lastProgressEmitSec = snap.elapsedSec;
          const elapsedMs = Math.round(snap.elapsedSec * 1000);
          const totalMs = Math.round(snap.durationSec * 1000);
          context.emit({
            kind: "progress",
            remainingMs: snap.remainingMs,
            elapsedMs,
            progress: totalMs > 0 ? Math.min(1, elapsedMs / totalMs) : 1,
          });
        }
      },
      render: () => {
        renderFrame();
        if (sim.getSnapshot().status !== "running") {
          loop.pause();
        }
      },
    });

    void spriteBank.sync(collectBrickImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        lastProgressEmitSec = -1;
        particles.clear();
        void audio.unlock();
        sim.start();
        if (loop.getState() === "idle") {
          loop.start();
        } else if (loop.getState() === "paused") {
          loop.resume();
        }
        context.emit({
          kind: "progress",
          remainingMs: durationSec * 1000,
          elapsedMs: 0,
          progress: 0,
        });
        renderFrame();
      },
      pause(): void {
        if (destroyed) return;
        paused = true;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        sim.pause();
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        sim.resume();
        if (sim.getSnapshot().status === "running") {
          loop.resume();
        }
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        lastProgressEmitSec = -1;
        particles.clear();
        sim.reset();
        loop.pause();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        if (destroyed) return;
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveBrickBreakerSkin(nextSkin);
        void spriteBank.sync(collectBrickImages(skin));
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        paused = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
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
  brickBreakerEngineParamsSchema,
  brickBreakerManifest,
  DEFAULT_BRICK_BREAKER_SKIN,
  engineParamsSchema,
  resolveBrickBreakerSkin,
  type BrickBreakerEngineParams,
  type BrickBreakerSkinConfig,
} from "./manifest.js";
export {
  resolveBrickBreakerBackdropMode,
  type BrickBreakerBackdropMode,
} from "./renderer.js";
export {
  createBrickBreakerSimulation,
  MAX_SCORE,
  type Brick,
  type BrickBall,
  type BrickBreakerConfig,
  type BrickBreakerEvent,
  type BrickBreakerSimulation,
  type BrickBreakerSnapshot,
  type BrickBreakerStatus,
  type BrickKind,
} from "./simulation.js";
