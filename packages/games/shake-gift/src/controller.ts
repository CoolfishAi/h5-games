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

export type ShakeGiftState =
  | { readonly kind: "idle"; readonly shakeCount: number }
  | { readonly kind: "requesting"; readonly shakeCount: number }
  | {
      readonly kind: "shaking";
      readonly shakeCount: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly shakeCount: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export const SHAKE_ACCELERATION_THRESHOLD = 18;

export function isShakeAccelerationExceeded(
  ax: number | null | undefined,
  ay: number | null | undefined,
  az: number | null | undefined,
): boolean {
  const x = typeof ax === "number" && Number.isFinite(ax) ? ax : 0;
  const y = typeof ay === "number" && Number.isFinite(ay) ? ay : 0;
  const z = typeof az === "number" && Number.isFinite(az) ? az : 0;
  return Math.hypot(x, y, z) >= SHAKE_ACCELERATION_THRESHOLD;
}

export interface ShakeGiftControllerOptions {
  readonly shakeDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: ShakeGiftState) => void;
}

export class ShakeGiftController {
  private readonly lottery: DomLotteryController;
  private readonly onStateChange: ((state: ShakeGiftState) => void) | undefined;
  private state: ShakeGiftState = { kind: "idle", shakeCount: 0 };
  private shakeCount = 0;
  private destroyed = false;

  constructor(options: ShakeGiftControllerOptions) {
    this.onStateChange = options.onStateChange;
    this.lottery = createLotteryController({
      durationMs: options.shakeDurationMs ?? 1100,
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

  getState(): ShakeGiftState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    if (this.destroyed) {
      return;
    }
    this.lottery.setPaused(paused);
  }

  triggerShake(): boolean {
    if (this.destroyed || this.lottery.isPaused()) {
      return false;
    }
    const domKind = this.lottery.getState().kind;
    if (domKind === "requesting" || domKind === "animating") {
      return false;
    }
    this.shakeCount += 1;
    return this.lottery.requestDraw(this.shakeCount);
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed || command.kind !== "reveal_draw") {
      return false;
    }
    if (this.lottery.getState().kind === "animating") {
      return false;
    }
    this.lottery.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.lottery.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.lottery.destroy();
  }

  private mapState(domState: DomLotteryState): ShakeGiftState {
    if (domState.kind === "idle") {
      return { kind: "idle", shakeCount: this.shakeCount };
    }
    if (domState.kind === "requesting") {
      return { kind: "requesting", shakeCount: this.shakeCount };
    }
    if (domState.kind === "animating") {
      return {
        kind: "shaking",
        shakeCount: this.shakeCount,
        prizeId: domState.prizeId,
        outcome: domState.outcome,
      };
    }
    return {
      kind: "revealed",
      shakeCount: this.shakeCount,
      prizeId: domState.prizeId,
      outcome: domState.outcome,
    };
  }

  private setState(next: ShakeGiftState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
