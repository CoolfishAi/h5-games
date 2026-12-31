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
  fruitSliceEngineParamsSchema,
  fruitSliceManifest,
  resolveFruitSliceSkin,
  type FruitSliceSkinConfig,
} from "./manifest.js";
import {
  renderFruitSliceCanvas,
  resolveFruitSliceBackdropMode,
} from "./renderer.js";
import {
  createFruitSliceSimulation,
  type FruitSliceEvent,
  type FruitSliceStatus,
} from "./simulation.js";

export function shouldAssignFruitSliceRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptFruitSliceInput(
  status: FruitSliceStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) return false;
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) return false;
    const rawTag = Reflect.get(target, "tagName");
    const tag = typeof rawTag === "string" ? rawTag.toUpperCase() : "";
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      tag === "BUTTON" ||
      tag === "A"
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

export const fruitSliceModule: GameModule = {
  manifest: fruitSliceManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignFruitSliceRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = fruitSliceEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createFruitSliceSimulation({
      logicalWidth: fruitSliceManifest.logicalWidth,
      logicalHeight: fruitSliceManifest.logicalHeight,
      durationSec,
      ...(params.fruitPoints !== undefined
        ? { fruitPoints: params.fruitPoints }
        : {}),
      ...(params.bonusPoints !== undefined
        ? { bonusPoints: params.bonusPoints }
        : {}),
      ...(params.bombPenalty !== undefined
        ? { bombPenalty: params.bombPenalty }
        : {}),
      ...(params.spawnIntervalMs !== undefined
        ? { spawnIntervalMs: params.spawnIntervalMs }
        : {}),
    });

    let skin: FruitSliceSkinConfig = resolveFruitSliceSkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let slicing = false;
    let activePointerId: number | null = null;
    let lastLogicalX = 0;
    let lastLogicalY = 0;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderFruitSliceCanvas({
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

    const syncSkinSprites = (targetSkin: FruitSliceSkinConfig): void => {
      void spriteBank.sync({
        fruitImage: targetSkin.fruitImage,
        bonusFruitImage: targetSkin.bonusFruitImage,
        bombImage: targetSkin.bombImage,
      });
    };

    const handleSimEvents = (events: readonly FruitSliceEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "sliced") {
          const isMulti = ev.multiCount >= 2;
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: isMulti ? Math.min(34, 16 + ev.multiCount * 6) : 16,
            colors: isMulti
              ? [skin.accentColor, skin.themePrimary, "#F43F5E", "#FDE047", "#FFFFFF"]
              : [skin.themePrimary, "#F43F5E", "#FB7185", skin.accentColor, "#FFFFFF"],
            speedMin: isMulti ? 130 : 100,
            speedMax: isMulti ? 380 : 310,
            sizeMin: 5,
            sizeMax: isMulti ? 12 : 10,
            lifeMin: 0.35,
            lifeMax: 0.8,
            gravity: 540,
            drag: 0.96,
            shapes: isMulti || ev.points >= 20 ? ["circle", "star"] : ["circle", "rect"],
          });
          audio.play(isMulti ? "win" : "catch");
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "bomb_hit") {
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 28,
            colors: ["#EF4444", "#F97316", "#FACC15", "#FFFFFF"],
            speedMin: 160,
            speedMax: 440,
            sizeMin: 4,
            sizeMax: 12,
            lifeMin: 0.3,
            lifeMax: 0.75,
            gravity: 360,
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
      logicalWidth: fruitSliceManifest.logicalWidth,
      logicalHeight: fruitSliceManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: fruitSliceManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (!shouldAcceptFruitSliceInput(sim.getSnapshot().status, paused)) {
          return;
        }
        void audio.unlock();
        activePointerId = event.pointerId;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        slicing = true;
        lastLogicalX = pt.x;
        lastLogicalY = pt.y;
        handleSimEvents(sim.sliceSegment(pt.x - 16, pt.y, pt.x + 16, pt.y));
      },
      onPointerMove: (pt, event) => {
        if (!slicing) return;
        if (activePointerId !== null && event.pointerId !== activePointerId) {
          return;
        }
        if (!shouldAcceptFruitSliceInput(sim.getSnapshot().status, paused)) {
          slicing = false;
          activePointerId = null;
          return;
        }
        handleSimEvents(sim.sliceSegment(lastLogicalX, lastLogicalY, pt.x, pt.y));
        lastLogicalX = pt.x;
        lastLogicalY = pt.y;
      },
      onPointerUp: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          slicing = false;
          activePointerId = null;
        }
      },
      onPointerCancel: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          slicing = false;
          activePointerId = null;
        }
      },
      onKeyDown: (event) => {
        if (event.code === "Space") {
          if (
            shouldAcceptFruitSliceInput(
              sim.getSnapshot().status,
              paused,
              event.target,
            )
          ) {
            event.preventDefault();
            void audio.unlock();
            handleSimEvents(sim.quickSlash());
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
        if (sim.getSnapshot().status !== "running") {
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
        slicing = false;
        activePointerId = null;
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
        slicing = false;
        activePointerId = null;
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
        paused = false;
        slicing = false;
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
        skin = resolveFruitSliceSkin(nextSkin);
        syncSkinSprites(skin);
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        slicing = false;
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
  DEFAULT_FRUIT_SLICE_SKIN,
  engineParamsSchema,
  fruitSliceEngineParamsSchema,
  fruitSliceManifest,
  resolveFruitSliceSkin,
  type FruitSliceEngineParams,
  type FruitSliceSkinConfig,
} from "./manifest.js";
export {
  resolveFruitSliceBackdropMode,
  type FruitSliceBackdropMode,
} from "./renderer.js";
export {
  createFruitSliceSimulation,
  segmentIntersectsCircle,
  type FruitSliceConfig,
  type FruitSliceEvent,
  type FruitSliceSimulation,
  type FruitSliceSnapshot,
  type FruitSliceStatus,
  type FruitTarget,
  type FruitTargetKind,
} from "./simulation.js";
