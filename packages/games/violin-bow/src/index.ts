import {
  AudioController,
  FixedTimestepLoop,
  ParticleSystem,
  SkinSpriteBank,
  createCanvasStage,
  type WebAudioContextLike,
} from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  resolveViolinBowSkin,
  violinBowManifest,
  type ViolinBowSkinConfig,
} from "./manifest.js";
import { renderViolinBow } from "./renderer.js";
import {
  VIOLIN_LANE_CENTERS,
  VIOLIN_STRING_FREQS_HZ,
  createViolinBowState,
  mapLogicalXToViolinLane,
  pressViolinLane,
  releaseAllViolinLanes,
  releaseViolinLane,
  startViolinBow,
  stepViolinBow,
  type ViolinLaneIndex,
} from "./simulation.js";

const KEY_TO_LANE: Readonly<Record<string, ViolinLaneIndex>> = {
  KeyD: 0,
  Digit1: 0,
  KeyF: 1,
  Digit2: 1,
  KeyJ: 2,
  Digit3: 2,
  KeyK: 3,
  Digit4: 3,
};

function createSafeHarmonicSynth(initialMuted: boolean) {
  let muted = initialMuted;
  let disposed = false;
  let ctx: WebAudioContextLike | null = null;

  const ensureCtx = (): WebAudioContextLike | null => {
    if (disposed) return null;
    if (ctx) return ctx;
    try {
      if (typeof globalThis.AudioContext === "function") {
        ctx = new globalThis.AudioContext() as unknown as WebAudioContextLike;
      }
    } catch {
      ctx = null;
    }
    return ctx;
  };

  return {
    setMuted(m: boolean): void {
      muted = m;
    },
    playStringChime(lane: ViolinLaneIndex, perfect: boolean): void {
      if (muted || disposed) return;
      const audioCtx = ensureCtx();
      if (!audioCtx) return;
      try {
        if (audioCtx.state === "suspended") {
          void audioCtx.resume().catch(() => {});
        }
        const baseFreq = VIOLIN_STRING_FREQS_HZ[lane];
        const t0 = audioCtx.currentTime;
        const dur = perfect ? 0.24 : 0.16;

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(baseFreq, t0);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * (perfect ? 1.005 : 1), t0 + dur);
        gain.gain.setValueAtTime(perfect ? 0.16 : 0.11, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + dur);

        if (perfect) {
          const overtone = audioCtx.createOscillator();
          const overGain = audioCtx.createGain();
          overtone.type = "sine";
          overtone.frequency.setValueAtTime(baseFreq * 2, t0);
          overGain.gain.setValueAtTime(0.08, t0);
          overGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          overtone.connect(overGain);
          overGain.connect(audioCtx.destination);
          overtone.start(t0);
          overtone.stop(t0 + dur);
        }
      } catch {
        // Ignore unavailable audio environments safely.
      }
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      const current = ctx;
      ctx = null;
      if (current) {
        void current.close().catch(() => {});
      }
    },
  };
}

export const violinBowModule: GameModule = {
  manifest: violinBowManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const win = doc.defaultView;
    const audio = new AudioController({ muted: context.muted });
    const synth = createSafeHarmonicSynth(context.muted);
    const particles = new ParticleSystem({ maxParticles: 180 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 35;
    const state = createViolinBowState(durationSec);
    let skin: ViolinBowSkinConfig = resolveViolinBowSkin(context.snapshot.skin);
    let destroyed = false;
    let paused = false;

    const activePointers = new Map<number, ViolinLaneIndex>();
    const activeKeys = new Set<ViolinLaneIndex>();

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderViolinBow(stage.ctx, state, skin, spriteBank.get("prop"), particles);
      }
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const isLaneStillHeld = (lane: ViolinLaneIndex): boolean => {
      if (activeKeys.has(lane)) return true;
      for (const l of activePointers.values()) {
        if (l === lane) return true;
      }
      return false;
    };

    const releaseAllInputs = (): void => {
      activePointers.clear();
      activeKeys.clear();
      releaseAllViolinLanes(state);
    };

    const triggerLanePress = (lane: ViolinLaneIndex): void => {
      const prevCombo = state.combo;
      const res = pressViolinLane(state, lane);
      const lx = VIOLIN_LANE_CENTERS[lane];

      if (res.judge === "perfect") {
        synth.playStringChime(lane, true);
        audio.play("catch");
        particles.burst({
          x: lx,
          y: state.bridgeY,
          count: 22,
          colors: [skin.accentColor, skin.themePrimary, "#FFFFFF"],
          gravity: 130,
          drag: 0.94,
          shapes: ["star", "circle"],
        });
      } else if (res.judge === "good") {
        synth.playStringChime(lane, false);
        audio.play("tick");
        particles.burst({
          x: lx,
          y: state.bridgeY,
          count: 11,
          colors: ["#38BDF8", skin.accentColor],
          gravity: 160,
          drag: 0.95,
          shapes: ["circle"],
        });
      } else {
        audio.play("bomb");
      }

      if ((res.scoreDelta !== 0 || state.combo !== prevCombo) && !destroyed) {
        context.emit({
          kind: "score",
          score: state.score,
          delta: res.scoreDelta,
          combo: state.combo,
        });
      }
      render();
    };

    const onWindowBlur = (): void => {
      if (destroyed) return;
      releaseAllInputs();
    };

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: violinBowManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, ev) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        try {
          stage.canvas.setPointerCapture?.(ev.pointerId);
        } catch {
          // Synthetic events or unsupported environments
        }
        const lane = mapLogicalXToViolinLane(pt.x);
        activePointers.set(ev.pointerId, lane);
        triggerLanePress(lane);
      },
      onPointerUp: (_pt, ev) => {
        if (destroyed) return;
        const lane = activePointers.get(ev.pointerId);
        if (lane !== undefined) {
          activePointers.delete(ev.pointerId);
          if (!isLaneStillHeld(lane)) {
            releaseViolinLane(state, lane);
          }
        }
      },
      onPointerCancel: (_pt, ev) => {
        if (destroyed) return;
        const lane = activePointers.get(ev.pointerId);
        if (lane !== undefined) {
          activePointers.delete(ev.pointerId);
          if (!isLaneStillHeld(lane)) {
            releaseViolinLane(state, lane);
          }
        } else {
          releaseAllInputs();
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing" || e.repeat) return;
        const lane = KEY_TO_LANE[e.code];
        if (lane !== undefined) {
          e.preventDefault();
          void audio.unlock();
          activeKeys.add(lane);
          triggerLanePress(lane);
        }
      },
      onKeyUp: (e) => {
        if (destroyed) return;
        const lane = KEY_TO_LANE[e.code];
        if (lane !== undefined) {
          activeKeys.delete(lane);
          if (!isLaneStillHeld(lane)) {
            releaseViolinLane(state, lane);
          }
        }
      },
    });
    stage.canvas.style.cursor = "pointer";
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
        const prevCombo = state.combo;
        const res = stepViolinBow(state, dt);

        for (const lane of res.sustainCompletedLanes) {
          synth.playStringChime(lane, true);
          particles.burst({
            x: VIOLIN_LANE_CENTERS[lane],
            y: state.bridgeY,
            count: 16,
            colors: [skin.accentColor, "#FFFFFF", skin.themePrimary],
            gravity: 110,
            drag: 0.94,
            shapes: ["star"],
          });
        }

        if ((res.sustainScoreDelta !== 0 || state.combo !== prevCombo) && !destroyed) {
          context.emit({
            kind: "score",
            score: state.score,
            delta: res.sustainScoreDelta,
            combo: state.combo,
          });
        }
        emitProgress();
        if (res.ended && !destroyed) {
          releaseAllInputs();
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
            metrics: {
              perfectCount: state.perfectCount,
              goodCount: state.goodCount,
              sustainCount: state.sustainCount,
              maxCombo: state.maxCombo,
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
        releaseAllInputs();
        particles.clear();
        startViolinBow(state);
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
        releaseAllInputs();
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
        releaseAllInputs();
        particles.clear();
        startViolinBow(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        if (destroyed) return;
        audio.setMuted(m);
        synth.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        if (destroyed) return;
        skin = resolveViolinBowSkin(next);
        void spriteBank.sync({ prop: skin.propImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        releaseAllInputs();
        win?.removeEventListener("blur", onWindowBlur);
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        stage.destroy();
        synth.dispose();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_VIOLIN_BOW_SKIN,
  violinBowEngineParamsSchema,
  engineParamsSchema,
  violinBowManifest,
  resolveViolinBowSkin,
  type ViolinBowEngineParams,
  type ViolinBowSkinConfig,
} from "./manifest.js";
export {
  VIOLIN_BRIDGE_Y,
  VIOLIN_GOOD_POINTS,
  VIOLIN_GOOD_WINDOW,
  VIOLIN_LANE_CENTERS,
  VIOLIN_LANE_KEYS,
  VIOLIN_PERFECT_POINTS,
  VIOLIN_PERFECT_WINDOW,
  VIOLIN_STRING_FREQS_HZ,
  VIOLIN_STRING_NAMES,
  VIOLIN_SUSTAIN_BONUS,
  createViolinBowState,
  getViolinComboMultiplier,
  mapLogicalXToViolinLane,
  pressViolinLane,
  releaseAllViolinLanes,
  releaseViolinLane,
  spawnViolinNote,
  startViolinBow,
  stepViolinBow,
  type ViolinBowState,
  type ViolinJudgeKind,
  type ViolinLaneIndex,
  type ViolinNote,
  type ViolinRipple,
  type ViolinStepResult,
  type ViolinStrikeResult,
} from "./simulation.js";
