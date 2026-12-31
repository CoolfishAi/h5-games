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
  penaltyKickEngineParamsSchema,
  penaltyKickManifest,
  resolvePenaltyKickSkin,
  type PenaltyKickSkinConfig,
} from "./manifest.js";
import { renderPenaltyKickCanvas } from "./renderer.js";
import {
  createPenaltyKickSimulation,
  type PenaltyKickEvent,
  type PenaltyKickStatus,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignPenaltyRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptPenaltyInput(
  status: PenaltyKickStatus,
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

function collectPenaltyImages(
  skin: PenaltyKickSkinConfig,
): Record<string, string> {
  return {
    ballImage: skin.ballImage,
    keeperImage: skin.keeperImage,
  };
}

export const penaltyKickModule: GameModule = {
  manifest: penaltyKickManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignPenaltyRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 180 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = penaltyKickEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createPenaltyKickSimulation({
      logicalWidth: penaltyKickManifest.logicalWidth,
      logicalHeight: penaltyKickManifest.logicalHeight,
      durationSec,
      ...(params.cornerPoints !== undefined
        ? { cornerPoints: params.cornerPoints }
        : {}),
      ...(params.goalPoints !== undefined
        ? { goalPoints: params.goalPoints }
        : {}),
      ...(params.keeperSpeed !== undefined
        ? { keeperSpeed: params.keeperSpeed }
        : {}),
    });

    let skin: PenaltyKickSkinConfig = resolvePenaltyKickSkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let swipeStart: { readonly x: number; readonly y: number } | null = null;
    let activePointerId: number | null = null;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderPenaltyKickCanvas({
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

    const syncSkinSprites = (targetSkin: PenaltyKickSkinConfig): void => {
      void spriteBank.sync(collectPenaltyImages(targetSkin));
    };

    const spawnKickPuff = (): void => {
      const snap = sim.getSnapshot();
      particles.burst({
        x: snap.logicalWidth * 0.5,
        y: 822,
        count: 8,
        colors: [skin.themePrimary, skin.accentColor, "#FFFFFF"],
        speedMin: 70,
        speedMax: 190,
        angleMin: -Math.PI * 0.82,
        angleMax: -Math.PI * 0.18,
        sizeMin: 4,
        sizeMax: 8,
        lifeMin: 0.18,
        lifeMax: 0.36,
        gravity: 260,
        drag: 0.94,
        shapes: ["circle", "rect"],
      });
    };

    const handleSimEvents = (events: readonly PenaltyKickEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "goal") {
          if (ev.corner) {
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: ev.hatTrickBonus ? 38 : 28,
              colors: [
                skin.accentColor,
                "#FDE047",
                skin.goalAccent,
                "#38BDF8",
                "#F43F5E",
                "#FFFFFF",
              ],
              speedMin: 120,
              speedMax: 400,
              sizeMin: 5,
              sizeMax: 13,
              lifeMin: 0.4,
              lifeMax: 0.92,
              gravity: 460,
              drag: 0.95,
              shapes: ["star", "rect", "circle"],
            });
            audio.play("win");
          } else {
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 20,
              colors: [skin.goalAccent, skin.accentColor, "#4ADE80", "#FFFFFF"],
              speedMin: 100,
              speedMax: 320,
              sizeMin: 5,
              sizeMax: 11,
              lifeMin: 0.35,
              lifeMax: 0.78,
              gravity: 420,
              drag: 0.95,
              shapes: ["rect", "circle", "star"],
            });
            audio.play("catch");
          }
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "saved") {
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 16,
            colors: ["#E2E8F0", "#94A3B8", "#F87171", "#FFFFFF"],
            speedMin: 90,
            speedMax: 280,
            sizeMin: 4,
            sizeMax: 10,
            lifeMin: 0.28,
            lifeMax: 0.62,
            gravity: 340,
            drag: 0.93,
            shapes: ["circle", "rect"],
          });
          audio.play("lose");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: 0,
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

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: penaltyKickManifest.logicalWidth,
      logicalHeight: penaltyKickManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: penaltyKickManifest.name,
      onResize: () => {
        if (!destroyed) renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (
          destroyed ||
          !shouldAcceptPenaltyInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          return;
        }
        void audio.unlock();
        swipeStart = pt;
        activePointerId =
          typeof event.pointerId === "number" ? event.pointerId : null;
        if (activePointerId !== null) {
          try {
            stage.canvas.setPointerCapture?.(activePointerId);
          } catch {
            // Ignore synthetic PointerEvents without active capture pointerId
          }
        }
      },
      onPointerUp: (pt, event) => {
        if (activePointerId !== null && event.pointerId !== activePointerId) {
          return;
        }
        if (!swipeStart) return;
        const start = swipeStart;
        swipeStart = null;
        activePointerId = null;
        if (
          destroyed ||
          !shouldAcceptPenaltyInput(sim.getSnapshot().status, paused)
        ) {
          return;
        }
        const dy = pt.y - start.y;
        if (dy < -36) {
          // Flick up shoots in flick direction
          const aimX = 375 + (pt.x - start.x) * 1.45;
          if (sim.shoot(aimX, 298)) {
            audio.play("tick");
            spawnKickPuff();
          }
        } else {
          // Direct tap shoots toward tapped horizontal lane
          if (sim.shoot(pt.x, pt.y <= 470 ? pt.y : 310)) {
            audio.play("tick");
            spawnKickPuff();
          }
        }
      },
      onPointerCancel: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          swipeStart = null;
          activePointerId = null;
        }
      },
      onKeyDown: (event) => {
        if (
          destroyed ||
          !shouldAcceptPenaltyInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          return;
        }
        if (event.code === "KeyA" || event.code === "ArrowLeft") {
          event.preventDefault();
          void audio.unlock();
          if (sim.shootLane("left")) {
            audio.play("tick");
            spawnKickPuff();
          }
        } else if (event.code === "KeyD" || event.code === "ArrowRight") {
          event.preventDefault();
          void audio.unlock();
          if (sim.shootLane("right")) {
            audio.play("tick");
            spawnKickPuff();
          }
        } else if (event.code === "KeyS" || event.code === "Space") {
          event.preventDefault();
          void audio.unlock();
          if (sim.shootLane("center")) {
            audio.play("tick");
            spawnKickPuff();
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
        const status = sim.getSnapshot().status;
        if (
          status === "idle" ||
          status === "paused" ||
          (status === "finished" && particles.getActiveCount() === 0)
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
        swipeStart = null;
        activePointerId = null;
        lastProgressEmitSec = -1;
        particles.clear();
        void audio.unlock();
        sim.start();
        if (loop.getState() === "idle") loop.start();
        else if (loop.getState() === "paused") loop.resume();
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
        swipeStart = null;
        activePointerId = null;
        sim.pause();
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        sim.resume();
        if (sim.getSnapshot().status === "running") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        swipeStart = null;
        activePointerId = null;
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
        if (destroyed) return;
        skin = resolvePenaltyKickSkin(nextSkin);
        syncSkinSprites(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        swipeStart = null;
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
  DEFAULT_PENALTY_KICK_SKIN,
  engineParamsSchema,
  penaltyKickEngineParamsSchema,
  penaltyKickManifest,
  resolvePenaltyKickSkin,
  type PenaltyKickEngineParams,
  type PenaltyKickSkinConfig,
} from "./manifest.js";
export {
  resolvePenaltyBackdropMode,
  type PenaltyBackdropMode,
} from "./renderer.js";
export {
  DEFAULT_GOAL_BOUNDS,
  createPenaltyKickSimulation,
  isCornerGoalX,
  type BallPhase,
  type PenaltyGoalBounds,
  type PenaltyKickConfig,
  type PenaltyKickEvent,
  type PenaltyKickSimulation,
  type PenaltyKickSnapshot,
  type PenaltyKickStatus,
  type PenaltyPopup,
  type PenaltySpark,
  type ShotLane,
} from "./simulation.js";
