import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export type SlotMachineState =
  | {
      readonly kind: "idle";
      readonly reels: readonly [number, number, number];
    }
  | {
      readonly kind: "requesting";
      readonly reels: readonly [number, number, number];
    }
  | {
      readonly kind: "spinning";
      readonly targetReels: readonly [number, number, number];
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly reels: readonly [number, number, number];
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export function resolveSlotReelsForOutcome(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
): readonly [number, number, number] {
  const count = Math.max(1, prizes.length);
  if (outcome.kind === "win") {
    const idx = prizes.findIndex((p) => p.prizeId === outcome.record.prizeId);
    const target = idx >= 0 ? idx : 0;
    return [target, target, target];
  }
  if (count === 1) {
    return [0, 0, 0];
  }
  const missIdx =
    outcome.prizeId !== null
      ? prizes.findIndex((p) => p.prizeId === outcome.prizeId)
      : -1;
  const a = missIdx >= 0 ? missIdx : 0;
  const b = (a + 1) % count;
  const c = count >= 3 ? (a + 2) % count : a;
  return [a, b, c];
}

export interface SlotMachineControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly spinDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: SlotMachineState) => void;
}

export class SlotMachineController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly spinDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: SlotMachineState) => void) | undefined;
  private state: SlotMachineState;
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: SlotMachineControllerOptions) {
    this.prizes = options.prizes;
    this.spinDurationMs = options.spinDurationMs ?? 2200;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    const n = Math.max(1, this.prizes.length);
    this.state = {
      kind: "idle",
      reels: [0, 1 % n, 2 % n],
    };
  }

  getState(): SlotMachineState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  pullLever(): boolean {
    if (this.paused) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "spinning") {
      return false;
    }
    const currentReels = this.state.reels;
    this.setState({ kind: "requesting", reels: currentReels });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") {
      return false;
    }
    this.clearTimer();
    const targetReels = resolveSlotReelsForOutcome(this.prizes, command.outcome);
    this.setState({
      kind: "spinning",
      targetReels,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        reels: targetReels,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.spinDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    const n = Math.max(1, this.prizes.length);
    this.setState({
      kind: "idle",
      reels: [0, 1 % n, 2 % n],
    });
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

  private setState(next: SlotMachineState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
