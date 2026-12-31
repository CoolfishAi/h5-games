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

export const VENDING_CHANNELS = ["A1", "A2", "A3", "B1", "B2", "B3"] as const;

export type CapsuleVendingPhaseState =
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

export interface CapsuleVendingControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly durationMs?: number | undefined;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: ((state: CapsuleVendingPhaseState) => void) | undefined;
}

export class CapsuleVendingController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly onStateChange: ((state: CapsuleVendingPhaseState) => void) | undefined;
  private readonly core: DomLotteryController;
  private selectedIndex = 0;
  private state: CapsuleVendingPhaseState = { kind: "idle", selectedIndex: 0 };
  private destroyed = false;

  constructor(options: CapsuleVendingControllerOptions) {
    this.prizes = [...options.prizes];
    this.onStateChange = options.onStateChange;
    const durationMs = Math.max(700, Math.min(3200, options.durationMs ?? 1400));
    this.core = createLotteryController({
      durationMs,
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
        this.selectedIndex = next.selectedIndex;
        this.state = next;
        this.onStateChange?.(next);
      },
    });
  }

  getState(): CapsuleVendingPhaseState {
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

  selectChannel(channelIndex: number): boolean {
    if (this.destroyed || this.core.isPaused()) {
      return false;
    }
    const kind = this.core.getState().kind;
    if (kind === "requesting" || kind === "animating") {
      return false;
    }
    this.selectedIndex = this.clampIndex(channelIndex);
    this.core.reset();
    return true;
  }

  requestDraw(selectedIndex?: number): boolean {
    if (this.destroyed || this.core.isPaused()) {
      return false;
    }
    const kind = this.core.getState().kind;
    if (kind === "requesting" || kind === "animating") {
      return false;
    }
    const idx =
      selectedIndex !== undefined
        ? this.clampIndex(selectedIndex)
        : this.state.selectedIndex;
    this.selectedIndex = idx;
    return this.core.requestDraw(idx);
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
    this.selectedIndex = 0;
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.core.destroy();
  }

  private clampIndex(channelIndex: number): number {
    const maxSlot = Math.max(VENDING_CHANNELS.length - 1, this.prizes.length - 1);
    return Math.max(0, Math.min(maxSlot, channelIndex));
  }

  private resolvePrizeSlotIndex(outcome: DrawOutcome, fallbackIndex: number): number {
    const matchedIdx =
      outcome.kind === "win"
        ? this.prizes.findIndex((p) => p.prizeId === outcome.record.prizeId)
        : -1;
    return Number.isInteger(matchedIdx) && matchedIdx >= 0
      ? matchedIdx
      : fallbackIndex;
  }

  private mapDomState(domState: DomLotteryState): CapsuleVendingPhaseState {
    switch (domState.kind) {
      case "idle":
        return { kind: "idle", selectedIndex: this.selectedIndex };
      case "requesting":
        return { kind: "requesting", selectedIndex: domState.selectedIndex };
      case "animating":
        return {
          kind: "animating",
          selectedIndex: this.resolvePrizeSlotIndex(
            domState.outcome,
            this.selectedIndex,
          ),
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          selectedIndex: this.resolvePrizeSlotIndex(
            domState.outcome,
            this.selectedIndex,
          ),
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
