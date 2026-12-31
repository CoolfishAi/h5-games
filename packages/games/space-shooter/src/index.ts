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
  resolveSpaceShooterSkin,
  spaceShooterEngineParamsSchema,
  spaceShooterManifest,
  type SpaceShooterSkinConfig,
} from "./manifest.js";
import { renderSpaceShooterCanvas } from "./renderer.js";
import {
  createSpaceShooterSimulation,
  type SpaceShooterEvent,
  type SpaceShooterStatus,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignSpaceShooterRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptSpaceShooterInput(
  status: SpaceShooterStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) return false;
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

function collectSpaceImages(
  skin: SpaceShooterSkinConfig,
): Record<string, string> {
  return {
    shipImage: skin.shipImage,
    enemyImage: skin.enemyImage,
    bossImage: skin.bossImage,
  };
}

export const spaceShooterModule: GameModule = {
  manifest: spaceShooterManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignSpaceShooterRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 180 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = spaceShooterEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createSpaceShooterSimulation({
      logicalWidth: spaceShooterManifest.logicalWidth,
      logicalHeight: spaceShooterManifest.logicalHeight,
      durationSec,
      ...(params.enemyPoints !== undefined
        ? { enemyPoints: params.enemyPoints }
        : {}),
      ...(params.bossPoints !== undefined
        ? { bossPoints: params.bossPoints }
        : {}),
      ...(params.hitPenalty !== undefined
        ? { hitPenalty: params.hitPenalty }
        : {}),
    });

    let skin: SpaceShooterSkinConfig = resolveSpaceShooterSkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let dragging = false;
    let pointerDownId: number | null = null;
    let leftHeld = false;
    let rightHeld = false;
    let thrusterAccumSec = 0;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderSpaceShooterCanvas({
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

    const handleSimEvents = (events: readonly SpaceShooterEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        switch (ev.kind) {
          case "enemy_destroyed": {
            audio.play(ev.enemyKind === "boss" ? "win" : "catch");
            const isBoss = ev.enemyKind === "boss";
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: isBoss ? 28 : 16,
              colors: isBoss
                ? [skin.accentColor, "#FDE047", "#F97316", "#FFFFFF"]
                : ["#F43F5E", skin.laserColor, "#FB923C", "#FFFFFF"],
              speedMin: 90,
              speedMax: isBoss ? 340 : 270,
              sizeMin: isBoss ? 6 : 4,
              sizeMax: isBoss ? 14 : 11,
              lifeMin: isBoss ? 0.35 : 0.25,
              lifeMax: isBoss ? 0.78 : 0.58,
              gravity: isBoss ? 40 : 30,
              drag: 0.94,
              shapes: ["star", "circle", "rect"],
            });
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
            break;
          }
          case "enemy_hit": {
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 10,
              colors: [skin.laserColor, skin.accentColor, "#FFFFFF"],
              speedMin: 110,
              speedMax: 260,
              sizeMin: 4,
              sizeMax: 9,
              lifeMin: 0.18,
              lifeMax: 0.38,
              gravity: 0,
              drag: 0.92,
              shapes: ["star", "rect"],
            });
            break;
          }
          case "player_hit": {
            audio.play("bomb");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 20,
              colors: ["#FB923C", "#EF4444", "#FCA5A5", skin.laserColor],
              speedMin: 100,
              speedMax: 290,
              sizeMin: 5,
              sizeMax: 11,
              lifeMin: 0.28,
              lifeMax: 0.62,
              gravity: 40,
              drag: 0.93,
              shapes: ["circle", "rect"],
            });
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: 0,
            });
            break;
          }
          case "laser_fired": {
            // Keep audio subtle to avoid clipping on rapid auto-fire
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 3,
              colors: [skin.laserColor, "#FFFFFF"],
              speedMin: 80,
              speedMax: 190,
              angleMin: -Math.PI * 0.5 - 0.45,
              angleMax: -Math.PI * 0.5 + 0.45,
              sizeMin: 3,
              sizeMax: 6,
              lifeMin: 0.1,
              lifeMax: 0.2,
              gravity: 0,
              drag: 0.92,
              shapes: ["circle"],
            });
            break;
          }
          case "finish": {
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
            break;
          }
          default: {
            const _exhaustive: never = ev;
            return _exhaustive;
          }
        }
      }
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: spaceShooterManifest.logicalWidth,
      logicalHeight: spaceShooterManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: spaceShooterManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (
          destroyed ||
          !shouldAcceptSpaceShooterInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          return;
        }
        void audio.unlock();
        dragging = true;
        pointerDownId = event.pointerId;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        sim.setShipX(pt.x);
      },
      onPointerMove: (pt, event) => {
        if (!dragging) return;
        if (pointerDownId !== null && event.pointerId !== pointerDownId) return;
        if (
          destroyed ||
          !shouldAcceptSpaceShooterInput(sim.getSnapshot().status, paused)
        ) {
          dragging = false;
          pointerDownId = null;
          return;
        }
        sim.setShipX(pt.x);
      },
      onPointerUp: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          dragging = false;
          pointerDownId = null;
        }
      },
      onPointerCancel: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          dragging = false;
          pointerDownId = null;
        }
      },
      onKeyDown: (event) => {
        if (
          destroyed ||
          !shouldAcceptSpaceShooterInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          return;
        }
        if (event.code === "ArrowLeft") {
          event.preventDefault();
          leftHeld = true;
          sim.moveShipBy(-28);
        } else if (event.code === "ArrowRight") {
          event.preventDefault();
          rightHeld = true;
          sim.moveShipBy(28);
        }
      },
      onKeyUp: (event) => {
        if (event.code === "ArrowLeft") leftHeld = false;
        if (event.code === "ArrowRight") rightHeld = false;
      },
    });

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        if (sim.getSnapshot().status === "running" && !paused) {
          const speed = 560 * dt;
          if (leftHeld) sim.moveShipBy(-speed);
          if (rightHeld) sim.moveShipBy(speed);
          thrusterAccumSec += dt;
          if (thrusterAccumSec >= 0.045) {
            thrusterAccumSec -= 0.045;
            const current = sim.getSnapshot();
            particles.burst({
              x: current.shipX,
              y: current.shipY + 42,
              count: 2,
              colors: [skin.laserColor, skin.themePrimary, "#FFFFFF"],
              speedMin: 120,
              speedMax: 230,
              angleMin: Math.PI * 0.36,
              angleMax: Math.PI * 0.64,
              sizeMin: 4,
              sizeMax: 8,
              lifeMin: 0.14,
              lifeMax: 0.28,
              gravity: 160,
              drag: 0.94,
              shapes: ["circle", "rect"],
            });
          }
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
        if (
          sim.getSnapshot().status !== "running" &&
          particles.getActiveCount() === 0
        ) {
          loop.pause();
        }
      },
    });

    void spriteBank.sync(collectSpaceImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        dragging = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        thrusterAccumSec = 0;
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
        paused = true;
        dragging = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        thrusterAccumSec = 0;
        sim.pause();
        loop.pause();
      },
      resume(): void {
        paused = false;
        sim.resume();
        if (sim.getSnapshot().status === "running") {
          loop.resume();
        }
      },
      reset(): void {
        paused = false;
        dragging = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
        thrusterAccumSec = 0;
        lastProgressEmitSec = -1;
        particles.clear();
        sim.reset();
        loop.pause();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolveSpaceShooterSkin(nextSkin);
        void spriteBank.sync(collectSpaceImages(skin));
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        dragging = false;
        pointerDownId = null;
        leftHeld = false;
        rightHeld = false;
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
  DEFAULT_SPACE_SHOOTER_SKIN,
  engineParamsSchema,
  resolveSpaceShooterSkin,
  spaceShooterEngineParamsSchema,
  spaceShooterManifest,
  type SpaceShooterEngineParams,
  type SpaceShooterSkinConfig,
} from "./manifest.js";
export {
  resolveSpaceShooterBackdropMode,
  type SpaceShooterBackdropMode,
} from "./renderer.js";
export {
  createSpaceShooterSimulation,
  type LaserBolt,
  type SpaceEnemy,
  type SpaceEnemyKind,
  type SpaceShooterConfig,
  type SpaceShooterEvent,
  type SpaceShooterSimulation,
  type SpaceShooterSnapshot,
  type SpaceShooterStatus,
} from "./simulation.js";
