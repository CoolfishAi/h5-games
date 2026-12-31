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

const DEFAULT_SELECTED_RIBBON = 3;

export class WishTreeController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly onStateChange: ((state: WishTreeState) => void) | undefined;
  private readonly core: DomLotteryController;

  private state: WishTreeState = {
    kind: "idle",
    selectedRibbon: DEFAULT_SELECTED_RIBBON,
  };
  private selectedRibbon = DEFAULT_SELECTED_RIBBON;
  private resolvedRibbon = DEFAULT_SELECTED_RIBBON;
  private resolvedDisplay: { readonly label: string; readonly imageUrl: string } = {
    label: "",
    imageUrl: "",
  };
  private destroyed = false;

  constructor(options: WishTreeControllerOptions) {
    this.prizes = options.prizes;
    this.onStateChange = options.onStateChange;
    const unfurlDurationMs = Math.max(
      800,
      Math.min(2600, options.unfurlDurationMs ?? 1200),
    );
    this.core = createLotteryController({
      durationMs: unfurlDurationMs,
      onEmit: (event) => {
        if (!this.destroyed) {
          options.onEmit(event);
        }
      },
      onStateChange: (next) => {
        if (this.destroyed) {
          return;
        }
        const mapped = this.mapState(next);
        this.state = mapped;
        this.onStateChange?.(mapped);
      },
    });
  }

  getState(): WishTreeState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.core.setPaused(paused);
  }

  requestWish(ribbonIndex?: number): boolean {
    if (this.destroyed) {
      return false;
    }
    const baseIdx =
      ribbonIndex !== undefined ? ribbonIndex : this.selectedRibbon;
    const clampedIdx = Math.max(0, Math.min(WISH_RIBBON_COUNT - 1, baseIdx));
    return this.core.requestDraw(clampedIdx);
  }

  dispatch(command: ShellCommand): boolean {
    if (
      this.destroyed ||
      command.kind !== "reveal_draw" ||
      this.core.getState().kind === "animating"
    ) {
      return false;
    }
    this.resolvedDisplay = resolveWishPrizeDisplay(
      this.prizes,
      command.outcome,
    );
    this.resolvedRibbon = resolveWishRibbonIndex(
      this.prizes,
      command.outcome,
      this.selectedRibbon,
    );
    this.core.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.selectedRibbon = DEFAULT_SELECTED_RIBBON;
    this.resolvedRibbon = DEFAULT_SELECTED_RIBBON;
    this.resolvedDisplay = { label: "", imageUrl: "" };
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.core.destroy();
  }

  private mapState(next: DomLotteryState): WishTreeState {
    switch (next.kind) {
      case "idle":
        return { kind: "idle", selectedRibbon: this.selectedRibbon };
      case "requesting":
        this.selectedRibbon = next.selectedIndex;
        return { kind: "requesting", selectedRibbon: next.selectedIndex };
      case "animating":
        return {
          kind: "unfurling",
          selectedRibbon: this.resolvedRibbon,
          prizeId: next.prizeId,
          prizeLabel: this.resolvedDisplay.label,
          prizeImageUrl: this.resolvedDisplay.imageUrl,
          outcome: next.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          selectedRibbon: this.resolvedRibbon,
          prizeId: next.prizeId,
          prizeLabel: this.resolvedDisplay.label,
          prizeImageUrl: this.resolvedDisplay.imageUrl,
          outcome: next.outcome,
        };
    }
  }
}
