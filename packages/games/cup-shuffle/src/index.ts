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
  cupShuffleManifest,
  resolveCupShuffleSkin,
  type CupShuffleSkinConfig,
} from "./manifest.js";

export class CupShuffleController {
  ballIdx = 1;
  msg = "金球躲在几号杯下？";
  private rng = 71;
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

  private next(): number {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return this.rng % 3;
  }

  start(): void {
    this.ballIdx = this.next();
    this.msg = "提示：上轮闪烁后请猜（1~3号杯）";
    this.timer.start();
    this.onUi?.();
  }

  pick(idx: number): boolean {
    if (this.phase !== "playing") {
      return false;
    }
    const hit = idx === this.ballIdx;
    if (hit) {
      const nextCombo = this.combo + 1;
      const gain = this.timer.addScore(
        25 + Math.min(15, (nextCombo - 1) * 5),
        nextCombo,
      );
      this.msg = `猜中啦！+${gain}分`;
      this.onSfx?.("catch");
    } else {
      const gain = this.timer.addScore(5, 0);
      this.msg = `差一点！金球在 ${this.ballIdx + 1} 号杯 (+${gain})`;
      this.onSfx?.("lose");
    }
    this.ballIdx = this.next();
    this.onUi?.();
    return hit;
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
    this.msg = "金球躲在几号杯下？";
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

export const cupShuffleModule: GameModule = {
  manifest: cupShuffleManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: CupShuffleSkinConfig = resolveCupShuffleSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:14px;";
    const hint = doc.createElement("div");
    hint.style.cssText =
      "padding:8px 16px;border-radius:999px;font-size:13px;font-weight:700;";
    const row = doc.createElement("div");
    row.style.cssText = "display:flex;gap:14px;align-items:flex-end;";

    const cups: HTMLButtonElement[] = [];
    for (const i of [0, 1, 2]) {
      const b = doc.createElement("button");
      b.type = "button";
      b.style.cssText =
        "width:92px;height:132px;border-radius:20px 20px 10px 10px;color:#fffbeb;font-weight:900;font-size:18px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;transition:transform 0.15s ease;";
      const img = doc.createElement("img");
      img.src = "/assets/nano-banana/prop-golden-cup.png";
      img.alt = "金杯";
      img.style.cssText =
        "width:64px;height:64px;object-fit:contain;pointer-events:none;";
      img.onerror = () => {
        img.style.display = "none";
      };
      const lbl = doc.createElement("span");
      lbl.textContent = `${i + 1}号杯`;
      b.appendChild(img);
      b.appendChild(lbl);
      b.addEventListener("click", () => {
        void audio.unlock();
        ctrl.pick(i);
      });
      cups.push(b);
      row.appendChild(b);
    }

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
      for (const b of cups) {
        b.style.border = `2px solid ${skin.accentColor}`;
        b.style.background = `linear-gradient(160deg, ${skin.themePrimary}, ${skin.themeBgTop})`;
      }
    };

    const sync = (): void => {
      hint.textContent = ctrl.msg;
      applyVisualSkin();
    };

    const ctrl = new CupShuffleController(
      ctx.snapshot.rules.gameDurationSec ?? 30,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    root.appendChild(hint);
    root.appendChild(row);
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
        skin = resolveCupShuffleSkin(nextSkin);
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
  DEFAULT_CUP_SHUFFLE_SKIN,
  cupShuffleEngineParamsSchema,
  engineParamsSchema,
  cupShuffleManifest,
  resolveCupShuffleSkin,
} from "./manifest.js";
