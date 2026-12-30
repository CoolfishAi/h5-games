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
  minesSweepManifest,
  resolveMinesSweepSkin,
  type MinesSweepSkinConfig,
} from "./manifest.js";

export class MinesSweepController {
  opened = new Set<number>();
  mines = new Set<number>([3, 7, 11, 14]);
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly onSfx?: (kind: "catch" | "bomb") => void,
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
    this.opened.clear();
    this.timer.start();
    this.onUi?.();
  }

  open(idx: number): boolean {
    if (this.phase !== "playing" || this.opened.has(idx)) {
      return false;
    }
    this.opened.add(idx);
    if (this.mines.has(idx)) {
      this.timer.resetCombo();
      this.onSfx?.("bomb");
      this.onUi?.();
      return false;
    }
    const nextCombo = this.combo + 1;
    this.timer.addScore(15 + Math.min(10, (nextCombo - 1) * 2), nextCombo);
    this.onSfx?.("catch");
    if (this.opened.size >= 12) {
      this.opened.clear();
    }
    this.onUi?.();
    return true;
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
    this.opened.clear();
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

export const minesSweepModule: GameModule = {
  manifest: minesSweepManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: MinesSweepSkinConfig = resolveMinesSweepSkin(ctx.snapshot.skin);

    const wrap = doc.createElement("div");
    wrap.style.cssText =
      "width:100%;height:100%;display:flex;align-items:center;justify-content:center;";
    const grid = doc.createElement("div");
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(4,1fr);gap:10px;width:288px;margin:auto;padding:12px;";

    const sync = (): void => {
      bindSkinCssVars(wrap, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      grid.textContent = "";
      for (let i = 0; i < 16; i += 1) {
        const b = doc.createElement("button");
        b.type = "button";
        const isOpen = ctrl.opened.has(i);
        const isMine = ctrl.mines.has(i);
        b.textContent = !isOpen ? "？" : isMine ? "💥" : "💎";
        b.style.cssText = `height:62px;border-radius:14px;border:2px solid ${
          isOpen
            ? isMine
              ? "#f43f5e"
              : skin.accentColor
            : `${skin.accentColor}66`
        };background:${
          isOpen
            ? isMine
              ? "rgba(159,18,57,0.85)"
              : skin.themePrimary
            : `${skin.themeBgTop}cc`
        };color:#fffbeb;font-size:24px;font-weight:900;cursor:pointer;`;
        b.addEventListener("click", () => {
          void audio.unlock();
          ctrl.open(i);
        });
        grid.appendChild(b);
      }
    };

    const ctrl = new MinesSweepController(
      ctx.snapshot.rules.gameDurationSec ?? 35,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    wrap.appendChild(grid);
    ctx.container.textContent = "";
    ctx.container.appendChild(wrap);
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
        skin = resolveMinesSweepSkin(nextSkin);
        sync();
      },
      dispatch: (_c: ShellCommand) => {},
      destroy: () => {
        ctrl.stop();
        void audio.dispose();
        if (wrap.parentElement === ctx.container) {
          ctx.container.removeChild(wrap);
        }
      },
    };
  },
};

export {
  DEFAULT_MINES_SWEEP_SKIN,
  minesSweepEngineParamsSchema,
  engineParamsSchema,
  minesSweepManifest,
  resolveMinesSweepSkin,
} from "./manifest.js";
