import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  createLotteryController,
  type DomLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";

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
  private readonly lottery: DomLotteryController;
  private readonly onStateChange:
    | ((state: RedpacketGrabState) => void)
    | undefined;
  private state: RedpacketGrabState = { kind: "idle", selectedIndex: 0 };
  private lastSelectedIndex = 0;
  private activeTargetIndex = 0;
  private destroyed = false;

  constructor(options: RedpacketGrabControllerOptions) {
    this.prizes = options.prizes.slice(0, ENVELOPE_COUNT);
    const tearDurationMs = Math.max(
      700,
      Math.min(2500, options.tearDurationMs ?? 1100),
    );
    this.onStateChange = options.onStateChange;
    this.lottery = createLotteryController({
      durationMs: tearDurationMs,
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

  getState(): RedpacketGrabState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    if (this.destroyed) return;
    this.lottery.setPaused(paused);
  }

  requestGrab(envelopeIndex?: number): boolean {
    if (this.destroyed || this.lottery.isPaused()) return false;
    const domKind = this.lottery.getState().kind;
    if (domKind === "requesting" || domKind === "animating") {
      return false;
    }
    const nextIdx =
      envelopeIndex !== undefined
        ? Math.max(0, Math.min(ENVELOPE_COUNT - 1, Math.floor(envelopeIndex)))
        : (this.lastSelectedIndex + 1) % ENVELOPE_COUNT;
    this.lastSelectedIndex = nextIdx;
    return this.lottery.requestDraw(nextIdx);
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed || command.kind !== "reveal_draw") return false;
    if (this.lottery.getState().kind === "animating") return false;
    this.activeTargetIndex = resolveRedpacketTargetIndex(
      this.prizes,
      this.lastSelectedIndex,
      command.outcome,
    );
    this.lottery.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) return;
    this.lastSelectedIndex = 0;
    this.activeTargetIndex = 0;
    this.lottery.reset();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.lottery.destroy();
  }

  private mapState(domState: DomLotteryState): RedpacketGrabState {
    if (domState.kind === "idle") {
      return { kind: "idle", selectedIndex: 0 };
    }
    if (domState.kind === "requesting") {
      return { kind: "requesting", selectedIndex: domState.selectedIndex };
    }
    if (domState.kind === "animating") {
      return {
        kind: "animating",
        targetIndex: this.activeTargetIndex,
        prizeId: domState.prizeId,
        outcome: domState.outcome,
      };
    }
    return {
      kind: "revealed",
      targetIndex: this.activeTargetIndex,
      prizeId: domState.prizeId,
      outcome: domState.outcome,
    };
  }

  private setState(next: RedpacketGrabState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
