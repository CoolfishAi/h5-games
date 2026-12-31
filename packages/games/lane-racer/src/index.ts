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
  laneRacerEngineParamsSchema,
  laneRacerManifest,
  resolveLaneRacerSkin,
  type LaneRacerSkinConfig,
} from "./manifest.js";
import {
  renderLaneRacerCanvas,
  resolveLaneRacerBackdropMode,
} from "./renderer.js";
import {
  createLaneRacerSimulation,
  type LaneRacerEvent,
  type LaneRacerStatus,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignLaneRacerRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptLaneRacerInput(
  status: LaneRacerStatus,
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

function collectLaneImages(skin: LaneRacerSkinConfig): Record<string, string> {
  return {
    carImage: skin.carImage,
    coinImage: skin.coinImage,
    coneImage: skin.coneImage,
  };
}

export const laneRacerModule: GameModule = {
  manifest: laneRacerManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignLaneRacerRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = laneRacerEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createLaneRacerSimulation({
      logicalWidth: laneRacerManifest.logicalWidth,
      logicalHeight: laneRacerManifest.logicalHeight,
      durationSec,
      ...(params.coinPoints !== undefined
        ? { coinPoints: params.coinPoints }
        : {}),
      ...(params.nitroPoints !== undefined
        ? { nitroPoints: params.nitroPoints }
        : {}),
      ...(params.crashPenalty !== undefined
        ? { crashPenalty: params.crashPenalty }
        : {}),
      ...(params.roadSpeed !== undefined ? { roadSpeed: params.roadSpeed } : {}),
    });

    let skin: LaneRacerSkinConfig = resolveLaneRacerSkin(context.snapshot.skin);
    let paused = false;
    let destroyed = false;
    let swipeStartX: number | null = null;
    let activePointerId: number | null = null;
    let exhaustAccumSec = 0;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderLaneRacerCanvas({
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

    const handleSimEvents = (events: readonly LaneRacerEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        switch (ev.kind) {
          case "collected": {
            const isNitro = ev.item === "nitro";
            audio.play(isNitro ? "win" : "catch");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: isNitro ? 24 : 14,
              colors: isNitro
                ? [skin.themePrimary, skin.accentColor, "#38BDF8", "#FFFFFF"]
                : [skin.accentColor, "#FDE047", "#FFFFFF"],
              speedMin: isNitro ? 120 : 90,
              speedMax: isNitro ? 340 : 260,
              sizeMin: 4,
              sizeMax: isNitro ? 12 : 9,
              lifeMin: 0.28,
              lifeMax: isNitro ? 0.68 : 0.52,
              gravity: isNitro ? 90 : 140,
              drag: 0.94,
              shapes: isNitro ? ["star", "circle", "rect"] : ["star", "circle"],
            });
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
            break;
          }
          case "crashed": {
            audio.play("bomb");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 26,
              colors: ["#F97316", "#EF4444", "#FDE047", "#FFFFFF"],
              speedMin: 130,
              speedMax: 360,
              sizeMin: 5,
              sizeMax: 12,
              lifeMin: 0.3,
              lifeMax: 0.7,
              gravity: 280,
              drag: 0.92,
              shapes: ["rect", "star", "circle"],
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
      logicalWidth: laneRacerManifest.logicalWidth,
      logicalHeight: laneRacerManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: laneRacerManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (
          destroyed ||
          !shouldAcceptLaneRacerInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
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
        swipeStartX = pt.x;
        const laneIdx = Math.floor(
          (pt.x - 95) / ((laneRacerManifest.logicalWidth - 190) / 3),
        );
        if (laneIdx >= 0 && laneIdx <= 2) {
          sim.setLane(laneIdx);
          audio.play("tick");
        }
      },
      onPointerMove: (pt, event) => {
        if (swipeStartX === null) return;
        if (activePointerId !== null && event.pointerId !== activePointerId) {
          return;
        }
        if (
          destroyed ||
          !shouldAcceptLaneRacerInput(sim.getSnapshot().status, paused)
        ) {
          swipeStartX = null;
          activePointerId = null;
          return;
        }
        const dx = pt.x - swipeStartX;
        if (Math.abs(dx) >= 48) {
          sim.shiftLane(dx > 0 ? 1 : -1);
          audio.play("tick");
          swipeStartX = pt.x;
        }
      },
      onPointerUp: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          swipeStartX = null;
          activePointerId = null;
        }
      },
      onPointerCancel: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          swipeStartX = null;
          activePointerId = null;
        }
      },
      onKeyDown: (event) => {
        if (
          destroyed ||
          !shouldAcceptLaneRacerInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          return;
        }
        if (event.code === "ArrowLeft") {
          event.preventDefault();
          sim.shiftLane(-1);
          audio.play("tick");
        } else if (event.code === "ArrowRight") {
          event.preventDefault();
          sim.shiftLane(1);
          audio.play("tick");
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        if (sim.getSnapshot().status === "running" && !paused) {
          exhaustAccumSec += dt;
          if (exhaustAccumSec >= 0.055) {
            exhaustAccumSec -= 0.055;
            const current = sim.getSnapshot();
            particles.burst({
              x: current.carX,
              y: current.carY + 62,
              count: 2,
              colors: [skin.themePrimary, skin.accentColor, "#E0F2FE"],
              speedMin: 110,
              speedMax: 220,
              angleMin: Math.PI * 0.38,
              angleMax: Math.PI * 0.62,
              sizeMin: 4,
              sizeMax: 8,
              lifeMin: 0.14,
              lifeMax: 0.26,
              gravity: 120,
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

    void spriteBank.sync(collectLaneImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        swipeStartX = null;
        activePointerId = null;
        exhaustAccumSec = 0;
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
        swipeStartX = null;
        activePointerId = null;
        exhaustAccumSec = 0;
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
        swipeStartX = null;
        activePointerId = null;
        exhaustAccumSec = 0;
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
        skin = resolveLaneRacerSkin(nextSkin);
        void spriteBank.sync(collectLaneImages(skin));
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        swipeStartX = null;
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
  DEFAULT_LANE_RACER_SKIN,
  engineParamsSchema,
  laneRacerEngineParamsSchema,
  laneRacerManifest,
  resolveLaneRacerSkin,
  type LaneRacerEngineParams,
  type LaneRacerSkinConfig,
} from "./manifest.js";
export {
  resolveLaneRacerBackdropMode,
  type LaneRacerBackdropMode,
} from "./renderer.js";
export {
  createLaneRacerSimulation,
  type LaneIndex,
  type LaneRacerConfig,
  type LaneRacerEvent,
  type LaneRacerSimulation,
  type LaneRacerSnapshot,
  type LaneRacerStatus,
  type RoadEntity,
  type RoadEntityKind,
} from "./simulation.js";
