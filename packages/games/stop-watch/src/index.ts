import { AudioController } from "@h5-games/canvas-kit";
import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  bindSkinCssVars,
  createScoreTimer,
  type DomScoreTimer,
} from "@h5-games/dom-kit";
import {
  stopWatchManifest,
  resolveStopWatchSkin,
  type StopWatchSkinConfig,
} from "./manifest.js";

const TARGETS_MS = [2000, 3000, 4000] as const;

export class StopWatchController {
  targetMs = 3000;
  currentMs = 0;
  msg = "卡点急停在 3.00 秒";
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly onSfx?: (kind: "catch" | "tick") => void,
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 50,
      progressEmitIntervalMs: 200,
      onEmit,
      onTick: (_snap, deltaMs) => {
        if (deltaMs > 0) {
          this.currentMs = (this.currentMs + deltaMs) % 5000;
        }
        this.onUi?.();
      },
    });
  }

  get score(): number {
    return this.timer.getSnapshot().score;
  }

  get combo(): number {
    return this.timer.getSnapshot().combo;
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  get phase(): "idle" | "playing" | "paused" | "ended" {
    return this.timer.getSnapshot().phase;
  }

  start(): void {
    this.currentMs = 0;
    this.targetMs = 3000;
    this.msg = "卡点急停在 3.00 秒！";
    this.timer.start();
    this.onUi?.();
  }

  hit(): number {
    if (this.phase !== "playing") {
      return 0;
    }
    const diff = Math.abs(this.currentMs - this.targetMs);
    const rawGain = diff <= 180 ? 35 : diff <= 450 ? 22 : 12;
    const nextCombo = diff <= 450 ? this.combo + 1 : 0;
    const gain = this.timer.addScore(rawGain, nextCombo);
    this.msg = `偏差 ${diff}ms · +${gain}分`;
    this.currentMs = 0;
    this.targetMs =
      TARGETS_MS[Math.floor(this.score / 12) % TARGETS_MS.length] ?? 3000;
    this.onSfx?.(diff <= 450 ? "catch" : "tick");
    this.onUi?.();
    return gain;
  }

  tick(ms: number): void {
    this.timer.tick(ms);
  }

  pause(): void {
    this.timer.pause();
  }

  resume(): void {
    this.timer.resume();
  }

  reset(): void {
    this.currentMs = 0;
    this.targetMs = 3000;
    this.msg = "卡点急停在 3.00 秒";
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

export const stopWatchModule: GameModule = {
  manifest: stopWatchManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: StopWatchSkinConfig = resolveStopWatchSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:16px;";
    const target = doc.createElement("div");
    target.style.cssText = "font-size:15px;font-weight:800;";
    const dial = doc.createElement("div");
    dial.style.cssText =
      "width:220px;height:220px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:46px;font-weight:900;font-variant-numeric:tabular-nums;";
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.textContent = "急停卡点!";
    btn.style.cssText =
      "width:220px;height:54px;border:none;border-radius:999px;color:#0f172a;font-size:19px;font-weight:900;cursor:pointer;";
    btn.addEventListener("click", () => {
      void audio.unlock();
      ctrl.hit();
    });

    const applyVisualSkin = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      target.style.color = skin.accentColor;
      dial.style.border = `6px solid ${skin.themePrimary}`;
      dial.style.background = `${skin.themeBgBottom}dd`;
      dial.style.color = skin.accentColor;
      btn.style.background = `linear-gradient(135deg,${skin.accentColor},${skin.themePrimary})`;
    };

    const sync = (): void => {
      applyVisualSkin();
      target.textContent = `${ctrl.msg} (目标 ${(ctrl.targetMs / 1000).toFixed(2)}s)`;
      dial.textContent = (ctrl.currentMs / 1000).toFixed(2);
    };

    const ctrl = new StopWatchController(
      ctx.snapshot.rules.gameDurationSec ?? 30,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    root.appendChild(target);
    root.appendChild(dial);
    root.appendChild(btn);
    ctx.container.textContent = "";
    ctx.container.appendChild(root);
    sync();

    return {
      start: () => {
        void audio.unlock();
        audio.play("tick");
        ctrl.start();
      },
      pause: () => ctrl.pause(),
      resume: () => ctrl.resume(),
      reset: () => ctrl.reset(),
      setMuted: (muted: boolean) => {
        audio.setMuted(muted);
      },
      applySkin: (nextSkin: Readonly<Record<string, string>>) => {
        skin = resolveStopWatchSkin(nextSkin);
        applyVisualSkin();
      },
      dispatch: (_c: ShellCommand) => {},
      destroy: () => {
        ctrl.stop();
        void audio.dispose();
        if (root.parentElement === ctx.container) {
          ctx.container.removeChild(root);
        }
      },
    };
  },
};

export {
  DEFAULT_STOP_WATCH_SKIN,
  stopWatchEngineParamsSchema,
  engineParamsSchema,
  stopWatchManifest,
  resolveStopWatchSkin,
} from "./manifest.js";
