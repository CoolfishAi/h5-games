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
  potteryWheelManifest,
  resolvePotteryWheelSkin,
  type PotteryWheelSkinConfig,
} from "./manifest.js";
import { renderPotteryWheel } from "./renderer.js";
import {
  POTTERY_BAND_YS,
  POTTERY_CENTER_X,
  cancelPotteryDrag,
  createPotteryWheelState,
  hitTestPotteryButton,
  isPointInClayZone,
  mapLogicalYToPotteryBand,
  movePotteryBandSelection,
  nudgeActivePotteryBand,
  sculptPotteryBand,
  startPotteryWheel,
  stepPotteryWheel,
  type PotteryButtonAction,
  type PotterySculptResult,
} from "./simulation.js";

const NUDGE_STEP = 16;

export const potteryWheelModule: GameModule = {
  manifest: potteryWheelManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 160 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 35;
    const state = createPotteryWheelState(durationSec);
    let skin: PotteryWheelSkinConfig = resolvePotteryWheelSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderPotteryWheel(stage.ctx, state, skin, spriteBank.get("prop"), particles);
      }
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const handleSculptResult = (res: PotterySculptResult, burstY?: number): void => {
      if (res.fired) {
        audio.play("catch");
        particles.burst({
          x: POTTERY_CENTER_X,
          y: 430,
          count: 34,
          colors: [skin.accentColor, skin.themePrimary, "#FFFFFF", "#4ADE80"],
          gravity: 110,
          drag: 0.94,
          shapes: ["star", "circle"],
        });
        if (!destroyed) {
          context.emit({
            kind: "score",
            score: state.score,
            delta: res.scoreDelta,
            combo: state.combo,
          });
        }
      } else if (res.changed) {
        particles.burst({
          x: POTTERY_CENTER_X + state.radii[state.activeBand],
          y: burstY ?? POTTERY_BAND_YS[state.activeBand],
          count: 3,
          colors: [skin.accentColor, "#E2E8F0"],
          gravity: 160,
          drag: 0.92,
          shapes: ["circle"],
        });
      }
      render();
    };

    const triggerButton = (action: PotteryButtonAction): void => {
      if (action === "up") {
        movePotteryBandSelection(state, -1);
        audio.play("tick");
        render();
      } else if (action === "down") {
        movePotteryBandSelection(state, 1);
        audio.play("tick");
        render();
      } else if (action === "narrow") {
        audio.play("tick");
        handleSculptResult(nudgeActivePotteryBand(state, -NUDGE_STEP));
      } else if (action === "widen") {
        audio.play("tick");
        handleSculptResult(nudgeActivePotteryBand(state, NUDGE_STEP));
      }
    };

    const onWindowBlur = (): void => {
      if (destroyed) return;
      cancelPotteryDrag(state);
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: potteryWheelManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, ev) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        const btn = hitTestPotteryButton(pt.x, pt.y);
        if (btn) {
          triggerButton(btn);
          return;
        }
        if (isPointInClayZone(pt.x, pt.y)) {
          try {
            stage.canvas.setPointerCapture?.(ev.pointerId);
          } catch {
            // Synthetic events or unsupported environments
          }
          state.isDragging = true;
          state.activePointerId = ev.pointerId;
          const band = mapLogicalYToPotteryBand(pt.y);
          const desiredR = Math.abs(pt.x - POTTERY_CENTER_X);
          handleSculptResult(sculptPotteryBand(state, band, desiredR), POTTERY_BAND_YS[band]);
        }
      },
      onPointerMove: (pt, ev) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (!state.isDragging) return;
        if (state.activePointerId !== null && ev.pointerId !== state.activePointerId) return;
        const band = mapLogicalYToPotteryBand(pt.y);
        const desiredR = Math.abs(pt.x - POTTERY_CENTER_X);
        handleSculptResult(sculptPotteryBand(state, band, desiredR), POTTERY_BAND_YS[band]);
      },
      onPointerUp: (_pt, ev) => {
        if (destroyed) return;
        if (state.activePointerId === null || ev.pointerId === state.activePointerId) {
          cancelPotteryDrag(state);
        }
      },
      onPointerCancel: () => {
        if (destroyed) return;
        cancelPotteryDrag(state);
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (e.code === "ArrowUp" || e.code === "KeyW") {
          e.preventDefault();
          void audio.unlock();
          triggerButton("up");
        } else if (e.code === "ArrowDown" || e.code === "KeyS") {
          e.preventDefault();
          void audio.unlock();
          triggerButton("down");
        } else if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "Minus") {
          e.preventDefault();
          void audio.unlock();
          triggerButton("narrow");
        } else if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "Equal") {
          e.preventDefault();
          void audio.unlock();
          triggerButton("widen");
        }
      },
    });
    stage.canvas.style.cursor = "grab";
    win?.addEventListener("blur", onWindowBlur);

    let lastProgressBucket = -1;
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

    const loop = new FixedTimestepLoop({
      update: (dt) => {
        if (destroyed) return;
        particles.update(dt);
        const res = stepPotteryWheel(state, dt);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
            metrics: {
              vasesFired: state.vasesFired,
              combo: state.combo,
            },
          });
          loop.pause();
        }
      },
      render,
    });

    void spriteBank.sync({ prop: skin.propImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        particles.clear();
        startPotteryWheel(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        if (destroyed) return;
        paused = true;
        cancelPotteryDrag(state);
        loop.pause();
      },
      resume(): void {
        if (destroyed) return;
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        if (destroyed) return;
        paused = false;
        particles.clear();
        startPotteryWheel(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolvePotteryWheelSkin(next);
        void spriteBank.sync({ prop: skin.propImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        cancelPotteryDrag(state);
        win?.removeEventListener("blur", onWindowBlur);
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
  DEFAULT_POTTERY_WHEEL_SKIN,
  potteryWheelEngineParamsSchema,
  engineParamsSchema,
  potteryWheelManifest,
  resolvePotteryWheelSkin,
  type PotteryWheelEngineParams,
  type PotteryWheelSkinConfig,
} from "./manifest.js";
export {
  INITIAL_CLAY_RADII,
  POTTERY_BAND_YS,
  POTTERY_BASE_POINTS,
  POTTERY_BUTTONS,
  POTTERY_CENTER_X,
  POTTERY_COMBO_STEP,
  POTTERY_MAX_COMBO_BONUS,
  POTTERY_MAX_RADIUS,
  POTTERY_MIN_RADIUS,
  POTTERY_RING_TOLERANCE,
  POTTERY_SHAPES,
  POTTERY_TARGET_ACCURACY,
  cancelPotteryDrag,
  computePotteryAccuracy,
  createPotteryWheelState,
  getCurrentPotteryShape,
  hitTestPotteryButton,
  isPointInClayZone,
  mapLogicalYToPotteryBand,
  movePotteryBandSelection,
  nudgeActivePotteryBand,
  sculptPotteryBand,
  startPotteryWheel,
  stepPotteryWheel,
  type PotteryBandIndex,
  type PotteryButtonAction,
  type PotteryButtonRect,
  type PotterySculptResult,
  type PotteryShapeTemplate,
  type PotteryStepResult,
  type PotteryWheelState,
} from "./simulation.js";
