import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  createLotteryController,
  type DomLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";

export type FortuneStickState =
  | { readonly kind: "idle"; readonly drawCount: number }
  | { readonly kind: "requesting"; readonly drawCount: number }
  | {
      readonly kind: "shaking";
      readonly drawCount: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly drawCount: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export interface FortuneBlessing {
  readonly tier: "上上签" | "平安签";
  readonly blessing: string;
}

export function resolveFortuneBlessing(outcome: DrawOutcome): FortuneBlessing {
  if (outcome.kind === "win") {
    return {
      tier: "上上签",
      blessing: "紫气东来 · 好运满盈",
    };
  }
  return {
    tier: "平安签",
    blessing: "岁岁安康 · 喜乐常伴",
  };
}

export interface FortuneStickControllerOptions {
  readonly shakeDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: FortuneStickState) => void;
}

export class FortuneStickController {
  private readonly onStateChange: ((state: FortuneStickState) => void) | undefined;
  private readonly core: DomLotteryController;
  private drawCount = 0;
  private state: FortuneStickState = { kind: "idle", drawCount: 0 };
  private destroyed = false;

  constructor(options: FortuneStickControllerOptions) {
    this.onStateChange = options.onStateChange;
    this.core = createLotteryController({
      durationMs: options.shakeDurationMs ?? 1200,
      onEmit: (event) => {
        if (!this.destroyed) {
          options.onEmit(event);
        }
      },
      onStateChange: (domState) => {
        if (this.destroyed) {
          return;
        }
        const next = this.mapDomState(domState);
        this.state = next;
        this.onStateChange?.(next);
      },
    });
  }

  getState(): FortuneStickState {
    return this.state;
  }

  isPaused(): boolean {
    return this.core.isPaused();
  }

  setPaused(paused: boolean): void {
    if (this.destroyed) {
      return;
    }
    this.core.setPaused(paused);
  }

  drawStick(): boolean {
    if (this.destroyed || this.core.isPaused()) {
      return false;
    }
    const kind = this.core.getState().kind;
    if (kind === "requesting" || kind === "animating") {
      return false;
    }
    this.drawCount += 1;
    return this.core.requestDraw(this.drawCount);
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed || command.kind !== "reveal_draw") {
      return false;
    }
    if (this.core.getState().kind === "animating") {
      return false;
    }
    this.core.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.core.destroy();
  }

  private mapDomState(domState: DomLotteryState): FortuneStickState {
    switch (domState.kind) {
      case "idle":
        return { kind: "idle", drawCount: this.drawCount };
      case "requesting":
        return { kind: "requesting", drawCount: this.drawCount };
      case "animating":
        return {
          kind: "shaking",
          drawCount: this.drawCount,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          drawCount: this.drawCount,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      default: {
        const _exhaustive: never = domState;
        return _exhaustive;
      }
    }
  }
}
