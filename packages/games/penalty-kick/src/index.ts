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

const BLOCKED_INPUT_TAGS: ReadonlySet<string> = new Set([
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

function collectPenaltyImages(
  skin: PenaltyKickSkinConfig,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.ballImage) out.ballImage = skin.ballImage;
  if (skin.keeperImage) out.keeperImage = skin.keeperImage;
  return out;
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
    const particles = new ParticleSystem({ maxParticles: 160 });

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
    let pointerDownId: number | null = null;
    let swipeStart: { readonly x: number; readonly y: number } | null = null;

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

    const handleSimEvents = (events: readonly PenaltyKickEvent[]): void => {
      for (const ev of events) {
        if (destroyed) return;
        if (ev.kind === "goal") {
          audio.play(ev.corner || ev.offWoodwork ? "win" : "catch");
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: ev.corner ? 24 : 16,
            colors: ev.corner
              ? [skin.accentColor, skin.goalAccent, "#FFFFFF"]
              : [skin.themePrimary, skin.accentColor, "#FFFFFF"],
            speedMin: 100,
            speedMax: ev.corner ? 320 : 240,
            gravity: 400,
            drag: 0.95,
            shapes: ev.corner ? ["star", "circle"] : ["circle", "rect"],
          });
          context.emit({
            kind: "score",
            score: ev.score,
            delta: ev.appliedDelta,
            combo: ev.combo,
          });
        } else if (ev.kind === "saved") {
          audio.play("lose");
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 14,
            colors: ["#94A3B8", "#FCA5A5", "#FFFFFF"],
            speedMin: 80,
            speedMax: 230,
            gravity: 440,
            drag: 0.94,
            shapes: ["circle", "rect"],
          });
          context.emit({
            kind: "score",
            score: ev.score,
            delta: 0,
            combo: 0,
          });
        } else if (ev.kind === "post") {
          audio.play("lose");
          particles.burst({
            x: ev.x,
            y: ev.y,
            count: 16,
            colors: ["#FDBA74", skin.accentColor, "#FFFFFF"],
            speedMin: 90,
            speedMax: 260,
            gravity: 460,
            drag: 0.94,
            shapes: ["star", "rect"],
          });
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
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (destroyed) return;
        if (!shouldAcceptPenaltyInput(sim.getSnapshot().status, paused)) return;
        void audio.unlock();
        pointerDownId = event.pointerId;
        swipeStart = pt;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
      },
      onPointerUp: (pt, event) => {
        if (destroyed || !swipeStart) return;
        if (pointerDownId !== null && event.pointerId !== pointerDownId) return;
        const start = swipeStart;
        swipeStart = null;
        pointerDownId = null;
        if (!shouldAcceptPenaltyInput(sim.getSnapshot().status, paused)) return;
        const dx = pt.x - start.x;
        const dy = pt.y - start.y;
        if (dy < -36) {
          // Flick up shoots in flick direction with swipe-derived power & curl
          const aimX = 375 + dx * 1.45;
          const power = Math.min(1.25, Math.max(0.85, Math.abs(dy) / 180));
          const spin = Math.min(0.85, Math.max(-0.85, dx / 220));
          if (sim.shoot(aimX, 298, { power, spin })) audio.play("tick");
        } else {
          // Direct tap shoots toward tapped goal zone
          if (sim.shoot(pt.x, pt.y <= 470 ? pt.y : 310)) {
            audio.play("tick");
          }
        }
      },
      onPointerCancel: (_pt, event) => {
        if (pointerDownId === null || event.pointerId === pointerDownId) {
          swipeStart = null;
          pointerDownId = null;
        }
      },
      onKeyDown: (event) => {
        if (destroyed) return;
        if (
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
          if (sim.shootLane("left")) audio.play("tick");
        } else if (event.code === "KeyD" || event.code === "ArrowRight") {
          event.preventDefault();
          void audio.unlock();
          if (sim.shootLane("right")) audio.play("tick");
        } else if (event.code === "KeyS" || event.code === "Space") {
          event.preventDefault();
          void audio.unlock();
          if (sim.shootLane("center")) audio.play("tick");
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        if (destroyed || paused) return;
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

    void spriteBank.sync(collectPenaltyImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        swipeStart = null;
        pointerDownId = null;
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
        if (destroyed) return;
        paused = true;
        swipeStart = null;
        pointerDownId = null;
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
        pointerDownId = null;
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
        skin = resolvePenaltyKickSkin(nextSkin);
        void spriteBank.sync(collectPenaltyImages(skin));
        renderFrame();
      },
      dispatch(_command: ShellCommand): void {
        // Score mode
      },
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        swipeStart = null;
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
  DEFAULT_PENALTY_KICK_SKIN,
  engineParamsSchema,
  penaltyKickEngineParamsSchema,
  penaltyKickManifest,
  resolvePenaltyKickSkin,
  type PenaltyKickEngineParams,
  type PenaltyKickSkinConfig,
} from "./manifest.js";
export {
  renderPenaltyKickCanvas,
  resolvePenaltyBackdropMode,
  type PenaltyBackdropMode,
  type PenaltyKickRenderArgs,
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
  type PenaltyShotOptions,
  type ShotLane,
  type WoodworkPart,
} from "./simulation.js";
