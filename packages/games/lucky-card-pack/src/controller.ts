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

export type CardRarity = "SSR" | "SR" | "R" | "N";

export type LuckyCardPackState =
  | { readonly kind: "idle" }
  | { readonly kind: "requesting" }
  | {
      readonly kind: "ripping";
      readonly prizeId: PrizeId | null;
      readonly prizeLabel: string;
      readonly rarity: CardRarity;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly prizeId: PrizeId | null;
      readonly prizeLabel: string;
      readonly rarity: CardRarity;
      readonly outcome: DrawOutcome;
    };

export function resolveCardRarity(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
): CardRarity {
  if (outcome.kind === "miss") return "N";
  const idx = prizes.findIndex((p) => p.prizeId === outcome.record.prizeId);
  if (outcome.record.kind === "lead_capture") return "SSR";
  if (idx >= 0 && idx <= 2) return "SR";
  return "R";
}

export function resolveCardPrizeLabel(
  prizes: readonly PrizeConfig[],
  outcome: DrawOutcome,
): string {
  if (outcome.kind === "win") return outcome.record.prizeName;
  const matched =
    outcome.prizeId !== null
      ? prizes.find((p) => p.prizeId === outcome.prizeId)
      : undefined;
  return outcome.prizeName ?? matched?.name ?? outcome.message;
}

export interface LuckyCardPackControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly ripDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: LuckyCardPackState) => void;
}

export class LuckyCardPackController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly lottery: DomLotteryController;
  private readonly onStateChange: ((state: LuckyCardPackState) => void) | undefined;
  private state: LuckyCardPackState = { kind: "idle" };
  private destroyed = false;

  constructor(options: LuckyCardPackControllerOptions) {
    this.prizes = options.prizes;
    const ripDurationMs = Math.max(
      800,
      Math.min(2600, options.ripDurationMs ?? 1200),
    );
    this.onStateChange = options.onStateChange;
    this.lottery = createLotteryController({
      durationMs: ripDurationMs,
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

  getState(): LuckyCardPackState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    if (this.destroyed) return;
    this.lottery.setPaused(paused);
  }

  requestRip(): boolean {
    if (this.destroyed) return false;
    return this.lottery.requestDraw(0);
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed || command.kind !== "reveal_draw") return false;
    if (this.lottery.getState().kind === "animating") return false;
    this.lottery.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) return;
    this.lottery.reset();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.lottery.destroy();
  }

  private mapState(domState: DomLotteryState): LuckyCardPackState {
    if (domState.kind === "idle") {
      return { kind: "idle" };
    }
    if (domState.kind === "requesting") {
      return { kind: "requesting" };
    }
    const rarity = resolveCardRarity(this.prizes, domState.outcome);
    const prizeLabel = resolveCardPrizeLabel(this.prizes, domState.outcome);
    if (domState.kind === "animating") {
      return {
        kind: "ripping",
        prizeId: domState.prizeId,
        prizeLabel,
        rarity,
        outcome: domState.outcome,
      };
    }
    return {
      kind: "revealed",
      prizeId: domState.prizeId,
      prizeLabel,
      rarity,
      outcome: domState.outcome,
    };
  }

  private setState(next: LuckyCardPackState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
