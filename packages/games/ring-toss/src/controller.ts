import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export type RingTossState =
  | { readonly kind: "idle"; readonly aimIndex: number }
  | { readonly kind: "requesting"; readonly aimIndex: number }
  | {
      readonly kind: "tossing";
      readonly targetIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly targetIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export function resolveRingTossTargetIndex(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
): number {
  const count = Math.max(1, Math.min(6, prizes.length));
  if (outcome.kind === "win") {
    const idx = prizes.slice(0, count).findIndex(
      (p) => p.prizeId === outcome.record.prizeId,
    );
    return idx >= 0 ? idx : 0;
  }
  if (outcome.prizeId !== null) {
    const idx = prizes.slice(0, count).findIndex(
      (p) => p.prizeId === outcome.prizeId,
    );
    if (idx >= 0) return idx;
  }
  const missIdx = prizes.slice(0, count).findIndex((p) => p.kind === "none");
  return missIdx >= 0 ? missIdx : count - 1;
}

export interface RingTossControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly tossDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: RingTossState) => void;
}

export class RingTossController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly tossDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: RingTossState) => void) | undefined;
  private state: RingTossState = { kind: "idle", aimIndex: 1 };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: RingTossControllerOptions) {
    this.prizes = options.prizes.slice(0, 6);
    this.tossDurationMs = Math.max(700, Math.min(3000, options.tossDurationMs ?? 1300));
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): RingTossState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  requestToss(aimIndex?: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "tossing") {
      return false;
    }
    const maxIdx = Math.max(0, this.prizes.length - 1);
    const resolvedAim =
      aimIndex !== undefined
        ? Math.max(0, Math.min(maxIdx, aimIndex))
        : this.state.kind === "idle"
          ? this.state.aimIndex
          : 1;
    this.setState({ kind: "requesting", aimIndex: resolvedAim });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    this.clearTimer();
    const targetIndex = resolveRingTossTargetIndex(this.prizes, command.outcome);
    this.setState({
      kind: "tossing",
      targetIndex,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        targetIndex,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.tossDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", aimIndex: 1 });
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

  private setState(next: RingTossState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
