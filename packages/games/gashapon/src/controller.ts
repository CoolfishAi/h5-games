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
  private readonly onStateChange?: (state: GashaponState) => void;
  private readonly core: DomLotteryController;

  private spinCount = 0;
  private state: GashaponState = { kind: "idle", spinCount: 0 };
  private destroyed = false;

  constructor(options: GashaponControllerOptions = {}) {
    const shakeDurationMs = Math.min(
      4000,
      Math.max(600, Math.round(options.shakeDurationMs ?? 1500)),
    );
    this.onStateChange = options.onStateChange;
    this.core = createLotteryController({
      durationMs: shakeDurationMs,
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

  getState(): GashaponState {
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

  turnCrank(): boolean {
    if (this.destroyed || this.core.isPaused()) {
      return false;
    }
    const kind = this.core.getState().kind;
    if (kind === "requesting" || kind === "animating") {
      return false;
    }
    this.spinCount += 1;
    return this.core.requestDraw(this.spinCount);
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

  private mapDomState(domState: DomLotteryState): GashaponState {
    switch (domState.kind) {
      case "idle":
        return { kind: "idle", spinCount: this.spinCount };
      case "requesting":
        return { kind: "requesting", spinCount: this.spinCount };
      case "animating":
        return {
          kind: "dispensing",
          spinCount: this.spinCount,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          spinCount: this.spinCount,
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
