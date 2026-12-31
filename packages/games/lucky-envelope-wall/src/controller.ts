import type { DrawOutcome, GameEvent, PrizeConfig, PrizeId, ShellCommand } from "@h5-games/contract";
import {
  createLotteryController,
  type DomLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";

export type LuckyEnvelopeWallPhaseState =
  | { readonly kind: "idle"; readonly selectedIndex: number }
  | { readonly kind: "requesting"; readonly selectedIndex: number }
  | { readonly kind: "animating"; readonly selectedIndex: number; readonly prizeId: PrizeId | null; readonly outcome: DrawOutcome }
  | { readonly kind: "revealed"; readonly selectedIndex: number; readonly prizeId: PrizeId | null; readonly outcome: DrawOutcome };

export interface LuckyEnvelopeWallControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly durationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: LuckyEnvelopeWallPhaseState) => void;
}

export class LuckyEnvelopeWallController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly lottery: DomLotteryController;
  private readonly onStateChange: ((state: LuckyEnvelopeWallPhaseState) => void) | undefined;
  private state: LuckyEnvelopeWallPhaseState = { kind: "idle", selectedIndex: 0 };
  private destroyed = false;

  constructor(options: LuckyEnvelopeWallControllerOptions) {
    this.prizes = [...options.prizes];
    const durationMs = Math.max(700, Math.min(3200, options.durationMs ?? 1150));
    this.onStateChange = options.onStateChange;
    this.lottery = createLotteryController({
      durationMs,
      onEmit: (event) => {
        if (!this.destroyed) {
          options.onEmit(event);
        }
      },
      onStateChange: (domState) => {
        if (!this.destroyed) {
          this.setState(this.mapState(domState));
        }
      },
    });
  }

  getState(): LuckyEnvelopeWallPhaseState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    if (this.destroyed) return;
    this.lottery.setPaused(paused);
  }

  requestDraw(selectedIndex?: number): boolean {
    if (this.destroyed) return false;
    const maxIdx = 11;
    const idx = selectedIndex !== undefined ? Math.max(0, Math.min(maxIdx, selectedIndex)) : this.state.selectedIndex;
    return this.lottery.requestDraw(idx);
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed || command.kind !== "reveal_draw") return false;
    if (this.lottery.getState().kind === "animating") return false;
    this.lottery.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) return;
    this.lottery.reset();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.lottery.destroy();
  }

  private mapState(domState: DomLotteryState): LuckyEnvelopeWallPhaseState {
    if (domState.kind === "idle") {
      return { kind: "idle", selectedIndex: 0 };
    }
    if (domState.kind === "requesting") {
      return { kind: "requesting", selectedIndex: domState.selectedIndex };
    }
    const safeIdx = this.prizes.length > 0 ? domState.selectedIndex : 0;
    if (domState.kind === "animating") {
      return {
        kind: "animating",
        selectedIndex: safeIdx,
        prizeId: domState.prizeId,
        outcome: domState.outcome,
      };
    }
    return {
      kind: "revealed",
      selectedIndex: safeIdx,
      prizeId: domState.prizeId,
      outcome: domState.outcome,
    };
  }

  private setState(next: LuckyEnvelopeWallPhaseState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
