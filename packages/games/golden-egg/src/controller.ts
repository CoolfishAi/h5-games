import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  createLotteryController,
  type DomLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";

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
  private readonly rng: () => number;
  private readonly onStateChange?: (state: GoldenEggState) => void;
  private readonly core: DomLotteryController;

  private state: GoldenEggState;
  private destroyed = false;

  constructor(options: GoldenEggControllerOptions = {}) {
    this.eggCount = Math.min(6, Math.max(3, Math.round(options.eggCount ?? 3)));
    const crackDurationMs = Math.min(
      4000,
      Math.max(400, Math.round(options.crackDurationMs ?? 1100)),
    );
    this.rng = options.rng ?? (() => Math.random());
    this.onStateChange = options.onStateChange;
    this.state = { kind: "idle", eggCount: this.eggCount };
    this.core = createLotteryController({
      durationMs: crackDurationMs,
      onEmit: (event) => {
        if (!this.destroyed) {
          options.onEmit?.(event);
        }
      },
      onStateChange: (domState) => {
        if (this.destroyed) {
          return;
        }
        const next = this.mapDomState(domState);
        this.state = next;
        this.onStateChange?.(next);
      },
    });
  }

  getState(): GoldenEggState {
    return this.state;
  }

  isPaused(): boolean {
    return this.core.isPaused();
  }

  setPaused(paused: boolean): void {
    if (this.destroyed) {
      return;
    }
    this.core.setPaused(paused);
  }

  smashEgg(preferredIndex?: number): boolean {
    if (this.destroyed || this.core.isPaused()) {
      return false;
    }
    const kind = this.core.getState().kind;
    if (kind === "requesting" || kind === "animating") {
      return false;
    }

    const index =
      preferredIndex !== undefined &&
      Number.isInteger(preferredIndex) &&
      preferredIndex >= 0 &&
      preferredIndex < this.eggCount
        ? preferredIndex
        : Math.floor(this.rng() * this.eggCount) % this.eggCount;

    return this.core.requestDraw(index);
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed) {
      return false;
    }
    if (
      command.kind !== "reveal_draw" ||
      this.core.getState().kind !== "requesting"
    ) {
      return false;
    }
    this.core.dispatch(command);
    return true;
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.core.destroy();
  }

  private mapDomState(domState: DomLotteryState): GoldenEggState {
    switch (domState.kind) {
      case "idle":
        return { kind: "idle", eggCount: this.eggCount };
      case "requesting":
        return {
          kind: "requesting",
          eggCount: this.eggCount,
          selectedEggIndex: domState.selectedIndex,
        };
      case "animating":
        return {
          kind: "cracking",
          eggCount: this.eggCount,
          selectedEggIndex: domState.selectedIndex,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      case "revealed":
        return {
          kind: "revealed",
          eggCount: this.eggCount,
          selectedEggIndex: domState.selectedIndex,
          prizeId: domState.prizeId,
          outcome: domState.outcome,
        };
      default: {
        const _exhaustive: never = domState;
        return _exhaustive;
      }
    }
  }
}
