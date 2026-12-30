import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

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
  private readonly shakeDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: FortuneStickState) => void) | undefined;
  private state: FortuneStickState = { kind: "idle", drawCount: 0 };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: FortuneStickControllerOptions) {
    this.shakeDurationMs = options.shakeDurationMs ?? 1200;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): FortuneStickState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  drawStick(): boolean {
    if (this.paused) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "shaking") {
      return false;
    }
    const nextCount = this.state.drawCount + 1;
    this.setState({ kind: "requesting", drawCount: nextCount });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") {
      return false;
    }
    this.clearTimer();
    const drawCount = this.state.drawCount;
    this.setState({
      kind: "shaking",
      drawCount,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        drawCount,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.shakeDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", drawCount: this.state.drawCount });
  }

  destroy(): void {
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private setState(next: FortuneStickState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
