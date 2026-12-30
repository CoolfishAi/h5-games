import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export type GashaponState =
  | { readonly kind: "idle"; readonly spinCount: number }
  | { readonly kind: "requesting"; readonly spinCount: number }
  | {
      readonly kind: "dispensing";
      readonly spinCount: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly spinCount: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export interface GashaponControllerOptions {
  readonly shakeDurationMs?: number;
  readonly onEmit?: (event: GameEvent) => void;
  readonly onStateChange?: (state: GashaponState) => void;
}

export class GashaponController {
  private readonly shakeDurationMs: number;
  private readonly onEmit?: (event: GameEvent) => void;
  private readonly onStateChange?: (state: GashaponState) => void;

  private state: GashaponState = { kind: "idle", spinCount: 0 };
  private dispenseTimerId: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(options: GashaponControllerOptions = {}) {
    this.shakeDurationMs = Math.min(
      4000,
      Math.max(600, Math.round(options.shakeDurationMs ?? 1500)),
    );
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): GashaponState {
    return this.state;
  }

  turnCrank(): boolean {
    if (this.destroyed) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "dispensing") {
      return false;
    }
    const nextSpin = this.state.spinCount + 1;
    this.setState({ kind: "requesting", spinCount: nextSpin });
    this.onEmit?.({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed) {
      return false;
    }
    if (command.kind !== "reveal_draw" || this.state.kind !== "requesting") {
      return false;
    }

    const spinCount = this.state.spinCount;
    this.setState({
      kind: "dispensing",
      spinCount,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });

    this.clearTimer();
    this.dispenseTimerId = setTimeout(() => {
      this.dispenseTimerId = null;
      if (this.destroyed || this.state.kind !== "dispensing") {
        return;
      }
      this.setState({
        kind: "revealed",
        spinCount,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit?.({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.shakeDurationMs);

    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", spinCount: this.state.spinCount });
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.dispenseTimerId !== null) {
      clearTimeout(this.dispenseTimerId);
      this.dispenseTimerId = null;
    }
  }

  private setState(next: GashaponState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
