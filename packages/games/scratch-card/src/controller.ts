import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  DEFAULT_REVEAL_THRESHOLD,
  ScratchCoverageGrid,
  type ScratchRect,
} from "./coverage.js";

export type ScratchPhaseState =
  | { readonly kind: "idle" }
  | { readonly kind: "requesting" }
  | {
      readonly kind: "scratching";
      readonly prizeId: PrizeId | null;
      readonly prizeTitle: string;
      readonly isWin: boolean;
      readonly outcome: DrawOutcome;
      readonly coverage: number;
    }
  | {
      readonly kind: "revealed";
      readonly prizeId: PrizeId | null;
      readonly prizeTitle: string;
      readonly isWin: boolean;
      readonly outcome: DrawOutcome;
      readonly coverage: number;
    };

export interface ScratchCardControllerOptions {
  readonly foilRect?: ScratchRect;
  readonly cols?: number;
  readonly rows?: number;
  readonly revealThreshold?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onPlaySfx?: (effect: "tick" | "win" | "lose") => void;
}

export class ScratchCardController {
  private readonly grid: ScratchCoverageGrid;
  private readonly revealThreshold: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onPlaySfx?: (effect: "tick" | "win" | "lose") => void;

  private state: ScratchPhaseState = { kind: "idle" };

  constructor(options: ScratchCardControllerOptions) {
    const threshold = options.revealThreshold ?? DEFAULT_REVEAL_THRESHOLD;
    if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 1) {
      throw new RangeError("revealThreshold must be in (0, 1]");
    }
    this.grid = new ScratchCoverageGrid({
      rect: options.foilRect,
      cols: options.cols,
      rows: options.rows,
    });
    this.revealThreshold = threshold;
    this.onEmit = options.onEmit;
    this.onPlaySfx = options.onPlaySfx;
  }

  getState(): ScratchPhaseState {
    return this.state;
  }

  getFoilRect(): ScratchRect {
    return this.grid.rect;
  }

  getRevealThreshold(): number {
    return this.revealThreshold;
  }

  requestDraw(): boolean {
    if (this.state.kind !== "idle") {
      return false;
    }
    this.state = { kind: "requesting" };
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") {
      return false;
    }
    if (this.state.kind !== "requesting" && this.state.kind !== "idle") {
      return false;
    }
    this.grid.reset();
    const isWin = command.outcome.kind === "win";
    const prizeTitle = isWin
      ? command.outcome.record.prizeName
      : command.outcome.prizeName;
    this.state = {
      kind: "scratching",
      prizeId: command.prizeId,
      prizeTitle,
      isWin,
      outcome: command.outcome,
      coverage: 0,
    };
    return true;
  }

  applyScratchPoint(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
  ): ScratchPhaseState {
    if (this.state.kind !== "scratching") {
      return this.state;
    }
    const coverage = this.grid.markStroke(x0, y0, x1, y1, radius);
    if (coverage >= this.revealThreshold) {
      return this.completeReveal(coverage);
    }
    this.state = { ...this.state, coverage };
    return this.state;
  }

  revealAll(): boolean {
    if (this.state.kind !== "scratching") {
      return false;
    }
    this.completeReveal(1);
    return true;
  }

  reset(): void {
    this.grid.reset();
    this.state = { kind: "idle" };
  }

  private completeReveal(coverage: number): ScratchPhaseState {
    if (this.state.kind !== "scratching") {
      return this.state;
    }
    const { prizeId, prizeTitle, isWin, outcome } = this.state;
    this.state = {
      kind: "revealed",
      prizeId,
      prizeTitle,
      isWin,
      outcome,
      coverage,
    };
    this.onPlaySfx?.(isWin ? "win" : "lose");
    this.onEmit({ kind: "reveal_complete", prizeId });
    return this.state;
  }
}
