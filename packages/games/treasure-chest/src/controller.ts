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

export const CHEST_COUNT = 3;

export type TreasureChestState =
  | { readonly kind: "idle"; readonly selectedIndex: number }
  | { readonly kind: "requesting"; readonly selectedIndex: number }
  | {
      readonly kind: "animating";
      readonly targetIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly targetIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export function resolveTreasureChestTargetIndex(
  prizes: readonly PrizeConfig[],
  selectedIndex: number,
  outcome: DrawOutcome,
): number {
  const safeSelected = Math.max(0, Math.min(CHEST_COUNT - 1, selectedIndex));
  if (prizes.length === 0) return safeSelected;
  const targetId =
    outcome.kind === "win" ? outcome.record.prizeId : outcome.prizeId;
  if (targetId !== null) {
    const idx = prizes.findIndex((p) => p.prizeId === targetId);
    if (idx >= 0) return idx % CHEST_COUNT;
  }
  return safeSelected;
}

export interface TreasureChestControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly openDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: TreasureChestState) => void;
}

const DEFAULT_SELECTED_INDEX = 1;

export class TreasureChestController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly onStateChange:
    | ((state: TreasureChestState) => void)
    | undefined;
  private readonly core: DomLotteryController;

  private state: TreasureChestState = {
    kind: "idle",
    selectedIndex: DEFAULT_SELECTED_INDEX,
  };
  private lastSelectedIndex = DEFAULT_SELECTED_INDEX;
  private targetIndex = DEFAULT_SELECTED_INDEX;
  private destroyed = false;

  constructor(options: TreasureChestControllerOptions) {
    this.prizes = options.prizes;
    this.onStateChange = options.onStateChange;
    const openDurationMs = Math.max(
      800,
      Math.min(2600, options.openDurationMs ?? 1250),
    );
    this.core = createLotteryController({
      durationMs: openDurationMs,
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

  getState(): TreasureChestState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.core.setPaused(paused);
  }

  requestOpen(chestIndex?: number): boolean {
    if (this.destroyed) {
      return false;
    }
    const nextIdx =
      chestIndex !== undefined
        ? Math.max(0, Math.min(CHEST_COUNT - 1, Math.floor(chestIndex)))
        : (this.lastSelectedIndex + 1) % CHEST_COUNT;
    return this.core.requestDraw(nextIdx);
  }

  dispatch(command: ShellCommand): boolean {
    if (
      this.destroyed ||
      command.kind !== "reveal_draw" ||
      this.core.getState().kind === "animating"
    ) {
      return false;
    }
    this.targetIndex = resolveTreasureChestTargetIndex(
      this.prizes,
      this.lastSelectedIndex,
      command.outcome,
    );
    this.core.dispatch(command);
    return true;
  }

  isPaused(): boolean {
    return this.core.isPaused();
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.lastSelectedIndex = DEFAULT_SELECTED_INDEX;
    this.targetIndex = DEFAULT_SELECTED_INDEX;
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.core.destroy();
  }

  private mapState(next: DomLotteryState): TreasureChestState {
    switch (next.kind) {
      case "idle":
        return { kind: "idle", selectedIndex: this.lastSelectedIndex };
      case "requesting":
        this.lastSelectedIndex = next.selectedIndex;
        return { kind: "requesting", selectedIndex: next.selectedIndex };
      case "animating":
        return {
          kind: "animating",
          targetIndex: this.targetIndex,
          prizeId: next.prizeId,
          outcome: next.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          targetIndex: this.targetIndex,
          prizeId: next.prizeId,
          outcome: next.outcome,
        };
    }
  }
}
