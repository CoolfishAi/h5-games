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
  wordScrambleManifest,
  resolveWordScrambleSkin,
  type WordScrambleSkinConfig,
} from "./manifest.js";

const IDIOMS = [
  "福寿安康",
  "步步高升",
  "金玉满堂",
  "心想事成",
  "好运连连",
  "锦上添花",
] as const;

export class WordScrambleController {
  roundIdx = 0;
  progress = 0;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly onSfx?: (kind: "catch" | "win" | "lose") => void,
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

  current(): string {
    return IDIOMS[this.roundIdx % IDIOMS.length]!;
  }

  start(): void {
    this.roundIdx = 0;
    this.progress = 0;
    this.timer.start();
    this.onUi?.();
  }

  pick(ch: string): boolean {
    if (this.phase !== "playing") {
      return false;
    }
    const word = this.current();
    if (word[this.progress] === ch) {
      this.progress += 1;
      const nextCombo = this.combo + 1;
      const completed = this.progress >= 4;
      this.timer.addScore(completed ? 25 : 8, nextCombo);
      this.onSfx?.(completed ? "win" : "catch");
      if (completed) {
        this.roundIdx += 1;
        this.progress = 0;
      }
      this.onUi?.();
      return true;
    }
    this.timer.resetCombo();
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
    this.roundIdx = 0;
    this.progress = 0;
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

export const wordScrambleModule: GameModule = {
  manifest: wordScrambleManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: WordScrambleSkinConfig = resolveWordScrambleSkin(
      ctx.snapshot.skin,
    );

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const answer = doc.createElement("div");
    answer.style.cssText = "display:flex;gap:10px;";
    const grid = doc.createElement("div");
    grid.style.cssText =
      "display:grid;grid-template-columns:1fr 1fr;gap:12px;width:240px;";

    const sync = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      const word = ctrl.current();
      answer.textContent = "";
      for (let i = 0; i < 4; i += 1) {
        const s = doc.createElement("span");
        s.textContent = i < ctrl.progress ? word[i]! : "？";
        s.style.cssText = `width:56px;height:56px;border-radius:14px;border:2px solid ${skin.accentColor};background:${skin.themeBgTop}dd;color:${skin.accentColor};font-size:26px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;`;
        answer.appendChild(s);
      }
      const chars = [word[2]!, word[0]!, word[3]!, word[1]!];
      grid.textContent = "";
      for (const c of chars) {
        const b = doc.createElement("button");
        b.type = "button";
        b.textContent = c;
        b.style.cssText = `height:72px;border-radius:16px;border:2px solid ${skin.accentColor};background:linear-gradient(150deg,${skin.themePrimary},${skin.themeBgTop});color:#fffbeb;font-size:28px;font-weight:900;cursor:pointer;`;
        b.addEventListener("click", () => {
          void audio.unlock();
          ctrl.pick(c);
        });
        grid.appendChild(b);
      }
    };

    const ctrl = new WordScrambleController(
      ctx.snapshot.rules.gameDurationSec ?? 35,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    root.appendChild(answer);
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
        skin = resolveWordScrambleSkin(nextSkin);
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
  DEFAULT_WORD_SCRAMBLE_SKIN,
  wordScrambleEngineParamsSchema,
  engineParamsSchema,
  wordScrambleManifest,
  resolveWordScrambleSkin,
} from "./manifest.js";
