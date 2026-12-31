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
  knifeHitEngineParamsSchema,
  knifeHitManifest,
  resolveKnifeHitSkin,
  type KnifeHitSkinConfig,
} from "./manifest.js";
import {
  renderKnifeHitCanvas,
  resolveKnifeBackdropMode,
} from "./renderer.js";
import {
  createKnifeHitSimulation,
  type KnifeHitEvent,
  type KnifeHitStatus,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignKnifeRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptKnifeInput(
  status: KnifeHitStatus,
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

export const knifeHitModule: GameModule = {
  manifest: knifeHitManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignKnifeRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = knifeHitEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createKnifeHitSimulation({
      logicalWidth: knifeHitManifest.logicalWidth,
      logicalHeight: knifeHitManifest.logicalHeight,
      durationSec,
      ...(params.stickPoints !== undefined
        ? { stickPoints: params.stickPoints }
        : {}),
      ...(params.applePoints !== undefined
        ? { applePoints: params.applePoints }
        : {}),
      ...(params.clearBonus !== undefined
        ? { clearBonus: params.clearBonus }
        : {}),
      ...(params.spinSpeed !== undefined ? { spinSpeed: params.spinSpeed } : {}),
    });

    let skin: KnifeHitSkinConfig = resolveKnifeHitSkin(context.snapshot.skin);
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderKnifeHitCanvas({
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

    const syncSkinSprites = (targetSkin: KnifeHitSkinConfig): void => {
      void spriteBank.sync({
        knifeImage: targetSkin.knifeImage,
        appleImage: targetSkin.appleImage,
      });
    };

    const handleSimEvents = (events: readonly KnifeHitEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        switch (ev.kind) {
          case "stick": {
            const snap = sim.getSnapshot();
            const impactX = snap.wheelX;
            const impactY = snap.wheelY + snap.wheelRadius + 14;
            if (ev.stageCleared) {
              particles.burst({
                x: snap.wheelX,
                y: snap.wheelY,
                count: 28,
                colors: [
                  skin.accentColor,
                  skin.wheelAccent,
                  skin.themePrimary,
                  "#FFFFFF",
                ],
                speedMin: 140,
                speedMax: 400,
                sizeMin: 5,
                sizeMax: 13,
                lifeMin: 0.35,
                lifeMax: 0.78,
                gravity: 320,
                drag: 0.94,
                shapes: ["star", "circle", "rect"],
              });
            } else if (ev.appleSliced) {
              particles.burst({
                x: impactX,
                y: impactY,
                count: 20,
                colors: ["#EF4444", "#22C55E", skin.accentColor, "#FFFFFF"],
                speedMin: 110,
                speedMax: 320,
                sizeMin: 5,
                sizeMax: 11,
                lifeMin: 0.28,
                lifeMax: 0.65,
                gravity: 420,
                drag: 0.95,
                shapes: ["circle", "star"],
              });
            } else {
              particles.burst({
                x: impactX,
                y: impactY,
                count: 12,
                colors: [
                  skin.wheelAccent,
                  skin.accentColor,
                  "#E2E8F0",
                  "#FFFFFF",
                ],
                speedMin: 90,
                speedMax: 250,
                sizeMin: 4,
                sizeMax: 9,
                lifeMin: 0.22,
                lifeMax: 0.48,
                gravity: 340,
                drag: 0.95,
                shapes: ["rect", "circle"],
              });
            }
            audio.play(ev.stageCleared || ev.appleSliced ? "win" : "catch");
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
            break;
          }
          case "bounce": {
            const snap = sim.getSnapshot();
            particles.burst({
              x: snap.wheelX,
              y: snap.wheelY + snap.wheelRadius + 18,
              count: 18,
              colors: ["#EF4444", "#F97316", "#FACC15", "#FFFFFF"],
              speedMin: 130,
              speedMax: 340,
              sizeMin: 4,
              sizeMax: 10,
              lifeMin: 0.25,
              lifeMax: 0.6,
              gravity: 380,
              drag: 0.93,
              shapes: ["star", "rect"],
            });
            audio.play("bomb");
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

    const triggerThrow = (target?: unknown): void => {
      if (
        destroyed ||
        !shouldAcceptKnifeInput(sim.getSnapshot().status, paused, target)
      ) {
        return;
      }
      void audio.unlock();
      if (sim.throwKnife()) {
        audio.play("tick");
      }
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: knifeHitManifest.logicalWidth,
      logicalHeight: knifeHitManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: knifeHitManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (_pt, event) => {
        triggerThrow(event.target);
      },
      onKeyDown: (event) => {
        if (
          event.code === "Space" &&
          !destroyed &&
          shouldAcceptKnifeInput(sim.getSnapshot().status, paused, event.target)
        ) {
          event.preventDefault();
          triggerThrow(event.target);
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
        skin = resolveKnifeHitSkin(nextSkin);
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
  DEFAULT_KNIFE_HIT_SKIN,
  engineParamsSchema,
  knifeHitEngineParamsSchema,
  knifeHitManifest,
  resolveKnifeHitSkin,
  type KnifeHitEngineParams,
  type KnifeHitSkinConfig,
} from "./manifest.js";
export {
  resolveKnifeBackdropMode,
  type KnifeBackdropMode,
} from "./renderer.js";
export {
  createKnifeHitSimulation,
  normalizeAngle,
  shortestAngleDiff,
  type KnifeHitConfig,
  type KnifeHitEvent,
  type KnifeHitSimulation,
  type KnifeHitSnapshot,
  type KnifeHitStatus,
} from "./simulation.js";
