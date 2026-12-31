import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  createLotteryController,
  type DomLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";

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
  private readonly rng: () => number;
  private readonly onStateChange?: (state: FlipCardState) => void;
  private readonly core: DomLotteryController;

  private state: FlipCardState;
  private destroyed = false;

  constructor(options: FlipCardControllerOptions = {}) {
    this.cardCount = options.cardCount === 9 ? 9 : 6;
    const flipDurationMs = Math.min(
      3000,
      Math.max(400, Math.round(options.flipDurationMs ?? 950)),
    );
    this.rng = options.rng ?? (() => Math.random());
    this.onStateChange = options.onStateChange;
    this.state = { kind: "idle", cardCount: this.cardCount };
    this.core = createLotteryController({
      durationMs: flipDurationMs,
      onEmit: (event) => {
        if (!this.destroyed) {
          options.onEmit?.(event);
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

  getState(): FlipCardState {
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

  selectCard(preferredIndex?: number): boolean {
    if (this.destroyed || this.core.isPaused()) {
      return false;
    }
    const kind = this.core.getState().kind;
    if (kind === "requesting" || kind === "animating") {
      return false;
    }

    const index =
      preferredIndex !== undefined &&
      Number.isInteger(preferredIndex) &&
      preferredIndex >= 0 &&
      preferredIndex < this.cardCount
        ? preferredIndex
        : Math.floor(this.rng() * this.cardCount) % this.cardCount;

    return this.core.requestDraw(index);
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed) {
      return false;
    }
    if (
      command.kind !== "reveal_draw" ||
      this.core.getState().kind !== "requesting"
    ) {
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

  private mapDomState(domState: DomLotteryState): FlipCardState {
    switch (domState.kind) {
      case "idle":
        return { kind: "idle", cardCount: this.cardCount };
      case "requesting":
        return {
          kind: "requesting",
          cardCount: this.cardCount,
          selectedCardIndex: domState.selectedIndex,
        };
      case "animating":
        return {
          kind: "flipping",
          cardCount: this.cardCount,
          selectedCardIndex: domState.selectedIndex,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          cardCount: this.cardCount,
          selectedCardIndex: domState.selectedIndex,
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
