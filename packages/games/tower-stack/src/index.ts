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
  resolveTowerStackSkin,
  towerStackEngineParamsSchema,
  towerStackManifest,
  type TowerStackSkinConfig,
} from "./manifest.js";
import {
  renderTowerStackCanvas,
  resolveTowerStackBackdropMode,
} from "./renderer.js";
import {
  createTowerStackSimulation,
  type TowerStackEvent,
  type TowerStackStatus,
} from "./simulation.js";

const BLOCKED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignTowerStackRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptTowerStackInput(
  status: TowerStackStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) return false;
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) return false;
    const rawTag = Reflect.get(target, "tagName");
    if (typeof rawTag === "string" && BLOCKED_INPUT_TAGS.has(rawTag.toUpperCase())) {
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

function collectTowerImages(
  skin: TowerStackSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.blockImage) out.blockImage = skin.blockImage;
  return out;
}

export const towerStackModule: GameModule = {
  manifest: towerStackManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignTowerStackRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = towerStackEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createTowerStackSimulation({
      logicalWidth: towerStackManifest.logicalWidth,
      logicalHeight: towerStackManifest.logicalHeight,
      durationSec,
      ...(params.stackPoints !== undefined
        ? { stackPoints: params.stackPoints }
        : {}),
      ...(params.perfectPoints !== undefined
        ? { perfectPoints: params.perfectPoints }
        : {}),
      ...(params.swingSpeed !== undefined
        ? { swingSpeed: params.swingSpeed }
        : {}),
    });

    let skin: TowerStackSkinConfig = resolveTowerStackSkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderTowerStackCanvas({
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

    const triggerDrop = (): void => {
      void audio.unlock();
      if (sim.drop()) {
        audio.play("tick");
      }
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: towerStackManifest.logicalWidth,
      logicalHeight: towerStackManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: towerStackManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: () => {
        if (destroyed) return;
        if (!shouldAcceptTowerStackInput(sim.getSnapshot().status, paused)) {
          return;
        }
        triggerDrop();
      },
      onKeyDown: (event) => {
        if (destroyed) return;
        if (event.code === "Space") {
          if (
            shouldAcceptTowerStackInput(
              sim.getSnapshot().status,
              paused,
              event.target,
            )
          ) {
            event.preventDefault();
            triggerDrop();
          }
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

    const handleSimEvents = (events: readonly TowerStackEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "stacked") {
          audio.play(ev.perfect ? "win" : "catch");
          particles.burst({
            x: ev.x,
            y: ev.y + 12,
            count: ev.perfect ? 26 : 12,
            colors: ev.perfect
              ? [skin.perfectGlow, skin.accentColor, "#FFFFFF"]
              : [skin.craneAccent, skin.accentColor, "#FFFFFF"],
            speedMin: ev.perfect ? 120 : 70,
            speedMax: ev.perfect ? 320 : 210,
            gravity: 480,
            drag: 0.96,
            shapes: ev.perfect ? ["star", "circle"] : ["rect", "circle"],
          });
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "missed") {
          audio.play("bomb");
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 14,
            colors: ["#FCA5A5", skin.themePrimary, "#FFFFFF"],
            speedMin: 80,
            speedMax: 240,
            gravity: 540,
            drag: 0.95,
            shapes: ["rect", "circle"],
          });
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: 0,
          });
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
        particles.update(dt);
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

    void spriteBank.sync(collectTowerImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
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
        skin = resolveTowerStackSkin(nextSkin);
        void spriteBank.sync(collectTowerImages(skin));
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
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
  DEFAULT_TOWER_STACK_SKIN,
  engineParamsSchema,
  resolveTowerStackSkin,
  towerStackEngineParamsSchema,
  towerStackManifest,
  type TowerStackEngineParams,
  type TowerStackSkinConfig,
} from "./manifest.js";
export {
  resolveTowerStackBackdropMode,
  type TowerStackBackdropMode,
} from "./renderer.js";
export {
  createTowerStackSimulation,
  type FallingBlock,
  type TowerBlock,
  type TowerDebris,
  type TowerStackConfig,
  type TowerStackEvent,
  type TowerStackSimulation,
  type TowerStackSnapshot,
  type TowerStackStatus,
} from "./simulation.js";
