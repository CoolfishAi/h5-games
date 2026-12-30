import type { DrawOutcome, GameEvent, PrizeConfig, PrizeId, ShellCommand } from "@h5-games/contract";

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
  private readonly durationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: LuckyEnvelopeWallPhaseState) => void) | undefined;
  private state: LuckyEnvelopeWallPhaseState = { kind: "idle", selectedIndex: 0 };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: LuckyEnvelopeWallControllerOptions) {
    this.prizes = [...options.prizes];
    this.durationMs = Math.max(700, Math.min(3200, options.durationMs ?? 1150));
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): LuckyEnvelopeWallPhaseState { return this.state; }
  setPaused(paused: boolean): void { this.paused = paused; }

  requestDraw(selectedIndex?: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "animating") return false;
    const maxIdx = 11;
    const idx = selectedIndex !== undefined ? Math.max(0, Math.min(maxIdx, selectedIndex)) : this.state.selectedIndex;
    this.setState({ kind: "requesting", selectedIndex: idx });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    this.clearTimer();
    const safeIdx = this.prizes.length > 0 ? this.state.selectedIndex : 0;
    this.setState({ kind: "animating", selectedIndex: safeIdx, prizeId: command.prizeId, outcome: command.outcome });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({ kind: "revealed", selectedIndex: safeIdx, prizeId: command.prizeId, outcome: command.outcome });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.durationMs);
    return true;
  }

  reset(): void { this.clearTimer(); this.setState({ kind: "idle", selectedIndex: 0 }); }
  destroy(): void { this.clearTimer(); }
  private clearTimer(): void { if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; } }
  private setState(next: LuckyEnvelopeWallPhaseState): void { this.state = next; this.onStateChange?.(next); }
}
