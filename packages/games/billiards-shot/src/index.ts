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
  billiardsShotManifest,
  resolveBilliardsShotSkin,
  type BilliardsShotSkinConfig,
} from "./manifest.js";
import { renderBilliardsShot } from "./renderer.js";
import {
  aimBilliardsCue,
  createBilliardsShotState,
  destroyBilliardsShot,
  shootBilliardsCue,
  shootBilliardsTowardNearest,
  startBilliardsShot,
  stepBilliardsShot,
} from "./simulation.js";

export const billiardsShotModule: GameModule = {
  manifest: billiardsShotManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const audio = new AudioController({ muted: context.muted });
    const particles = new ParticleSystem({ maxParticles: 120 });
    const durationSec = context.snapshot.rules.gameDurationSec ?? 30;
    const state = createBilliardsShotState(durationSec);
    let skin: BilliardsShotSkinConfig = resolveBilliardsShotSkin(
      context.snapshot.skin,
    );
    let destroyed = false;
    let paused = false;
    let pointerDownId: number | null = null;

    const render = (): void => {
      if (stage.ctx && !destroyed) {
        stage.applyTransform();
        renderBilliardsShot(
          stage.ctx,
          state,
          skin,
          spriteBank.get("ball"),
          particles,
        );
      }
    };

    const spriteBank = new SkinSpriteBank({
      timeoutMs: 4000,
      onUpdate: () => {
        if (!destroyed) render();
      },
    });

    const stage = createCanvasStage({
      container: context.container,
      logicalWidth: 750,
      logicalHeight: 900,
      maxDpr: 2,
      fit: "contain",
      ariaLabel: billiardsShotManifest.name,
      onResize: () => {
        render();
      },
      onPointerDown: (pt, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        void audio.unlock();
        pointerDownId = e.pointerId;
        try {
          stage.canvas.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic PointerEvents without active capture pointerId
        }
        aimBilliardsCue(state, pt.x, pt.y);
        render();
      },
      onPointerMove: (pt, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
        if (!state.aiming) return;
        aimBilliardsCue(state, pt.x, pt.y);
      },
      onPointerUp: (pt, e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (pointerDownId !== null && e.pointerId !== pointerDownId) return;
        pointerDownId = null;
        if (!state.aiming) return;
        aimBilliardsCue(state, pt.x, pt.y);
        if (shootBilliardsCue(state)) {
          audio.play("tick");
        }
      },
      onPointerCancel: (_pt, e) => {
        if (pointerDownId === null || e.pointerId === pointerDownId) {
          pointerDownId = null;
          state.aiming = false;
        }
      },
      onKeyDown: (e) => {
        if (destroyed || paused || state.phase !== "playing") return;
        if (e.code === "Space") {
          e.preventDefault();
          void audio.unlock();
          if (shootBilliardsTowardNearest(state)) {
            audio.play("tick");
          }
        }
      },
    });
    stage.canvas.style.cursor = "crosshair";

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
        particles.update(dt);
        const res = stepBilliardsShot(state, dt);
        for (const pt of res.burstPoints) {
          particles.burst({
            x: pt.x,
            y: pt.y,
            count: pt.major ? 24 : 14,
            colors: [pt.color, skin.accentColor, "#FFFFFF"],
            gravity: 0,
            drag: 0.94,
            shapes: pt.major ? ["star", "circle"] : ["circle", "rect"],
          });
        }
        if (res.pocketedCount > 0) audio.play("catch");
        else if (res.scratched) audio.play("bomb");
        else if (res.collided) audio.play("tick");
        emitScore(res.scoreDelta);
        emitProgress();
        if (res.ended && !destroyed) {
          audio.play("win");
          context.emit({
            kind: "finish",
            score: state.score,
            durationMs: Math.round(state.elapsedSec * 1000),
          });
          loop.pause();
        }
      },
      render,
    });

    void spriteBank.sync({ ball: skin.ballImage });
    render();

    return {
      start(): void {
        if (destroyed) return;
        paused = false;
        pointerDownId = null;
        particles.clear();
        startBilliardsShot(state);
        lastProgressBucket = -1;
        emitProgress();
        context.emit({ kind: "score", score: 0, delta: 0, combo: 0 });
        if (loop.getState() === "idle") loop.start();
        else loop.resume();
        render();
      },
      pause(): void {
        paused = true;
        pointerDownId = null;
        state.aiming = false;
        loop.pause();
      },
      resume(): void {
        paused = false;
        if (state.phase === "playing") loop.resume();
      },
      reset(): void {
        pointerDownId = null;
        particles.clear();
        startBilliardsShot(state);
        state.phase = "idle";
        loop.pause();
        render();
      },
      setMuted(m: boolean): void {
        audio.setMuted(m);
      },
      applySkin(next: Readonly<Record<string, string>>): void {
        skin = resolveBilliardsShotSkin(next);
        void spriteBank.sync({ ball: skin.ballImage });
        render();
      },
      dispatch(_cmd: ShellCommand): void {},
      destroy(): void {
        if (destroyed) return;
        destroyed = true;
        loop.destroy();
        particles.clear();
        spriteBank.dispose();
        destroyBilliardsShot(state);
        stage.destroy();
        void audio.dispose();
      },
    };
  },
};

export {
  DEFAULT_BILLIARDS_SHOT_SKIN,
  billiardsShotEngineParamsSchema,
  engineParamsSchema,
  billiardsShotManifest,
  resolveBilliardsShotSkin,
  type BilliardsShotEngineParams,
  type BilliardsShotSkinConfig,
} from "./manifest.js";
export {
  BILLIARDS_POCKETS,
  aimBilliardsCue,
  createBilliardsShotState,
  destroyBilliardsShot,
  isBilliardsTableSettled,
  shootBilliardsCue,
  shootBilliardsTowardNearest,
  startBilliardsShot,
  stepBilliardsShot,
  type BilliardsBall,
  type BilliardsBurstPoint,
  type BilliardsPocket,
  type BilliardsShotState,
  type BilliardsStepResult,
} from "./simulation.js";
