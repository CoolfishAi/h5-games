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
  private readonly onStateChange: ((state: DiceBobingState) => void) | undefined;
  private readonly core: DomLotteryController;
  private lastDice: readonly [number, number, number, number, number, number] =
    IDLE_DICE;
  private state: DiceBobingState = { kind: "idle", dice: IDLE_DICE };
  private destroyed = false;

  constructor(options: DiceBobingControllerOptions) {
    this.prizes = options.prizes;
    this.onStateChange = options.onStateChange;
    this.core = createLotteryController({
      durationMs: options.rollDurationMs ?? 1350,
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

  getState(): DiceBobingState {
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

  rollDice(): boolean {
    if (this.destroyed) {
      return false;
    }
    return this.core.requestDraw(0);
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

  private mapDomState(domState: DomLotteryState): DiceBobingState {
    switch (domState.kind) {
      case "idle":
        this.lastDice = IDLE_DICE;
        return { kind: "idle", dice: IDLE_DICE };
      case "requesting":
        return { kind: "requesting", dice: this.lastDice };
      case "animating": {
        const resolved = resolveBobingRollForOutcome(
          this.prizes,
          domState.outcome,
        );
        return {
          kind: "rolling",
          targetDice: resolved.dice,
          rankLabel: resolved.rankLabel,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      }
      case "revealed": {
        const resolved = resolveBobingRollForOutcome(
          this.prizes,
          domState.outcome,
        );
        this.lastDice = resolved.dice;
        return {
          kind: "revealed",
          dice: resolved.dice,
          rankLabel: resolved.rankLabel,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      }
      default: {
        const _exhaustive: never = domState;
        return _exhaustive;
      }
    }
  }
}
