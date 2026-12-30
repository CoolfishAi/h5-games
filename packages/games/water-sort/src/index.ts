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
  waterSortManifest,
  resolveWaterSortSkin,
  type WaterSortSkinConfig,
} from "./manifest.js";

export class WaterSortController {
  selected: number | null = null;
  tubes: number[][] = [
    [0, 1, 0, 1],
    [1, 0, 1, 0],
    [2, 3, 2],
    [3, 2, 3],
    [],
  ];
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly onSfx?: (kind: "tick" | "catch" | "win" | "lose") => void,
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
    this.selected = null;
    this.tubes = [
      [0, 1, 0],
      [1, 0, 1],
      [2, 3, 2],
      [3, 2, 3],
      [],
    ];
    this.timer.start();
    this.onUi?.();
  }

  tap(idx: number): boolean {
    if (this.phase !== "playing") {
      return false;
    }
    if (this.selected === null) {
      if (this.tubes[idx]?.length) {
        this.selected = idx;
        this.onSfx?.("tick");
      }
      this.onUi?.();
      return false;
    }
    if (this.selected === idx) {
      this.selected = null;
      this.onUi?.();
      return false;
    }
    const from = this.tubes[this.selected]!;
    const to = this.tubes[idx]!;
    if (
      from.length > 0 &&
      to.length < 4 &&
      (to.length === 0 || to[to.length - 1] === from[from.length - 1])
    ) {
      to.push(from.pop()!);
      const nextCombo = this.combo + 1;
      const completedTube = to.length >= 3 && to.every((c) => c === to[0]);
      this.timer.addScore(completedTube ? 25 : 10, nextCombo);
      this.onSfx?.(completedTube ? "win" : "catch");
      this.selected = null;
      this.onUi?.();
      return true;
    }
    this.selected = null;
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
    this.selected = null;
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.destroy();
  }
}

export const waterSortModule: GameModule = {
  manifest: waterSortManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const audio = new AudioController({ muted: ctx.muted });
    let skin: WaterSortSkinConfig = resolveWaterSortSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;align-items:center;justify-content:center;gap:12px;padding:14px;";

    const sync = (): void => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      const palette = [skin.themePrimary, skin.accentColor, "#F43F5E", "#34D399"];
      root.textContent = "";
      ctrl.tubes.forEach((tube, i) => {
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.style.cssText = `width:52px;height:190px;border-radius:10px 10px 26px 26px;border:3px solid ${
          ctrl.selected === i ? skin.accentColor : `${skin.themePrimary}99`
        };background:${skin.themeBgBottom}99;display:flex;flex-direction:column-reverse;gap:4px;padding:6px;cursor:pointer;transform:${
          ctrl.selected === i ? "translateY(-10px)" : "none"
        };`;
        tube.forEach((c) => {
          const seg = doc.createElement("div");
          seg.style.cssText = `height:36px;border-radius:8px;background:${
            palette[c] ?? skin.themePrimary
          };`;
          btn.appendChild(seg);
        });
        btn.addEventListener("click", () => {
          void audio.unlock();
          ctrl.tap(i);
        });
        root.appendChild(btn);
      });
    };

    const ctrl = new WaterSortController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
      (sfx) => {
        audio.play(sfx);
      },
    );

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
        skin = resolveWaterSortSkin(nextSkin);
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
  DEFAULT_WATER_SORT_SKIN,
  waterSortEngineParamsSchema,
  engineParamsSchema,
  waterSortManifest,
  resolveWaterSortSkin,
} from "./manifest.js";
