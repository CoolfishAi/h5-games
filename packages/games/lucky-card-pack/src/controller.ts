import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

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
  private readonly ripDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange: ((state: LuckyCardPackState) => void) | undefined;
  private state: LuckyCardPackState = { kind: "idle" };
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: LuckyCardPackControllerOptions) {
    this.prizes = options.prizes;
    this.ripDurationMs = Math.max(
      800,
      Math.min(2600, options.ripDurationMs ?? 1200),
    );
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): LuckyCardPackState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  requestRip(): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "ripping") {
      return false;
    }
    this.setState({ kind: "requesting" });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    this.clearTimer();
    const rarity = resolveCardRarity(this.prizes, command.outcome);
    const prizeLabel = resolveCardPrizeLabel(this.prizes, command.outcome);
    this.setState({
      kind: "ripping",
      prizeId: command.prizeId,
      prizeLabel,
      rarity,
      outcome: command.outcome,
    });
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({
        kind: "revealed",
        prizeId: command.prizeId,
        prizeLabel,
        rarity,
        outcome: command.outcome,
      });
      this.onEmit({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.ripDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle" });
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

  private setState(next: LuckyCardPackState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
