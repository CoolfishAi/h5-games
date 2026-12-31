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
  basketballShotEngineParamsSchema,
  basketballShotManifest,
  resolveBasketballShotSkin,
  type BasketballShotSkinConfig,
} from "./manifest.js";
import {
  renderBasketballShotCanvas,
  resolveBasketballBackdropMode,
} from "./renderer.js";
import {
  createBasketballShotSimulation,
  type BasketballShotStatus,
} from "./simulation.js";

const BLOCKED_INPUT_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

export function shouldAssignBasketballRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptBasketballInput(
  status: BasketballShotStatus,
  paused: boolean,
  target?: unknown,
): boolean {
  if (status !== "running" || paused) return false;
  if (target && typeof target === "object") {
    if (Reflect.get(target, "isContentEditable") === true) return false;
    const rawTag = Reflect.get(target, "tagName");
    if (
      typeof rawTag === "string" &&
      BLOCKED_INPUT_TAGS.has(rawTag.toUpperCase())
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

function collectBasketballImages(
  skin: BasketballShotSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.ballImage) out.ballImage = skin.ballImage;
  return out;
}

export const basketballShotModule: GameModule = {
  manifest: basketballShotManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignBasketballRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 140 });

    const durationSec = context.snapshot.rules.gameDurationSec ?? 25;
    const parsedParams = basketballShotEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createBasketballShotSimulation({
      logicalWidth: basketballShotManifest.logicalWidth,
      logicalHeight: basketballShotManifest.logicalHeight,
      durationSec,
      ...(params.swishPoints !== undefined
        ? { swishPoints: params.swishPoints }
        : {}),
      ...(params.bankPoints !== undefined
        ? { bankPoints: params.bankPoints }
        : {}),
      ...(params.hoopMoveSpeed !== undefined
        ? { hoopMoveSpeed: params.hoopMoveSpeed }
        : {}),
    });

    let skin: BasketballShotSkinConfig = resolveBasketballShotSkin(
      context.snapshot.skin,
    );
    let paused = false;
    let destroyed = false;
    let lastProgressEmitSec = -1;
    let dragging = false;
    let pointerDownId: number | null = null;
    let dragStartX = 0;
    let dragStartY = 0;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderBasketballShotCanvas({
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

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: basketballShotManifest.logicalWidth,
      logicalHeight: basketballShotManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: basketballShotManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (destroyed) return;
        if (!shouldAcceptBasketballInput(sim.getSnapshot().status, paused)) {
          return;
        }
        void audio.unlock();
        dragging = true;
        pointerDownId = event.pointerId;
        dragStartX = pt.x;
        dragStartY = pt.y;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
      },
      onPointerMove: (pt, event) => {
        if (destroyed || !dragging) return;
        if (pointerDownId !== null && event.pointerId !== pointerDownId) return;
        const dy = pt.y - dragStartY;
        if (dy < -12) {
          sim.setDragAim((pt.x - dragStartX) * 1.45);
        } else {
          sim.setDragAim(null);
        }
      },
      onPointerUp: (pt, event) => {
        if (destroyed || !dragging) return;
        if (pointerDownId !== null && event.pointerId !== pointerDownId) return;
        dragging = false;
        pointerDownId = null;
        sim.setDragAim(null);
        if (!shouldAcceptBasketballInput(sim.getSnapshot().status, paused)) {
          return;
        }
        const dy = pt.y - dragStartY;
        if (dy <= -28) {
          if (sim.shoot((pt.x - dragStartX) * 1.45, 1)) {
            audio.play("tick");
          }
        } else {
          if (sim.quickShoot()) {
            audio.play("tick");
          }
        }
      },
      onPointerCancel: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          dragging = false;
          pointerDownId = null;
          sim.setDragAim(null);
        }
      },
      onKeyDown: (event) => {
        if (destroyed) return;
        if (event.code === "Space" || event.code === "ArrowUp") {
          if (
            shouldAcceptBasketballInput(
              sim.getSnapshot().status,
              paused,
              event.target,
            )
          ) {
            event.preventDefault();
            void audio.unlock();
            if (sim.quickShoot()) {
              audio.play("tick");
            }
          }
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const events = sim.step(dt * 1000);
        for (const ev of events) {
          if (destroyed) return;
          if (ev.kind === "scored") {
            const isSwish = ev.shotKind === "swish";
            audio.play(isSwish ? "win" : "catch");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: isSwish ? 26 : 16,
              colors: isSwish
                ? [skin.accentColor, skin.hoopAccent, "#FFFFFF"]
                : [skin.themePrimary, skin.accentColor, "#FFFFFF"],
              speedMin: isSwish ? 110 : 80,
              speedMax: isSwish ? 320 : 240,
              gravity: 420,
              drag: 0.95,
              shapes: isSwish ? ["star", "circle"] : ["circle", "rect"],
            });
            context.emit({
              kind: "score",
              score: ev.score,
              delta: ev.appliedDelta,
              combo: ev.combo,
            });
          } else if (ev.kind === "missed") {
            audio.play("lose");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 10,
              colors: ["#FCA5A5", skin.hoopAccent, "#FFFFFF"],
              speedMin: 70,
              speedMax: 210,
              gravity: 480,
              drag: 0.94,
              shapes: ["circle", "rect"],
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

    void spriteBank.sync(collectBasketballImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        dragging = false;
        pointerDownId = null;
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
        sim.setDragAim(null);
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
        skin = resolveBasketballShotSkin(nextSkin);
        void spriteBank.sync(collectBasketballImages(skin));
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
  DEFAULT_BASKETBALL_SHOT_SKIN,
  basketballShotEngineParamsSchema,
  basketballShotManifest,
  engineParamsSchema,
  resolveBasketballShotSkin,
  type BasketballShotEngineParams,
  type BasketballShotSkinConfig,
} from "./manifest.js";
export {
  resolveBasketballBackdropMode,
  type BasketballBackdropMode,
} from "./renderer.js";
export {
  createBasketballShotSimulation,
  type BasketballShotConfig,
  type BasketballShotEvent,
  type BasketballShotSimulation,
  type BasketballShotSnapshot,
  type BasketballShotStatus,
  type ShotKind,
  type ShotPhase,
} from "./simulation.js";
