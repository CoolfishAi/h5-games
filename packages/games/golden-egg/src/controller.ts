import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export type GoldenEggState =
  | { readonly kind: "idle"; readonly eggCount: number }
  | {
      readonly kind: "requesting";
      readonly eggCount: number;
      readonly selectedEggIndex: number;
    }
  | {
      readonly kind: "cracking";
      readonly eggCount: number;
      readonly selectedEggIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly eggCount: number;
      readonly selectedEggIndex: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export interface GoldenEggControllerOptions {
  readonly eggCount?: number;
  readonly crackDurationMs?: number;
  readonly rng?: () => number;
  readonly onEmit?: (event: GameEvent) => void;
  readonly onStateChange?: (state: GoldenEggState) => void;
}

export class GoldenEggController {
  private readonly eggCount: number;
  private readonly crackDurationMs: number;
  private readonly rng: () => number;
  private readonly onEmit?: (event: GameEvent) => void;
  private readonly onStateChange?: (state: GoldenEggState) => void;

  private state: GoldenEggState;
  private crackTimerId: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(options: GoldenEggControllerOptions = {}) {
    this.eggCount = Math.min(6, Math.max(3, Math.round(options.eggCount ?? 3)));
    this.crackDurationMs = Math.min(
      4000,
      Math.max(400, Math.round(options.crackDurationMs ?? 1100)),
    );
    this.rng = options.rng ?? (() => Math.random());
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.state = { kind: "idle", eggCount: this.eggCount };
  }

  getState(): GoldenEggState {
    return this.state;
  }

  smashEgg(preferredIndex?: number): boolean {
    if (this.destroyed) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "cracking") {
      return false;
    }

    const index =
      preferredIndex !== undefined &&
      Number.isInteger(preferredIndex) &&
      preferredIndex >= 0 &&
      preferredIndex < this.eggCount
        ? preferredIndex
        : Math.floor(this.rng() * this.eggCount) % this.eggCount;

    this.setState({
      kind: "requesting",
      eggCount: this.eggCount,
      selectedEggIndex: index,
    });
    this.onEmit?.({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed) {
      return false;
    }
    if (command.kind !== "reveal_draw") {
      return false;
    }
    if (this.state.kind !== "requesting") {
      return false;
    }

    const selectedEggIndex = this.state.selectedEggIndex;
    this.setState({
      kind: "cracking",
      eggCount: this.eggCount,
      selectedEggIndex,
      prizeId: command.prizeId,
      outcome: command.outcome,
    });

    this.clearTimer();
    this.crackTimerId = setTimeout(() => {
      this.crackTimerId = null;
      if (this.destroyed || this.state.kind !== "cracking") {
        return;
      }
      this.setState({
        kind: "revealed",
        eggCount: this.eggCount,
        selectedEggIndex,
        prizeId: command.prizeId,
        outcome: command.outcome,
      });
      this.onEmit?.({ kind: "reveal_complete", prizeId: command.prizeId });
    }, this.crackDurationMs);

    return true;
  }

  reset(): void {
    this.clearTimer();
    this.setState({ kind: "idle", eggCount: this.eggCount });
  }

  destroy(): void {
    this.destroyed = true;
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.crackTimerId !== null) {
      clearTimeout(this.crackTimerId);
      this.crackTimerId = null;
    }
  }

  private setState(next: GoldenEggState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}
