import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export const ENVELOPE_COUNT = 6;

export type RedpacketGrabState =
  | { readonly kind: "idle"; readonly selectedIndex: number }
  | { readonly kind: "requesting"; readonly selectedIndex: number }
  | {
      readonly kind: "animating";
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

export function resolveRedpacketTargetIndex(
  prizes: readonly PrizeConfig[],
  selectedIndex: number,
  outcome: DrawOutcome,
): number {
  const safeSelected = Math.max(0, Math.min(ENVELOPE_COUNT - 1, selectedIndex));
  if (prizes.length === 0) return safeSelected;
  const bound = Math.min(ENVELOPE_COUNT, prizes.length);
  if (outcome.kind === "win") {
    const idx = prizes
      .slice(0, bound)
      .findIndex((p) => p.prizeId === outcome.record.prizeId);
    if (idx >= 0) return idx;
  } else if (outcome.prizeId !== null) {
    const idx = prizes
      .slice(0, bound)
      .findIndex((p) => p.prizeId === outcome.prizeId);
    if (idx >= 0) return idx;
  }
  return safeSelected;
}

export interface RedpacketGrabControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly tearDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: RedpacketGrabState) => void;
}

export class RedpacketGrabController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly tearDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange:
    | ((state: RedpacketGrabState) => void)
    | undefined;
  private state: RedpacketGrabState = { kind: "idle", selectedIndex: 0 };
  private lastSelectedIndex = 0;
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: RedpacketGrabControllerOptions) {
    this.prizes = options.prizes.slice(0, ENVELOPE_COUNT);
    this.tearDurationMs = Math.max(
      700,
      Math.min(2500, options.tearDurationMs ?? 1100),
    );
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): RedpacketGrabState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  requestGrab(envelopeIndex?: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "animating") {
      return false;
    }
    const nextIdx =
      envelopeIndex !== undefined
        ? Math.max(0, Math.min(ENVELOPE_COUNT - 1, Math.floor(envelopeIndex)))
        : (this.lastSelectedIndex + 1) % ENVELOPE_COUNT;
    this.lastSelectedIndex = nextIdx;
    this.setState({ kind: "requesting", selectedIndex: nextIdx });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    if (this.state.kind === "animating") return false;
    this.clearTimer();
    const targetIndex = resolveRedpacketTargetIndex(
      this.prizes,
      this.lastSelectedIndex,
      command.outcome,
    );
    this.setState({
      kind: "animating",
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
    }, this.tearDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.paused = false;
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

  private setState(next: RedpacketGrabState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
