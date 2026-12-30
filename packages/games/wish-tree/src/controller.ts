import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export const WISH_RIBBON_COUNT = 8;

export type WishTreeState =
  | { readonly kind: "idle"; readonly selectedRibbon: number }
  | { readonly kind: "requesting"; readonly selectedRibbon: number }
  | {
      readonly kind: "unfurling";
      readonly selectedRibbon: number;
      readonly prizeId: PrizeId | null;
      readonly prizeLabel: string;
      readonly prizeImageUrl: string;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly selectedRibbon: number;
      readonly prizeId: PrizeId | null;
      readonly prizeLabel: string;
      readonly prizeImageUrl: string;
      readonly outcome: DrawOutcome;
    };

export function resolveWishPrizeDisplay(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
): { readonly label: string; readonly imageUrl: string } {
  if (outcome.kind === "win") {
    return {
      label: outcome.record.prizeName,
      imageUrl: outcome.record.prizeImageUrl,
    };
  }
  const matched =
    outcome.prizeId !== null
      ? prizes.find((p) => p.prizeId === outcome.prizeId)
      : undefined;
  return {
    label: outcome.prizeName ?? matched?.name ?? outcome.message,
    imageUrl: matched?.imageUrl ?? "",
  };
}

export function resolveWishRibbonIndex(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
  requestedRibbon: number,
): number {
  const safeReq = Math.max(0, Math.min(WISH_RIBBON_COUNT - 1, requestedRibbon));
  if (outcome.kind === "win") {
    const idx = prizes.findIndex((p) => p.prizeId === outcome.record.prizeId);
    return idx >= 0 ? safeReq : safeReq;
  }
  return safeReq;
}

export interface WishTreeControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly unfurlDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: WishTreeState) => void;
}

export class WishTreeController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly unfurlDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: WishTreeState) => void) | undefined;
  private state: WishTreeState = { kind: "idle", selectedRibbon: 3 };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: WishTreeControllerOptions) {
    this.prizes = options.prizes;
    this.unfurlDurationMs = Math.max(
      800,
      Math.min(2600, options.unfurlDurationMs ?? 1200),
    );
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): WishTreeState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  requestWish(ribbonIndex?: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "unfurling") {
      return false;
    }
    const baseIdx =
      ribbonIndex !== undefined ? ribbonIndex : this.state.selectedRibbon;
    const clampedIdx = Math.max(0, Math.min(WISH_RIBBON_COUNT - 1, baseIdx));
    this.setState({ kind: "requesting", selectedRibbon: clampedIdx });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    this.clearTimer();
    const display = resolveWishPrizeDisplay(this.prizes, command.outcome);
    const selectedRibbon = resolveWishRibbonIndex(
      this.prizes,
      command.outcome,
      this.state.selectedRibbon,
    );
    this.setState({
      kind: "unfurling",
      selectedRibbon,
      prizeId: command.prizeId,
      prizeLabel: display.label,
      prizeImageUrl: display.imageUrl,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        selectedRibbon,
        prizeId: command.prizeId,
        prizeLabel: display.label,
        prizeImageUrl: display.imageUrl,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.unfurlDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", selectedRibbon: 3 });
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

  private setState(next: WishTreeState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
