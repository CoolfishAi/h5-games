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
  archeryTargetEngineParamsSchema,
  archeryTargetManifest,
  resolveArcheryTargetSkin,
  type ArcheryTargetSkinConfig,
} from "./manifest.js";
import {
  renderArcheryTargetCanvas,
  resolveArcheryBackdropMode,
} from "./renderer.js";
import {
  createArcheryTargetSimulation,
  type ArcheryTargetEvent,
  type ArcheryTargetStatus,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignArcheryRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptArcheryInput(
  status: ArcheryTargetStatus,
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

export const archeryTargetModule: GameModule = {
  manifest: archeryTargetManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignArcheryRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = archeryTargetEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createArcheryTargetSimulation({
      logicalWidth: archeryTargetManifest.logicalWidth,
      logicalHeight: archeryTargetManifest.logicalHeight,
      durationSec,
      ...(params.bullseyePoints !== undefined
        ? { bullseyePoints: params.bullseyePoints }
        : {}),
      ...(params.innerPoints !== undefined
        ? { innerPoints: params.innerPoints }
        : {}),
      ...(params.outerPoints !== undefined
        ? { outerPoints: params.outerPoints }
        : {}),
      ...(params.targetSpeed !== undefined
        ? { targetSpeed: params.targetSpeed }
        : {}),
    });

    let skin: ArcheryTargetSkinConfig = resolveArcheryTargetSkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderArcheryTargetCanvas({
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

    const syncSkinSprites = (targetSkin: ArcheryTargetSkinConfig): void => {
      void spriteBank.sync({
        arrowImage: targetSkin.arrowImage,
      });
    };

    const handleSimEvents = (events: readonly ArcheryTargetEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        switch (ev.kind) {
          case "hit": {
            const snap = sim.getSnapshot();
            if (ev.ring === "bullseye") {
              particles.burst({
                x: snap.arrowX,
                y: snap.targetY,
                count: 24,
                colors: [
                  skin.accentColor,
                  "#FEF08A",
                  skin.targetRingColor,
                  "#FFFFFF",
                ],
                speedMin: 120,
                speedMax: 360,
                sizeMin: 5,
                sizeMax: 12,
                lifeMin: 0.32,
                lifeMax: 0.72,
                gravity: 380,
                drag: 0.95,
                shapes: ["star", "circle", "rect"],
              });
            } else if (ev.ring === "inner") {
              particles.burst({
                x: snap.arrowX,
                y: snap.targetY,
                count: 14,
                colors: [skin.accentColor, "#38BDF8", "#FFFFFF"],
                speedMin: 90,
                speedMax: 260,
                sizeMin: 4,
                sizeMax: 10,
                lifeMin: 0.25,
                lifeMax: 0.56,
                gravity: 340,
                drag: 0.95,
                shapes: ["circle", "star"],
              });
            } else {
              particles.burst({
                x: snap.arrowX,
                y: snap.targetY,
                count: 10,
                colors: [skin.targetRingColor, skin.themePrimary, "#FFFFFF"],
                speedMin: 80,
                speedMax: 220,
                sizeMin: 4,
                sizeMax: 9,
                lifeMin: 0.22,
                lifeMax: 0.48,
                gravity: 320,
                drag: 0.95,
                shapes: ["circle", "rect"],
              });
            }
            audio.play(ev.ring === "bullseye" ? "win" : "catch");
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
            break;
          }
          case "miss": {
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 8,
              colors: ["#94A3B8", "#CBD5E1", "#78350F"],
              speedMin: 60,
              speedMax: 160,
              sizeMin: 3,
              sizeMax: 7,
              lifeMin: 0.2,
              lifeMax: 0.42,
              gravity: 260,
              drag: 0.94,
              shapes: ["circle"],
            });
            audio.play("lose");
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

    const triggerFire = (target?: unknown): void => {
      if (
        destroyed ||
        !shouldAcceptArcheryInput(sim.getSnapshot().status, paused, target)
      ) {
        return;
      }
      void audio.unlock();
      if (sim.fireArrow()) {
        audio.play("tick");
        const snap = sim.getSnapshot();
        particles.burst({
          x: snap.arrowX,
          y: 832,
          count: 6,
          colors: [skin.accentColor, "#FEF3C7", "#FFFFFF"],
          speedMin: 70,
          speedMax: 180,
          angleMin: -Math.PI * 0.5 - 0.45,
          angleMax: -Math.PI * 0.5 + 0.45,
          sizeMin: 3,
          sizeMax: 7,
          lifeMin: 0.16,
          lifeMax: 0.34,
          gravity: 90,
          drag: 0.94,
          shapes: ["circle", "star"],
        });
      }
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: archeryTargetManifest.logicalWidth,
      logicalHeight: archeryTargetManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: archeryTargetManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (_pt, event) => {
        triggerFire(event.target);
      },
      onKeyDown: (event) => {
        if (event.code === "Space" || event.code === "ArrowUp") {
          if (
            !destroyed &&
            shouldAcceptArcheryInput(
              sim.getSnapshot().status,
              paused,
              event.target,
            )
          ) {
            event.preventDefault();
            triggerFire(event.target);
          }
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";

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
        if (
          sim.getSnapshot().status !== "running" &&
          particles.getActiveCount() === 0
        ) {
          loop.pause();
        }
      },
    });

    syncSkinSprites(skin);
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
        if (destroyed) return;
        paused = true;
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
        skin = resolveArcheryTargetSkin(nextSkin);
        syncSkinSprites(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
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
  DEFAULT_ARCHERY_TARGET_SKIN,
  archeryTargetEngineParamsSchema,
  archeryTargetManifest,
  engineParamsSchema,
  resolveArcheryTargetSkin,
  type ArcheryTargetEngineParams,
  type ArcheryTargetSkinConfig,
} from "./manifest.js";
export {
  resolveArcheryBackdropMode,
  type ArcheryBackdropMode,
} from "./renderer.js";
export {
  createArcheryTargetSimulation,
  type ArcheryTargetConfig,
  type ArcheryTargetEvent,
  type ArcheryTargetSimulation,
  type ArcheryTargetSnapshot,
  type ArcheryTargetStatus,
  type ArrowPhase,
  type HitRing,
} from "./simulation.js";
