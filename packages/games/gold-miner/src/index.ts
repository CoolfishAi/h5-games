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
  goldMinerEngineParamsSchema,
  goldMinerManifest,
  resolveGoldMinerSkin,
  type GoldMinerSkinConfig,
} from "./manifest.js";
import {
  renderGoldMinerCanvas,
  resolveGoldMinerBackdropMode,
} from "./renderer.js";
import {
  createGoldMinerSimulation,
  type GoldMinerEvent,
  type GoldMinerStatus,
} from "./simulation.js";

const IGNORED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignGoldMinerRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptGoldMinerInput(
  status: GoldMinerStatus,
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

export const goldMinerModule: GameModule = {
  manifest: goldMinerManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignGoldMinerRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const parsedParams = goldMinerEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createGoldMinerSimulation({
      logicalWidth: goldMinerManifest.logicalWidth,
      logicalHeight: goldMinerManifest.logicalHeight,
      durationSec,
      ...(params.goldPoints !== undefined
        ? { goldPoints: params.goldPoints }
        : {}),
      ...(params.diamondPoints !== undefined
        ? { diamondPoints: params.diamondPoints }
        : {}),
      ...(params.hazardPenalty !== undefined
        ? { hazardPenalty: params.hazardPenalty }
        : {}),
      ...(params.swingSpeed !== undefined
        ? { swingSpeed: params.swingSpeed }
        : {}),
    });

    let skin: GoldMinerSkinConfig = resolveGoldMinerSkin(context.snapshot.skin);
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderGoldMinerCanvas({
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

    const syncSkinSprites = (targetSkin: GoldMinerSkinConfig): void => {
      void spriteBank.sync({
        hookImage: targetSkin.hookImage,
        goldImage: targetSkin.goldImage,
        diamondImage: targetSkin.diamondImage,
        hazardImage: targetSkin.hazardImage,
      });
    };

    const handleEvents = (events: readonly GoldMinerEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        switch (ev.kind) {
          case "hook_launch": {
            const snap = sim.getSnapshot();
            particles.burst({
              x: snap.hookX,
              y: snap.hookY,
              count: 6,
              colors: [skin.accentColor, "#FEF3C7", "#FFFFFF"],
              speedMin: 60,
              speedMax: 150,
              sizeMin: 3,
              sizeMax: 6,
              lifeMin: 0.16,
              lifeMax: 0.34,
              gravity: 180,
              drag: 0.94,
              shapes: ["circle"],
            });
            audio.play("tick");
            break;
          }
          case "ore_collected": {
            const snap = sim.getSnapshot();
            const isDiamond = ev.oreKind === "diamond";
            particles.burst({
              x: snap.pivotX,
              y: snap.pivotY + 64,
              count: isDiamond ? 24 : 18,
              colors: isDiamond
                ? ["#38BDF8", "#E0F2FE", skin.accentColor, "#FFFFFF"]
                : [skin.accentColor, skin.themePrimary, "#FEF08A", "#FFFFFF"],
              speedMin: isDiamond ? 120 : 100,
              speedMax: isDiamond ? 350 : 300,
              sizeMin: 5,
              sizeMax: isDiamond ? 12 : 10,
              lifeMin: 0.32,
              lifeMax: 0.72,
              gravity: isDiamond ? 360 : 420,
              drag: 0.95,
              shapes: isDiamond ? ["star", "circle"] : ["star", "rect", "circle"],
            });
            audio.play(isDiamond ? "win" : "catch");
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
            break;
          }
          case "hazard_hit": {
            const snap = sim.getSnapshot();
            particles.burst({
              x: snap.pivotX,
              y: snap.pivotY + 64,
              count: 28,
              colors: ["#EF4444", "#F97316", "#FACC15", "#FFFFFF"],
              speedMin: 150,
              speedMax: 420,
              sizeMin: 5,
              sizeMax: 12,
              lifeMin: 0.3,
              lifeMax: 0.75,
              gravity: 340,
              drag: 0.93,
              shapes: ["star", "rect", "circle"],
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

    const triggerLaunch = (target?: unknown): void => {
      if (
        destroyed ||
        !shouldAcceptGoldMinerInput(sim.getSnapshot().status, paused, target)
      ) {
        return;
      }
      void audio.unlock();
      handleEvents(sim.launchHook());
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: goldMinerManifest.logicalWidth,
      logicalHeight: goldMinerManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: goldMinerManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (_pt, event) => {
        triggerLaunch(event.target);
      },
      onKeyDown: (event) => {
        if (
          event.code === "Space" &&
          !destroyed &&
          shouldAcceptGoldMinerInput(
            sim.getSnapshot().status,
            paused,
            event.target,
          )
        ) {
          event.preventDefault();
          triggerLaunch(event.target);
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const prevGrabbedId = sim.getSnapshot().grabbedItem?.id ?? null;
        const events = sim.step(dt * 1000);
        const nextSnap = sim.getSnapshot();
        if (prevGrabbedId === null && nextSnap.grabbedItem !== null) {
          const item = nextSnap.grabbedItem;
          particles.burst({
            x: item.x,
            y: item.y,
            count: 10,
            colors:
              item.kind === "hazard"
                ? ["#F97316", "#EF4444", "#FACC15"]
                : item.kind === "diamond"
                  ? ["#38BDF8", "#E0F2FE", "#FFFFFF"]
                  : [skin.accentColor, skin.themePrimary, "#FFFFFF"],
            speedMin: 80,
            speedMax: 230,
            sizeMin: 4,
            sizeMax: 8,
            lifeMin: 0.22,
            lifeMax: 0.48,
            gravity: 280,
            drag: 0.94,
            shapes: ["star", "circle"],
          });
        }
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
        skin = resolveGoldMinerSkin(nextSkin);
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
  DEFAULT_GOLD_MINER_SKIN,
  engineParamsSchema,
  goldMinerEngineParamsSchema,
  goldMinerManifest,
  resolveGoldMinerSkin,
  type GoldMinerEngineParams,
  type GoldMinerSkinConfig,
} from "./manifest.js";
export {
  resolveGoldMinerBackdropMode,
  type GoldMinerBackdropMode,
} from "./renderer.js";
export {
  createGoldMinerSimulation,
  type GoldMinerConfig,
  type GoldMinerEvent,
  type GoldMinerSimulation,
  type GoldMinerSnapshot,
  type GoldMinerStatus,
  type HookState,
  type OreItem,
  type OreKind,
} from "./simulation.js";
