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
  fishingJoyEngineParamsSchema,
  fishingJoyManifest,
  resolveFishingJoySkin,
  type FishingJoySkinConfig,
} from "./manifest.js";
import { renderFishingJoyCanvas } from "./renderer.js";
import {
  createFishingJoySimulation,
  type FishingJoyEvent,
  type FishingJoyStatus,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignFishingJoyRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptFishingJoyInput(
  status: FishingJoyStatus,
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

function collectFishImages(
  skin: FishingJoySkinConfig,
): Record<string, string> {
  return {
    fishImage: skin.fishImage,
    koiImage: skin.koiImage,
    pufferImage: skin.pufferImage,
  };
}

export const fishingJoyModule: GameModule = {
  manifest: fishingJoyManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignFishingJoyRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = fishingJoyEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createFishingJoySimulation({
      logicalWidth: fishingJoyManifest.logicalWidth,
      logicalHeight: fishingJoyManifest.logicalHeight,
      durationSec,
      ...(params.fishPoints !== undefined
        ? { fishPoints: params.fishPoints }
        : {}),
      ...(params.koiPoints !== undefined ? { koiPoints: params.koiPoints } : {}),
      ...(params.pufferPenalty !== undefined
        ? { pufferPenalty: params.pufferPenalty }
        : {}),
    });

    let skin: FishingJoySkinConfig = resolveFishingJoySkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderFishingJoyCanvas({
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

    const handleEvents = (events: readonly FishingJoyEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        switch (ev.kind) {
          case "shot_fired": {
            audio.play("tick");
            const snap = sim.getSnapshot();
            const muzzleX = snap.cannonX + Math.cos(snap.cannonAngle) * 68;
            const muzzleY = snap.cannonY + Math.sin(snap.cannonAngle) * 68;
            particles.burst({
              x: muzzleX,
              y: muzzleY,
              count: 8,
              colors: [skin.netColor, "#E0F2FE", "#BAE6FD"],
              speedMin: 60,
              speedMax: 180,
              angleMin: snap.cannonAngle - 0.5,
              angleMax: snap.cannonAngle + 0.5,
              sizeMin: 4,
              sizeMax: 9,
              lifeMin: 0.25,
              lifeMax: 0.55,
              gravity: -140,
              drag: 0.94,
              shapes: ["circle"],
            });
            break;
          }
          case "net_cast": {
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 14,
              colors: [skin.netColor, "#E0F2FE", "#BAE6FD", "#FFFFFF"],
              speedMin: 70,
              speedMax: 210,
              sizeMin: 4,
              sizeMax: 10,
              lifeMin: 0.35,
              lifeMax: 0.75,
              gravity: -160,
              drag: 0.95,
              shapes: ["circle"],
            });
            break;
          }
          case "fish_caught": {
            audio.play(ev.count >= 2 ? "win" : "catch");
            const isJackpot = ev.count >= 2 || ev.hasKoi;
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: isJackpot ? 24 : 14,
              colors: isJackpot
                ? ["#FDE047", skin.accentColor, "#FEF08A", "#FFFFFF"]
                : [skin.accentColor, "#FDE047", "#FFFFFF", skin.netColor],
              speedMin: 90,
              speedMax: isJackpot ? 290 : 220,
              sizeMin: 5,
              sizeMax: isJackpot ? 13 : 10,
              lifeMin: 0.35,
              lifeMax: 0.8,
              gravity: -70,
              drag: 0.94,
              shapes: ["star", "circle"],
            });
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
            break;
          }
          case "puffer_hit": {
            audio.play("bomb");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 16,
              colors: ["#EF4444", "#F59E0B", "#FCA5A5"],
              speedMin: 80,
              speedMax: 240,
              sizeMin: 5,
              sizeMax: 11,
              lifeMin: 0.3,
              lifeMax: 0.65,
              gravity: 60,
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
      logicalWidth: fishingJoyManifest.logicalWidth,
      logicalHeight: fishingJoyManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: fishingJoyManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (
          destroyed ||
          !shouldAcceptFishingJoyInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          return;
        }
        void audio.unlock();
        handleEvents(sim.fireAt(pt.x, pt.y));
      },
      onKeyDown: (event) => {
        if (event.code === "Space") {
          if (
            !destroyed &&
            shouldAcceptFishingJoyInput(
              sim.getSnapshot().status,
              paused,
              event.target,
            )
          ) {
            event.preventDefault();
            void audio.unlock();
            handleEvents(sim.quickFire());
          }
        }
      },
    });
    stage.canvas.style.cursor = "crosshair";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const events = sim.step(dt * 1000);
        handleEvents(events);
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

    void spriteBank.sync(collectFishImages(skin));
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
        skin = resolveFishingJoySkin(nextSkin);
        void spriteBank.sync(collectFishImages(skin));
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
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_FISHING_JOY_SKIN,
  engineParamsSchema,
  fishingJoyEngineParamsSchema,
  fishingJoyManifest,
  resolveFishingJoySkin,
  type FishingJoyEngineParams,
  type FishingJoySkinConfig,
} from "./manifest.js";
export {
  resolveFishingJoyBackdropMode,
  type FishingJoyBackdropMode,
} from "./renderer.js";
export {
  createFishingJoySimulation,
  type BubbleNet,
  type FishKind,
  type FishingJoyConfig,
  type FishingJoyEvent,
  type FishingJoySimulation,
  type FishingJoySnapshot,
  type FishingJoyStatus,
  type SwimFish,
} from "./simulation.js";
