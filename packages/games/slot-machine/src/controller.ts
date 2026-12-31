import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  createLotteryController,
  type DomLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";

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
  private readonly onStateChange: ((state: SlotMachineState) => void) | undefined;
  private readonly core: DomLotteryController;

  private state: SlotMachineState;
  private currentReels: readonly [number, number, number];
  private targetReels: readonly [number, number, number];
  private destroyed = false;

  constructor(options: SlotMachineControllerOptions) {
    this.prizes = options.prizes;
    this.onStateChange = options.onStateChange;
    const n = Math.max(1, this.prizes.length);
    const initialReels: readonly [number, number, number] = [0, 1 % n, 2 % n];
    this.currentReels = initialReels;
    this.targetReels = initialReels;
    this.state = { kind: "idle", reels: initialReels };

    this.core = createLotteryController({
      durationMs: options.spinDurationMs ?? 2200,
      onEmit: (event) => {
        if (!this.destroyed) {
          options.onEmit(event);
        }
      },
      onStateChange: (next) => {
        if (this.destroyed) {
          return;
        }
        const mapped = this.mapState(next);
        this.state = mapped;
        this.onStateChange?.(mapped);
      },
    });
  }

  getState(): SlotMachineState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.core.setPaused(paused);
  }

  pullLever(): boolean {
    if (this.destroyed) {
      return false;
    }
    return this.core.requestDraw(0);
  }

  dispatch(command: ShellCommand): boolean {
    if (
      this.destroyed ||
      command.kind !== "reveal_draw" ||
      this.core.getState().kind === "animating"
    ) {
      return false;
    }
    this.targetReels = resolveSlotReelsForOutcome(this.prizes, command.outcome);
    this.core.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    const n = Math.max(1, this.prizes.length);
    const initialReels: readonly [number, number, number] = [0, 1 % n, 2 % n];
    this.currentReels = initialReels;
    this.targetReels = initialReels;
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.core.destroy();
  }

  private mapState(next: DomLotteryState): SlotMachineState {
    switch (next.kind) {
      case "idle":
        return { kind: "idle", reels: this.currentReels };
      case "requesting":
        return { kind: "requesting", reels: this.currentReels };
      case "animating":
        return {
          kind: "spinning",
          targetReels: this.targetReels,
          prizeId: next.prizeId,
          outcome: next.outcome,
        };
      case "revealed":
        this.currentReels = this.targetReels;
        return {
          kind: "revealed",
          reels: this.targetReels,
          prizeId: next.prizeId,
          outcome: next.outcome,
        };
    }
  }
}
