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
  golfPuttEngineParamsSchema,
  golfPuttManifest,
  resolveGolfPuttSkin,
  type GolfPuttSkinConfig,
} from "./manifest.js";
import { renderGolfPutt } from "./renderer.js";
import {
  GOLF_LOGICAL_HEIGHT,
  GOLF_LOGICAL_WIDTH,
  cancelGolfAimDrag,
  createGolfPuttState,
  destroyGolfPuttState,
  puttBall,
  releaseGolfAimDrag,
  resetGolfPutt,
  setGolfAimDrag,
  startGolfPutt,
  stepGolfPutt,
} from "./simulation.js";

function collectGolfImages(skin: GolfPuttSkinConfig): Record<string, string> {
  const out: Record<string, string> = {};
  if (skin.bgImage) out.bgImage = skin.bgImage;
  return out;
}

export const golfPuttModule: GameModule = {
  manifest: golfPuttManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const computedPos =
      win?.getComputedStyle?.(context.container).position ||
      context.container.style.position;
    if (!computedPos || computedPos === "static") {
      context.container.style.position = "relative";
    }

    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createGolfPuttState(durationSec);
    let skin: GolfPuttSkinConfig = resolveGolfPuttSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;
    let clockSec = 0;
    let lastProgressBucket = -1;

    let dragging = false;
    let activePointerId: number | null = null;
    let dragStartX = 0;
    let dragStartY = 0;

    const renderFrame = (): void => {
      if (!stage.ctx || destroyed) return;
      stage.applyTransform();
      renderGolfPutt(stage.ctx, state, skin, {
        particles,
        images: spriteBank.getAll(),
        clockSec,
      });
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) renderFrame();
      },
    });

    const emitScore = (delta: number): void => {
      if (delta !== 0 && !destroyed) {
        context.emit({
          kind: "score",
          score: state.score,
          delta,
          combo: state.combo,
        });
      }
    };

    const emitProgress = (): void => {
      if (destroyed) return;
      const totalMs = Math.max(1, Math.round(state.durationSec * 1000));
      const elapsedMs = Math.min(totalMs, Math.round(state.elapsedSec * 1000));
      const bucket = Math.floor(elapsedMs / 100);
      if (bucket === lastProgressBucket && elapsedMs < totalMs) return;
      lastProgressBucket = bucket;
      context.emit({
        kind: "progress",
        remainingMs: Math.max(0, totalMs - elapsedMs),
        elapsedMs,
        progress: Math.min(1, elapsedMs / totalMs),
      });
    };

    const resetDragState = (): void => {
      dragging = false;
      activePointerId = null;
      cancelGolfAimDrag(state);
    };

    const onWindowBlur = (): void => {
      if (!destroyed && dragging) {
        resetDragState();
      }
    };
    win?.addEventListener("blur", onWindowBlur);

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: GOLF_LOGICAL_WIDTH,
      logicalHeight: GOLF_LOGICAL_HEIGHT,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: golfPuttManifest.name,
      onResize: () => {
        renderFrame();
      },
      onPointerDown: (pt, event) => {
        if (destroyed || paused || state.phase !== "playing" || state.moving) {
          return;
        }
        void audio.unlock();
        dragging = true;
        activePointerId = event.pointerId;
        dragStartX = pt.x;
        dragStartY = pt.y;
        try {
          stage.canvas.setPointerCapture?.(event.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
      },
      onPointerMove: (pt, event) => {
        if (destroyed || paused || !dragging) return;
        if (activePointerId !== null && event.pointerId !== activePointerId) {
          return;
        }
        setGolfAimDrag(state, dragStartX, dragStartY, pt.x, pt.y);
      },
      onPointerUp: (pt, event) => {
        if (destroyed || !dragging) return;
        if (activePointerId !== null && event.pointerId !== activePointerId) {
          return;
        }
        const dragDist = Math.hypot(pt.x - dragStartX, pt.y - dragStartY);
        const hadAim = state.aim !== null;
        dragging = false;
        activePointerId = null;
        if (paused || state.phase !== "playing") {
          cancelGolfAimDrag(state);
          return;
        }
        const launched =
          hadAim && dragDist >= 18
            ? releaseGolfAimDrag(state)
            : puttBall(state, pt.x, pt.y);
        cancelGolfAimDrag(state);
        if (launched) {
          audio.play("tick");
        }
      },
      onPointerCancel: (_pt, event) => {
        if (activePointerId === null || event.pointerId === activePointerId) {
          resetDragState();
        }
      },
      onKeyDown: (event) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (event.code === "Space") {
          event.preventDefault();
          void audio.unlock();
          if (puttBall(state, state.holeX, state.holeY)) {
            audio.play("tick");
          }
        }
      },
    });
    stage.canvas.style.cursor = "pointer";

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        clockSec += dt;
        particles.update(dt);
        const res = stepGolfPutt(state, dt);

        for (const ev of res.events) {
          if (destroyed) return;
          if (ev.kind === "bumperHit") {
            audio.play("catch");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: Math.max(8, Math.round(14 * ev.intensity)),
              colors: [skin.accentColor, "#FEF08A", "#FFFFFF"],
              speedMin: 80,
              speedMax: 240,
              gravity: 160,
              drag: 0.94,
              shapes: ["circle", "star"],
            });
          } else if (ev.kind === "wallHit") {
            audio.play("tick");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: 7,
              colors: [skin.accentColor, "#BBF7D0", "#FFFFFF"],
              speedMin: 55,
              speedMax: 165,
              gravity: 120,
              drag: 0.92,
              shapes: ["circle"],
            });
          } else if (ev.kind === "holeIn") {
            audio.play("win");
            particles.burst({
              x: ev.x,
              y: ev.y,
              count: ev.bankShot ? 36 : 26,
              colors: [
                skin.accentColor,
                skin.themePrimary,
                "#38BDF8",
                "#FFFFFF",
              ],
              speedMin: 110,
              speedMax: 340,
              gravity: 340,
              drag: 0.96,
              shapes: ["star", "rect", "circle"],
            });
          }
        }

        emitScore(res.scoreDelta);
        emitProgress();

        if (res.ended && !destroyed) {
          resetDragState();
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
            metrics: {
              holesSunk: state.holesSunk,
              bankShots: state.bankShots,
              maxCombo: state.maxCombo,
              strokes: state.strokes,
            },
          });
          loop.pause();
        }
      },
      render: renderFrame,
    });

    void spriteBank.sync(collectGolfImages(skin));
    renderFrame();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        resetDragState();
        particles.clear();
        void audio.unlock();
        startGolfPutt(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") {
          loop.start();
        } else {
          loop.resume();
        }
        renderFrame();
      },
      pause(): void {
        if (destroyed) return;
        paused = true;
        resetDragState();
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        if (state.phase === "playing") {
          loop.resume();
        }
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        resetDragState();
        particles.clear();
        resetGolfPutt(state);
        loop.pause();
        renderFrame();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveGolfPuttSkin(next);
        void spriteBank.sync(collectGolfImages(skin));
        renderFrame();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        resetDragState();
        win?.removeEventListener("blur", onWindowBlur);
        loop.destroy();
        particles.clear();
        spriteBank.clear();
        spriteBank.dispose();
        destroyGolfPuttState(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_GOLF_PUTT_SKIN,
  engineParamsSchema,
  golfPuttEngineParamsSchema,
  golfPuttManifest,
  resolveGolfPuttSkin,
  type GolfPuttEngineParams,
  type GolfPuttSkinConfig,
} from "./manifest.js";
export {
  BALL_RADIUS,
  CUP_CAPTURE_RADIUS,
  CUP_RADIUS,
  GREEN_BOTTOM,
  GREEN_LEFT,
  GREEN_RIGHT,
  GREEN_TOP,
  TEE_X,
  TEE_Y,
  cancelGolfAimDrag,
  createGolfPuttState,
  destroyGolfPuttState,
  puttBall,
  releaseGolfAimDrag,
  resetGolfPutt,
  setGolfAimDrag,
  startGolfPutt,
  stepGolfPutt,
  type GolfAimGuide,
  type GolfBumper,
  type GolfDeflector,
  type GolfPopup,
  type GolfPuttState,
  type GolfPuttStepEvent,
  type GolfPuttStepResult,
} from "./simulation.js";
