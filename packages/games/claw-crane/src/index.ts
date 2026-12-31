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
  clawCraneEngineParamsSchema,
  clawCraneManifest,
  resolveClawCraneSkin,
  type ClawCraneSkinConfig,
} from "./manifest.js";
import {
  renderClawCraneCanvas,
  type ClawScorePopup,
} from "./renderer.js";
import {
  createClawCraneConfig,
  createInitialClawCraneState,
  destroyClawCraneSimulation,
  resetClawCraneSimulation,
  startClawCraneSimulation,
  stepClawCraneSimulation,
  triggerClawDrop,
  type ClawSimulationStatus,
} from "./simulation.js";

const IGNORED_TRIGGER_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignClawRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptClawDropTrigger(
  status: ClawSimulationStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) {
    return false;
  }
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) {
      return false;
    }
    const rawTag = Reflect.get(target, "tagName");
    if (
      typeof rawTag === "string" &&
      IGNORED_TRIGGER_TAGS.has(rawTag.toUpperCase())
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

function collectSkinImages(
  skin: ClawCraneSkinConfig,
): Record<string, string> {
  return {
    plushBearImage: skin.plushBearImage,
    plushKoiImage: skin.plushKoiImage,
    plushStarImage: skin.plushStarImage,
    clawImage: skin.clawImage,
  };
}

export const clawCraneModule: GameModule = {
  manifest: clawCraneManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignClawRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 120 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = clawCraneEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const simConfig = createClawCraneConfig({
      logicalWidth: clawCraneManifest.logicalWidth,
      logicalHeight: clawCraneManifest.logicalHeight,
      durationSec,
      ...(params.bearPoints !== undefined ? { bearPoints: params.bearPoints } : {}),
      ...(params.koiPoints !== undefined ? { koiPoints: params.koiPoints } : {}),
      ...(params.starPoints !== undefined ? { starPoints: params.starPoints } : {}),
      ...(params.trolleySpeed !== undefined ? { trolleySpeed: params.trolleySpeed } : {}),
    });
    const simState = createInitialClawCraneState(simConfig);

    let skin: ClawCraneSkinConfig = resolveClawCraneSkin(context.snapshot.skin);
    const activePopups: ClawScorePopup[] = [];
    let clockSec = 0;
    let lastProgressEmitSec = -1;
    let paused = false;
    let destroyed = false;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderClawCraneCanvas({
        ctx: stage.ctx,
        state: simState,
        skin,
        popups: activePopups,
        images: spriteBank.getAll(),
        clockSec,
        particles,
      });
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) renderFrame();
      },
    });

    const fireDrop = (target?: unknown): void => {
      if (destroyed || !shouldAcceptClawDropTrigger(simState.status, paused, target)) {
        return;
      }
      void audio.unlock();
      if (triggerClawDrop(simState)) {
        audio.play("tick");
      }
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: clawCraneManifest.logicalWidth,
      logicalHeight: clawCraneManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: clawCraneManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: () => {
        fireDrop();
      },
      onKeyDown: (event) => {
        if (event.code === "Space" || event.code === "ArrowDown") {
          if (shouldAcceptClawDropTrigger(simState.status, paused, event.target)) {
            event.preventDefault();
            fireDrop(event.target);
          }
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

    const spawnPopup = (x: number, y: number, text: string, color: string): void => {
      activePopups.push({ x, y, text, color, ageSec: 0, maxAgeSec: 0.78 });
    };

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        clockSec += dt;
        particles.update(dt);
        let write = 0;
        for (let i = 0; i < activePopups.length; i += 1) {
          const p = activePopups[i]!;
          p.ageSec += dt;
          if (p.ageSec < p.maxAgeSec) {
            activePopups[write++] = p;
          }
        }
        activePopups.length = write;

        const stepEvents = stepClawCraneSimulation(simState, dt);
        for (const ev of stepEvents) {
          if (destroyed) return;
          if (ev.kind === "caught") {
            audio.play(ev.plushKind === "koi" ? "win" : "catch");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: ev.plushKind === "koi" ? 26 : 14,
              colors:
                ev.plushKind === "koi"
                  ? ["#FACC15", "#F97316", "#FEF08A", "#FFFFFF"]
                  : [skin.accentColor, skin.themePrimary, "#FFFFFF"],
              gravity: 240,
              drag: 0.95,
              shapes:
                ev.plushKind === "koi"
                  ? ["star", "circle"]
                  : ["circle", "rect"],
            });
            spawnPopup(
              ev.x,
              ev.y,
              `+${ev.points}`,
              ev.plushKind === "koi" ? "#FDE047" : "#FFFFFF",
            );
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
          } else if (ev.kind === "missed") {
            audio.play("tick");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 6,
              colors: ["#FCA5A5", "#CBD5E1"],
              speedMin: 40,
              speedMax: 120,
              gravity: 180,
              drag: 0.92,
              shapes: ["circle"],
            });
            spawnPopup(ev.x, ev.y, "差一点!", "#FCA5A5");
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
              metrics: {
                caughtTotal: ev.caughtTotal,
                maxCombo: ev.maxCombo,
              },
            });
          }
        }

        if (
          simState.status === "running" &&
          (lastProgressEmitSec < 0 ||
            simState.elapsedSec - lastProgressEmitSec >= 0.1)
        ) {
          lastProgressEmitSec = simState.elapsedSec;
          const elapsedMs = Math.round(simState.elapsedSec * 1000);
          const totalMs = Math.round(simState.config.durationSec * 1000);
          const remainingMs = Math.max(0, totalMs - elapsedMs);
          context.emit({
            kind: "progress",
            remainingMs,
            elapsedMs,
            progress: totalMs > 0 ? Math.min(1, elapsedMs / totalMs) : 1,
          });
        }
      },
      render: () => {
        renderFrame();
        if (
          simState.status !== "running" &&
          activePopups.length === 0 &&
          particles.getActiveCount() === 0
        ) {
          loop.pause();
        }
      },
    });

    void spriteBank.sync(collectSkinImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        void audio.unlock();
        activePopups.length = 0;
        particles.clear();
        lastProgressEmitSec = -1;
        startClawCraneSimulation(simState);
        if (loop.getState() === "idle") {
          loop.start();
        } else if (loop.getState() === "paused") {
          loop.resume();
        }
        context.emit({
          kind: "progress",
          remainingMs: Math.round(simState.config.durationSec * 1000),
          elapsedMs: 0,
          progress: 0,
        });
        renderFrame();
      },
      pause(): void {
        if (destroyed) return;
        paused = true;
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        if (simState.status === "running") {
          loop.resume();
        }
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        activePopups.length = 0;
        particles.clear();
        lastProgressEmitSec = -1;
        resetClawCraneSimulation(simState);
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveClawCraneSkin(nextSkin);
        void spriteBank.sync(collectSkinImages(skin));
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode handled by shell overlay
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        activePopups.length = 0;
        particles.clear();
        spriteBank.dispose();
        destroyClawCraneSimulation(simState);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_CLAW_CRANE_SKIN,
  clawCraneEngineParamsSchema,
  clawCraneManifest,
  engineParamsSchema,
  resolveClawCraneSkin,
  type ClawCraneEngineParams,
  type ClawCraneSkinConfig,
} from "./manifest.js";
export {
  computeContainRect,
  resolveClawCraneBackdropMode,
  type ClawScorePopup,
  type ContainRect,
} from "./renderer.js";
export {
  createClawCraneConfig,
  createInitialClawCraneState,
  destroyClawCraneSimulation,
  resetClawCraneSimulation,
  startClawCraneSimulation,
  stepClawCraneSimulation,
  triggerClawDrop,
  type ClawCraneConfig,
  type ClawCraneState,
  type ClawPhase,
  type ClawSimulationStatus,
  type ClawStepEvent,
  type PlushItem,
  type PlushKind,
} from "./simulation.js";
