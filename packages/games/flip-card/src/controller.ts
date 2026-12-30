import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export type FlipCardState =
  | { readonly kind: "idle"; readonly cardCount: 6 | 9 }
  | {
      readonly kind: "requesting";
      readonly cardCount: 6 | 9;
      readonly selectedCardIndex: number;
    }
  | {
      readonly kind: "flipping";
      readonly cardCount: 6 | 9;
      readonly selectedCardIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly cardCount: 6 | 9;
      readonly selectedCardIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export interface FlipCardControllerOptions {
  readonly cardCount?: 6 | 9;
  readonly flipDurationMs?: number;
  readonly rng?: () => number;
  readonly onEmit?: (event: GameEvent) => void;
  readonly onStateChange?: (state: FlipCardState) => void;
}

export class FlipCardController {
  private readonly cardCount: 6 | 9;
  private readonly flipDurationMs: number;
  private readonly rng: () => number;
  private readonly onEmit?: (event: GameEvent) => void;
  private readonly onStateChange?: (state: FlipCardState) => void;

  private state: FlipCardState;
  private flipTimerId: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(options: FlipCardControllerOptions = {}) {
    this.cardCount = options.cardCount === 9 ? 9 : 6;
    this.flipDurationMs = Math.min(
      3000,
      Math.max(400, Math.round(options.flipDurationMs ?? 950)),
    );
    this.rng = options.rng ?? (() => Math.random());
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.state = { kind: "idle", cardCount: this.cardCount };
  }

  getState(): FlipCardState {
    return this.state;
  }

  selectCard(preferredIndex?: number): boolean {
    if (this.destroyed) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "flipping") {
      return false;
    }

    const index =
      preferredIndex !== undefined &&
      Number.isInteger(preferredIndex) &&
      preferredIndex >= 0 &&
      preferredIndex < this.cardCount
        ? preferredIndex
        : Math.floor(this.rng() * this.cardCount) % this.cardCount;

    this.setState({
      kind: "requesting",
      cardCount: this.cardCount,
      selectedCardIndex: index,
    });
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

    const selectedCardIndex = this.state.selectedCardIndex;
    this.setState({
      kind: "flipping",
      cardCount: this.cardCount,
      selectedCardIndex,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });

    this.clearTimer();
    this.flipTimerId = setTimeout(() => {
      this.flipTimerId = null;
      if (this.destroyed || this.state.kind !== "flipping") {
        return;
      }
      this.setState({
        kind: "revealed",
        cardCount: this.cardCount,
        selectedCardIndex,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit?.({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.flipDurationMs);

    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", cardCount: this.cardCount });
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.flipTimerId !== null) {
      clearTimeout(this.flipTimerId);
      this.flipTimerId = null;
    }
  }

  private setState(next: FlipCardState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
