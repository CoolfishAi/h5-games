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
  simonBeatsManifest,
  resolveSimonBeatsSkin,
  type SimonBeatsSkinConfig,
} from "./manifest.js";

export class SimonBeatsController {
  seq: number[] = [];
  inputIdx = 0;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly onSfx?: (kind: "catch" | "lose") => void,
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      onEmit,
      onTick: () => this.onUi?.(),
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

  get phase(): "idle" | "playing" | "ended" {
    const p = this.timer.getSnapshot().phase;
    return p === "paused" ? "playing" : p;
  }

  start(): void {
    this.seq = [0, 2];
    this.inputIdx = 0;
    this.timer.start();
    this.onUi?.();
  }

  press(idx: number): boolean {
    if (this.phase !== "playing") {
      return false;
    }
    if (this.seq[this.inputIdx] === idx) {
      this.inputIdx += 1;
      const nextCombo = this.combo + 1;
      this.timer.addScore(15 + Math.min(10, (nextCombo - 1) * 2), nextCombo);
      this.onSfx?.("catch");
      if (this.inputIdx >= this.seq.length) {
        this.inputIdx = 0;
        this.seq.push((this.seq.length * 3 + idx + 1) % 4);
        if (this.seq.length > 6) {
          this.seq = [idx, (idx + 1) % 4, (idx + 3) % 4];
        }
      }
      this.onUi?.();
      return true;
    }
    this.timer.resetCombo();
    this.inputIdx = 0;
    this.onSfx?.("lose");
    this.onUi?.();
    return false;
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
    this.seq = [];
    this.inputIdx = 0;
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

const LABELS = ["红灯", "蓝灯", "黄灯", "绿灯"] as const;

export const simonBeatsModule: GameModule = {
  manifest: simonBeatsManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: SimonBeatsSkinConfig = resolveSimonBeatsSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:12px;";
    const hint = doc.createElement("div");
    hint.style.cssText =
      "padding:6px 14px;border-radius:999px;font-size:12px;font-weight:700;";
    const grid = doc.createElement("div");
    grid.style.cssText =
      "display:grid;grid-template-columns:1fr 1fr;gap:12px;width:280px;";

    const btns = LABELS.map((label, i) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText =
        "height:120px;border-radius:22px;color:#fff;font-size:18px;font-weight:900;cursor:pointer;transition:transform 0.14s ease,opacity 0.14s ease;";
      b.addEventListener("click", () => {
        void audio.unlock();
        ctrl.press(i);
      });
      grid.appendChild(b);
      return b;
    });

    const applyVisualSkin = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      hint.style.background = `${skin.themeBgBottom}cc`;
      hint.style.border = `1px solid ${skin.accentColor}`;
      hint.style.color = skin.accentColor;
      const pads = [skin.themePrimary, skin.accentColor, "#FACC15", "#34D399"];
      btns.forEach((b, i) => {
        b.style.background = pads[i] ?? skin.themePrimary;
        b.style.border = `3px solid ${skin.accentColor}88`;
      });
    };

    const sync = (): void => {
      applyVisualSkin();
      const next = ctrl.seq[ctrl.inputIdx];
      hint.textContent =
        ctrl.seq.length > 0
          ? `请点击：${ctrl.seq
              .map((s, idx) =>
                idx === ctrl.inputIdx ? `【${LABELS[s]}】` : LABELS[s],
              )
              .join(" → ")}`
          : "点击开始挑战，按亮灯顺序跟拍";
      btns.forEach((b, i) => {
        b.style.opacity = i === next ? "1" : "0.62";
        b.style.transform = i === next ? "scale(1.04)" : "scale(1)";
      });
    };

    const ctrl = new SimonBeatsController(
      ctx.snapshot.rules.gameDurationSec ?? 35,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    root.appendChild(hint);
    root.appendChild(grid);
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
        skin = resolveSimonBeatsSkin(nextSkin);
        sync();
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
  DEFAULT_SIMON_BEATS_SKIN,
  simonBeatsEngineParamsSchema,
  engineParamsSchema,
  simonBeatsManifest,
  resolveSimonBeatsSkin,
} from "./manifest.js";
