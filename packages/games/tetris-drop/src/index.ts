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
  tetrisDropManifest,
  resolveTetrisDropSkin,
  type TetrisDropSkinConfig,
} from "./manifest.js";

const COLS = 6;
const ROWS = 6;

function createEmptyBoard(): boolean[][] {
  return Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));
}

export class TetrisDropController {
  col = 2;
  row = 0;
  board: boolean[][] = createEmptyBoard();
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly onSfx?: (kind: "tick" | "catch" | "win") => void,
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 250,
      progressEmitIntervalMs: 250,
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
    this.col = 2;
    this.row = 0;
    this.board = createEmptyBoard();
    this.timer.start();
    this.onUi?.();
  }

  move(dx: number): void {
    if (this.phase === "playing") {
      this.col = Math.max(0, Math.min(COLS - 1, this.col + dx));
      this.onSfx?.("tick");
      this.onUi?.();
    }
  }

  drop(): void {
    if (this.phase !== "playing") {
      return;
    }
    let r = ROWS - 1;
    while (r > 0 && this.board[r]![this.col]) {
      r -= 1;
    }
    this.board[r]![this.col] = true;
    this.row = 0;
    const nextCombo = this.combo + 1;
    if (this.board[r]!.every(Boolean)) {
      this.board.splice(r, 1);
      this.board.unshift(Array<boolean>(COLS).fill(false));
      this.timer.addScore(50, nextCombo);
      this.onSfx?.("win");
    } else {
      this.timer.addScore(10, nextCombo);
      this.onSfx?.("catch");
    }
    if (this.board[0]!.every(Boolean)) {
      this.board = createEmptyBoard();
    }
    this.onUi?.();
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
    this.col = 2;
    this.row = 0;
    this.board = createEmptyBoard();
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

export const tetrisDropModule: GameModule = {
  manifest: tetrisDropManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: TetrisDropSkinConfig = resolveTetrisDropSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;";
    const grid = doc.createElement("div");
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(6,38px);gap:4px;padding:10px;border-radius:16px;";
    const bar = doc.createElement("div");
    bar.style.cssText = "display:flex;gap:12px;";

    const controls: HTMLButtonElement[] = [];
    const mk = (txt: string, fn: () => void): HTMLButtonElement => {
      const b = doc.createElement("button");
      b.type = "button";
      b.textContent = txt;
      b.style.cssText =
        "padding:10px 22px;border-radius:999px;color:#fff;font-weight:900;cursor:pointer;";
      b.addEventListener("click", () => {
        void audio.unlock();
        fn();
      });
      controls.push(b);
      return b;
    };
    bar.appendChild(mk("← 左移", () => ctrl.move(-1)));
    bar.appendChild(mk("⬇ 速降", () => ctrl.drop()));
    bar.appendChild(mk("右移 →", () => ctrl.move(1)));

    const sync = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      grid.style.background = `${skin.themeBgBottom}cc`;
      grid.style.border = `2px solid ${skin.accentColor}`;
      for (const b of controls) {
        b.style.border = `2px solid ${skin.accentColor}`;
        b.style.background = skin.themePrimary;
      }
      grid.textContent = "";
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const d = doc.createElement("div");
          const active = r === 0 && c === ctrl.col;
          const filled = ctrl.board[r]![c];
          d.style.cssText = `width:38px;height:38px;border-radius:8px;background:${
            active
              ? skin.accentColor
              : filled
                ? skin.themePrimary
                : "rgba(255,255,255,0.08)"
          };`;
          grid.appendChild(d);
        }
      }
    };

    const ctrl = new TetrisDropController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    root.appendChild(grid);
    root.appendChild(bar);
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
        skin = resolveTetrisDropSkin(nextSkin);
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
  DEFAULT_TETRIS_DROP_SKIN,
  tetrisDropEngineParamsSchema,
  engineParamsSchema,
  tetrisDropManifest,
  resolveTetrisDropSkin,
} from "./manifest.js";
