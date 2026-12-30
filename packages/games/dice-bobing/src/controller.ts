import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export type BobingRankLabel = "状元" | "对堂" | "三红" | "一秀" | "再接再厉";

export interface BobingRollResult {
  readonly dice: readonly [number, number, number, number, number, number];
  readonly rankLabel: BobingRankLabel;
}

export type DiceBobingState =
  | {
      readonly kind: "idle";
      readonly dice: readonly [number, number, number, number, number, number];
    }
  | {
      readonly kind: "requesting";
      readonly dice: readonly [number, number, number, number, number, number];
    }
  | {
      readonly kind: "rolling";
      readonly targetDice: readonly [number, number, number, number, number, number];
      readonly rankLabel: BobingRankLabel;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly dice: readonly [number, number, number, number, number, number];
      readonly rankLabel: BobingRankLabel;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export function resolveBobingRollForOutcome(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
): BobingRollResult {
  if (outcome.kind === "miss") {
    return {
      dice: [1, 2, 3, 5, 6, 2],
      rankLabel: "再接再厉",
    };
  }

  const winningPrizes = prizes.filter((p) => p.kind !== "none");
  const tierIdx = winningPrizes.findIndex(
    (p) => p.prizeId === outcome.record.prizeId,
  );
  if (tierIdx === 0) {
    return {
      dice: [4, 4, 4, 4, 1, 1],
      rankLabel: "状元",
    };
  }
  if (tierIdx === 1) {
    return {
      dice: [1, 2, 3, 4, 5, 6],
      rankLabel: "对堂",
    };
  }
  if (tierIdx === 2) {
    return {
      dice: [4, 4, 4, 2, 5, 6],
      rankLabel: "三红",
    };
  }
  return {
    dice: [4, 1, 2, 3, 5, 5],
    rankLabel: "一秀",
  };
}

export interface DiceBobingControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly rollDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: DiceBobingState) => void;
}

const IDLE_DICE: readonly [number, number, number, number, number, number] = [
  4, 4, 1, 6, 3, 2,
];

export class DiceBobingController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly rollDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: DiceBobingState) => void) | undefined;
  private state: DiceBobingState = { kind: "idle", dice: IDLE_DICE };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: DiceBobingControllerOptions) {
    this.prizes = options.prizes;
    this.rollDurationMs = options.rollDurationMs ?? 1350;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): DiceBobingState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  rollDice(): boolean {
    if (this.paused) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "rolling") {
      return false;
    }
    this.setState({ kind: "requesting", dice: this.state.dice });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") {
      return false;
    }
    this.clearTimer();
    const resolved = resolveBobingRollForOutcome(this.prizes, command.outcome);
    this.setState({
      kind: "rolling",
      targetDice: resolved.dice,
      rankLabel: resolved.rankLabel,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        dice: resolved.dice,
        rankLabel: resolved.rankLabel,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.rollDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", dice: IDLE_DICE });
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

  private setState(next: DiceBobingState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
