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
  trashSortManifest,
  resolveTrashSortSkin,
  type TrashSortSkinConfig,
} from "./manifest.js";

const ITEMS = [
  { name: "易拉罐", bin: 0 },
  { name: "废旧电池", bin: 1 },
  { name: "香蕉皮", bin: 2 },
  { name: "矿泉水瓶", bin: 0 },
  { name: "过期药品", bin: 1 },
  { name: "茶叶渣", bin: 2 },
] as const;

const BINS = [
  { label: "可回收", color: "#2563EB" },
  { label: "有害", color: "#EF4444" },
  { label: "厨余", color: "#16A34A" },
] as const;

export class TrashSortController {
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
    return ITEMS[this.idx % ITEMS.length]!;
  }

  start(): void {
    this.idx = 0;
    this.timer.start();
    this.onUi?.();
  }

  sort(bin: number): boolean {
    if (this.phase !== "playing") {
      return false;
    }
    const ok = this.cur().bin === bin;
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

export const trashSortModule: GameModule = {
  manifest: trashSortManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: TrashSortSkinConfig = resolveTrashSortSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:16px;";
    const card = doc.createElement("div");
    card.style.cssText =
      "width:240px;padding:22px;border-radius:20px;font-size:26px;font-weight:900;text-align:center;";
    const row = doc.createElement("div");
    row.style.cssText = "display:flex;gap:10px;width:100%;max-width:320px;";

    const binButtons = BINS.map((bin, i) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.textContent = bin.label;
      b.style.cssText = `flex:1;height:78px;border-radius:16px;background:${bin.color};color:#fff;font-size:17px;font-weight:900;cursor:pointer;`;
      b.addEventListener("click", () => {
        void audio.unlock();
        ctrl.sort(i);
      });
      row.appendChild(b);
      return b;
    });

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
      binButtons.forEach((b, idx) => {
        b.style.border = `2px solid ${skin.accentColor}99`;
        if (idx === 2) {
          b.style.background = skin.themePrimary;
        }
      });
    };

    const sync = (): void => {
      applyVisualSkin();
      card.textContent = ctrl.cur().name;
    };

    const ctrl = new TrashSortController(
      ctx.snapshot.rules.gameDurationSec ?? 25,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

    root.appendChild(card);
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
        skin = resolveTrashSortSkin(nextSkin);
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
  DEFAULT_TRASH_SORT_SKIN,
  trashSortEngineParamsSchema,
  engineParamsSchema,
  trashSortManifest,
  resolveTrashSortSkin,
} from "./manifest.js";
