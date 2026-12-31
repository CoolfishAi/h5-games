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
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  pinballDropEngineParamsSchema,
  pinballDropManifest,
  resolvePinballDropSkin,
  type PinballDropSkinConfig,
} from "./manifest.js";
import {
  renderPinballDropCanvas,
  resolvePinballBackdropMode,
} from "./renderer.js";
import {
  createPinballDropSimulation,
  type PinballDropPhase,
} from "./simulation.js";

export function shouldAssignPinballRelativePosition(
  computedPosition: string | undefined,
): boolean {
  return !computedPosition || computedPosition === "static";
}

export function shouldAcceptPinballLaunchTrigger(
  phase: PinballDropPhase,
  paused: boolean,
  target?: unknown,
): boolean {
  if (paused || (phase !== "idle" && phase !== "revealed")) {
    return false;
  }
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

export const pinballDropModule: GameModule = {
  manifest: pinballDropManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPosition =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (shouldAssignPinballRelativePosition(computedPosition)) {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 110 });
    const parsedParams = pinballDropEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success ? parsedParams.data : {};
    const sim = createPinballDropSimulation({
      prizes: context.snapshot.prizes.map((p) => ({
        prizeId: p.prizeId,
        label: p.name,
        isMiss: p.kind === "none",
      })),
      ...(params.dropDurationMs !== undefined
        ? { dropDurationMs: params.dropDurationMs }
        : {}),
      ...(params.pegRows !== undefined ? { pegRows: params.pegRows } : {}),
      logicalWidth: pinballDropManifest.logicalWidth,
      logicalHeight: pinballDropManifest.logicalHeight,
    });

    let skin: PinballDropSkinConfig = resolvePinballDropSkin(
      context.snapshot.skin,
    );
    let pendingPrizeId: PrizeId | null = null;
    let paused = false;
    let destroyed = false;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderPinballDropCanvas({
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

    const triggerLaunch = (target?: unknown): void => {
      const snap = sim.getSnapshot();
      if (!shouldAcceptPinballLaunchTrigger(snap.phase, paused, target)) {
        return;
      }
      if (!sim.requestLaunch()) return;
      void audio.unlock();
      audio.play("tick");
      context.emit({ kind: "draw_request", source: "wheel_spin" });
      renderFrame();
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: pinballDropManifest.logicalWidth,
      logicalHeight: pinballDropManifest.logicalHeight,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: pinballDropManifest.name,
      onResize: () => {
        renderFrame();
      },
      onKeyDown: (event) => {
        if (event.code === "Space" || event.code === "Enter") {
          const snap = sim.getSnapshot();
          if (
            shouldAcceptPinballLaunchTrigger(snap.phase, paused, event.target)
          ) {
            event.preventDefault();
            triggerLaunch(event.target);
          }
        }
      },
    });
    stage.canvas.style.position = "absolute";
    stage.canvas.style.inset = "0";
    stage.canvas.style.touchAction = "manipulation";
    stage.canvas.style.cursor = "pointer";

    const handleClick = (): void => {
      triggerLaunch();
    };
    stage.canvas.addEventListener("click", handleClick);

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        particles.update(dt);
        const events = sim.step(dt * 1000);
        for (const ev of events) {
          if (destroyed) return;
          if (ev.kind === "peg_hit") {
            audio.play("tick");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 8,
              colors: [skin.pegColor, skin.accentColor, "#FFFFFF"],
              gravity: 240,
              drag: 0.94,
              shapes: ["circle", "star"],
            });
          } else {
            const snap = sim.getSnapshot();
            particles.burst({
              x: snap.ballX,
              y: snap.ballY,
              count: snap.outcome === "win" ? 26 : 12,
              colors:
                snap.outcome === "win"
                  ? [skin.accentColor, "#FEF08A", "#FFFFFF"]
                  : [skin.themePrimary, "#C4B5FD"],
              gravity: 220,
              drag: 0.95,
              shapes: snap.outcome === "win" ? ["star", "circle"] : ["circle"],
            });
            audio.play(snap.outcome === "win" ? "win" : "tick");
            context.emit({ kind: "reveal_complete", prizeId: pendingPrizeId });
          }
        }
      },
      render: renderFrame,
    });

    void spriteBank.sync({ ballImage: skin.ballImage });
    loop.start();
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        sim.setPaused(false);
        if (loop.getState() === "paused") {
          loop.resume();
        } else if (loop.getState() === "idle") {
          loop.start();
        }
        triggerLaunch();
      },
      pause(): void {
        paused = true;
        sim.setPaused(true);
        loop.pause();
      },
      resume(): void {
        paused = false;
        sim.setPaused(false);
        if (loop.getState() === "paused") {
          loop.resume();
        }
      },
      reset(): void {
        paused = false;
        particles.clear();
        sim.reset();
        renderFrame();
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolvePinballDropSkin(nextSkin);
        void spriteBank.sync({ ballImage: skin.ballImage });
        renderFrame();
      },
      dispatch(command: ShellCommand): void {
        if (destroyed) return;
        if (command.kind === "reveal_draw") {
          if (!sim.beginDrop(command.prizeId, command.outcome.kind)) {
            return;
          }
          pendingPrizeId = command.prizeId;
          if (!paused) {
            void audio.unlock();
            if (loop.getState() === "paused") {
              loop.resume();
            } else if (loop.getState() === "idle") {
              loop.start();
            }
          }
          renderFrame();
        }
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        stage.canvas.removeEventListener("click", handleClick);
        stage.destroy();
        sim.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_PINBALL_DROP_SKIN,
  engineParamsSchema,
  pinballDropEngineParamsSchema,
  pinballDropManifest,
  resolvePinballDropSkin,
  type PinballDropEngineParams,
  type PinballDropSkinConfig,
} from "./manifest.js";
export {
  resolvePinballBackdropMode,
  type PinballBackdropMode,
} from "./renderer.js";
export {
  createPinballDropSimulation,
  type PinballDropPhase,
  type PinballDropSimConfig,
  type PinballDropSimulation,
  type PinballDropSnapshot,
  type PinballPeg,
  type PinballPocket,
  type PinballPrizeSlot,
  type PinballStepEvent,
} from "./simulation.js";
