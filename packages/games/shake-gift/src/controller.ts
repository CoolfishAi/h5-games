import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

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
  private readonly shakeDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: ShakeGiftState) => void) | undefined;
  private state: ShakeGiftState = { kind: "idle", shakeCount: 0 };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: ShakeGiftControllerOptions) {
    this.shakeDurationMs = options.shakeDurationMs ?? 1100;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): ShakeGiftState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  triggerShake(): boolean {
    if (this.paused) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "shaking") {
      return false;
    }
    const nextCount = this.state.shakeCount + 1;
    this.setState({ kind: "requesting", shakeCount: nextCount });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") {
      return false;
    }
    this.clearTimer();
    const shakeCount = this.state.shakeCount;
    this.setState({
      kind: "shaking",
      shakeCount,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        shakeCount,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.shakeDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", shakeCount: this.state.shakeCount });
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

  private setState(next: ShakeGiftState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
