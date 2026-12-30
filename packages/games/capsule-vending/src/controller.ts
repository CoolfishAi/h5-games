import type { DrawOutcome, GameEvent, PrizeConfig, PrizeId, ShellCommand } from "@h5-games/contract";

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
  private readonly durationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: CapsuleVendingPhaseState) => void) | undefined;
  private state: CapsuleVendingPhaseState = { kind: "idle", selectedIndex: 0 };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: CapsuleVendingControllerOptions) {
    this.prizes = [...options.prizes];
    this.durationMs = Math.max(700, Math.min(3200, options.durationMs ?? 1400));
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): CapsuleVendingPhaseState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  selectChannel(channelIndex: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "animating") return false;
    const maxSlot = Math.max(VENDING_CHANNELS.length - 1, this.prizes.length - 1);
    const safeIdx = Math.max(0, Math.min(maxSlot, channelIndex));
    this.setState({ kind: "idle", selectedIndex: safeIdx });
    return true;
  }

  requestDraw(selectedIndex?: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "animating") return false;
    const maxSlot = Math.max(VENDING_CHANNELS.length - 1, this.prizes.length - 1);
    const idx =
      selectedIndex !== undefined
        ? Math.max(0, Math.min(maxSlot, selectedIndex))
        : this.state.selectedIndex;
    this.setState({ kind: "requesting", selectedIndex: idx });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    this.clearTimer();
    const matchedIdx =
      command.outcome.kind === "win"
        ? this.prizes.findIndex(
            (p) => command.outcome.kind === "win" && p.prizeId === command.outcome.record.prizeId,
          )
        : -1;
    const safeIdx =
      Number.isInteger(matchedIdx) && matchedIdx >= 0 ? matchedIdx : this.state.selectedIndex;
    this.setState({
      kind: "animating",
      selectedIndex: safeIdx,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        selectedIndex: safeIdx,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.durationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", selectedIndex: 0 });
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

  private setState(next: CapsuleVendingPhaseState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
