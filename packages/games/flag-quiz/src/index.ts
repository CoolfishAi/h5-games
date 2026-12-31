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
  flagQuizManifest,
  resolveFlagQuizSkin,
  type FlagQuizSkinConfig,
} from "./manifest.js";

const QS = [
  { clue: "埃菲尔铁塔所在国家", opts: ["法国", "意大利", "德国", "英国"], ans: "法国" },
  { clue: "金字塔与狮身人面像", opts: ["埃及", "希腊", "印度", "巴西"], ans: "埃及" },
  { clue: "富士山与樱花之国", opts: ["日本", "韩国", "泰国", "越南"], ans: "日本" },
  { clue: "悉尼歌剧院位于", opts: ["澳大利亚", "新西兰", "加拿大", "美国"], ans: "澳大利亚" },
  { clue: "长城与故宫所在国", opts: ["中国", "蒙古", "俄罗斯", "韩国"], ans: "中国" },
] as const;

export class FlagQuizController {
  idx = 0;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly onSfx?: (kind: "catch" | "lose") => void,
    now?: () => number,
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      ...(now ? { now } : {}),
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

  get phase(): "idle" | "playing" | "paused" | "ended" {
    return this.timer.getSnapshot().phase;
  }

  cur() {
    return QS[this.idx % QS.length]!;
  }

  start(): void {
    this.idx = 0;
    this.timer.start();
    this.onUi?.();
  }

  pick(ans: string): boolean {
    if (!this.timer.syncClock()) {
      return false;
    }
    const ok = ans === this.cur().ans;
    if (ok) {
      const nextCombo = this.combo + 1;
      this.timer.addScore(20 + Math.min(10, (nextCombo - 1) * 5), nextCombo);
      this.onSfx?.("catch");
    } else {
      this.timer.resetCombo({ emit: true });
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

export const flagQuizModule: GameModule = {
  manifest: flagQuizManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: FlagQuizSkinConfig = resolveFlagQuizSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const card = doc.createElement("div");
    card.style.cssText =
      "width:300px;padding:22px 16px;border-radius:20px;font-size:20px;font-weight:900;text-align:center;";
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
      card.style.background = `${skin.themeBgBottom}e0`;
      card.style.border = `2px solid ${skin.accentColor}`;
      card.style.color = skin.accentColor;
    };

    const sync = (): void => {
      applyVisualSkin();
      const q = ctrl.cur();
      card.textContent = q.clue;
      grid.textContent = "";
      for (const opt of q.opts) {
        const b = doc.createElement("button");
        b.type = "button";
        b.textContent = opt;
        b.style.cssText = `height:60px;border-radius:14px;border:2px solid ${skin.accentColor};background:linear-gradient(150deg,${skin.themePrimary},${skin.themeBgTop});color:#fff;font-size:18px;font-weight:900;cursor:pointer;`;
        b.addEventListener("click", () => {
          void audio.unlock();
          ctrl.pick(opt);
        });
        grid.appendChild(b);
      }
    };

    const ctrl = new FlagQuizController(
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
        skin = resolveFlagQuizSkin(nextSkin);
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
  DEFAULT_FLAG_QUIZ_SKIN,
  flagQuizEngineParamsSchema,
  engineParamsSchema,
  flagQuizManifest,
  resolveFlagQuizSkin,
} from "./manifest.js";
