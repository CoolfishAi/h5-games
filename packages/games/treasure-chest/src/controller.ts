import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export const CHEST_COUNT = 3;

export type TreasureChestState =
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

export function resolveTreasureChestTargetIndex(
  prizes: readonly PrizeConfig[],
  selectedIndex: number,
  outcome: DrawOutcome,
): number {
  const safeSelected = Math.max(0, Math.min(CHEST_COUNT - 1, selectedIndex));
  if (prizes.length === 0) return safeSelected;
  const targetId =
    outcome.kind === "win" ? outcome.record.prizeId : outcome.prizeId;
  if (targetId !== null) {
    const idx = prizes.findIndex((p) => p.prizeId === targetId);
    if (idx >= 0) return idx % CHEST_COUNT;
  }
  return safeSelected;
}

export interface TreasureChestControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly openDurationMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: TreasureChestState) => void;
}

export class TreasureChestController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly openDurationMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange:
    | ((state: TreasureChestState) => void)
    | undefined;
  private state: TreasureChestState = { kind: "idle", selectedIndex: 1 };
  private lastSelectedIndex = 1;
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: TreasureChestControllerOptions) {
    this.prizes = options.prizes;
    this.openDurationMs = Math.max(
      800,
      Math.min(2600, options.openDurationMs ?? 1250),
    );
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
  }

  getState(): TreasureChestState {
    return this.state;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  requestOpen(chestIndex?: number): boolean {
    if (this.paused) return false;
    if (this.state.kind === "requesting" || this.state.kind === "animating") {
      return false;
    }
    const nextIdx =
      chestIndex !== undefined
        ? Math.max(0, Math.min(CHEST_COUNT - 1, Math.floor(chestIndex)))
        : (this.lastSelectedIndex + 1) % CHEST_COUNT;
    this.lastSelectedIndex = nextIdx;
    this.setState({ kind: "requesting", selectedIndex: nextIdx });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") return false;
    if (this.state.kind === "animating") return false;
    this.clearTimer();
    const targetIndex = resolveTreasureChestTargetIndex(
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
    }, this.openDurationMs);
    return true;
  }

  reset(): void {
    this.clearTimer();
    this.paused = false;
    this.setState({ kind: "idle", selectedIndex: 1 });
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

  private setState(next: TreasureChestState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
