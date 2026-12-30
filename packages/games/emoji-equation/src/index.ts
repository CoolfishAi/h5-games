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
  emojiEquationManifest,
  resolveEmojiEquationSkin,
  type EmojiEquationSkinConfig,
} from "./manifest.js";

const QUESTIONS = [
  { q: "🍎 + 🍎 = 10，🍎 = ?", opts: [4, 5, 6, 8], ans: 5 },
  { q: "⭐ × 3 = 18，⭐ = ?", opts: [5, 6, 7, 9], ans: 6 },
  { q: "💎 + 💎 + 💎 = 24，💎 = ?", opts: [6, 7, 8, 9], ans: 8 },
  { q: "🎁 × 2 + 4 = 20，🎁 = ?", opts: [7, 8, 9, 10], ans: 8 },
  { q: "🍀 + 🍀 = 14，🍀 = ?", opts: [6, 7, 8, 9], ans: 7 },
] as const;

export class EmojiEquationController {
  idx = 0;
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

  cur() {
    return QUESTIONS[this.idx % QUESTIONS.length]!;
  }

  start(): void {
    this.idx = 0;
    this.timer.start();
    this.onUi?.();
  }

  answer(val: number): boolean {
    if (this.phase !== "playing") {
      return false;
    }
    const ok = val === this.cur().ans;
    if (ok) {
      const nextCombo = this.combo + 1;
      this.timer.addScore(20 + Math.min(10, (nextCombo - 1) * 5), nextCombo);
      this.onSfx?.("catch");
    } else {
      this.timer.resetCombo();
      this.onSfx?.("lose");
    }
    this.idx += 1;
    this.onUi?.();
    return ok;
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
    this.idx = 0;
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

export const emojiEquationModule: GameModule = {
  manifest: emojiEquationManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: EmojiEquationSkinConfig = resolveEmojiEquationSkin(
      ctx.snapshot.skin,
    );

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const card = doc.createElement("div");
    card.style.cssText =
      "width:300px;padding:24px 16px;border-radius:22px;text-align:center;font-size:24px;font-weight:900;";
    const grid = doc.createElement("div");
    grid.style.cssText =
      "display:grid;grid-template-columns:1fr 1fr;gap:12px;width:280px;";

    const applyVisualSkin = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      card.style.background = `${skin.themeBgBottom}dd`;
      card.style.border = `2px solid ${skin.accentColor}`;
      card.style.color = skin.accentColor;
    };

    const sync = (): void => {
      applyVisualSkin();
      const q = ctrl.cur();
      card.textContent = q.q;
      grid.textContent = "";
      for (const opt of q.opts) {
        const b = doc.createElement("button");
        b.type = "button";
        b.textContent = String(opt);
        b.style.cssText = `height:64px;border-radius:16px;border:2px solid ${skin.accentColor};background:linear-gradient(150deg,${skin.themePrimary},${skin.themeBgTop});color:#fff;font-size:26px;font-weight:900;cursor:pointer;`;
        b.addEventListener("click", () => {
          void audio.unlock();
          ctrl.answer(opt);
        });
        grid.appendChild(b);
      }
    };

    const ctrl = new EmojiEquationController(
      ctx.snapshot.rules.gameDurationSec ?? 30,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    root.appendChild(card);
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
        skin = resolveEmojiEquationSkin(nextSkin);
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
  DEFAULT_EMOJI_EQUATION_SKIN,
  emojiEquationEngineParamsSchema,
  engineParamsSchema,
  emojiEquationManifest,
  resolveEmojiEquationSkin,
} from "./manifest.js";
