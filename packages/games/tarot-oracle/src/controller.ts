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

export type TarotOraclePhaseState =
  | { readonly kind: "idle"; readonly selectedIndex: number }
  | { readonly kind: "requesting"; readonly selectedIndex: number }
  | {
      readonly kind: "animating";
      readonly selectedIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly selectedIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export interface TarotOracleControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly durationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: TarotOraclePhaseState) => void;
}

const DEFAULT_SELECTED_INDEX = 2;

export class TarotOracleController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly onStateChange: ((state: TarotOraclePhaseState) => void) | undefined;
  private readonly core: DomLotteryController;

  private state: TarotOraclePhaseState = {
    kind: "idle",
    selectedIndex: DEFAULT_SELECTED_INDEX,
  };
  private selectedIndex = DEFAULT_SELECTED_INDEX;
  private resolvedIndex = DEFAULT_SELECTED_INDEX;
  private destroyed = false;

  constructor(options: TarotOracleControllerOptions) {
    this.prizes = [...options.prizes];
    this.onStateChange = options.onStateChange;
    const durationMs = Math.max(700, Math.min(3200, options.durationMs ?? 1250));
    this.core = createLotteryController({
      durationMs,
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

  getState(): TarotOraclePhaseState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.core.setPaused(paused);
  }

  requestDraw(selectedIndex?: number): boolean {
    if (this.destroyed) {
      return false;
    }
    const maxIdx = Math.max(0, this.prizes.length - 1);
    const idx =
      selectedIndex !== undefined
        ? Math.max(0, Math.min(maxIdx, selectedIndex))
        : this.selectedIndex;
    return this.core.requestDraw(idx);
  }

  dispatch(command: ShellCommand): boolean {
    if (
      this.destroyed ||
      command.kind !== "reveal_draw" ||
      this.core.getState().kind === "animating"
    ) {
      return false;
    }
    const targetIdx =
      command.outcome.kind === "win"
        ? Math.max(
            0,
            this.prizes.findIndex(
              (p) =>
                command.outcome.kind === "win" &&
                p.prizeId === command.outcome.record.prizeId,
            ),
          )
        : this.selectedIndex;
    this.resolvedIndex =
      Number.isInteger(targetIdx) && targetIdx >= 0
        ? targetIdx
        : this.selectedIndex;
    this.core.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.selectedIndex = DEFAULT_SELECTED_INDEX;
    this.resolvedIndex = DEFAULT_SELECTED_INDEX;
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.core.destroy();
  }

  private mapState(next: DomLotteryState): TarotOraclePhaseState {
    switch (next.kind) {
      case "idle":
        return { kind: "idle", selectedIndex: this.selectedIndex };
      case "requesting":
        this.selectedIndex = next.selectedIndex;
        return { kind: "requesting", selectedIndex: next.selectedIndex };
      case "animating":
        return {
          kind: "animating",
          selectedIndex: this.resolvedIndex,
          prizeId: next.prizeId,
          outcome: next.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          selectedIndex: this.resolvedIndex,
          prizeId: next.prizeId,
          outcome: next.outcome,
        };
    }
  }
}
