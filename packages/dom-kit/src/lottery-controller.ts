import type {
  DrawOutcome,
  GameEvent,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";

export type DomLotteryState =
  | { readonly kind: "idle" }
  | { readonly kind: "requesting"; readonly selectedIndex: number }
  | {
      readonly kind: "animating";
      readonly selectedIndex: number;
      readonly outcome: DrawOutcome;
      readonly prizeId: PrizeId | null;
    }
  | {
      readonly kind: "revealed";
      readonly selectedIndex: number;
      readonly outcome: DrawOutcome;
      readonly prizeId: PrizeId | null;
    };

export type CancelTimerFn = () => void;
export type ScheduleTimerFn = (callback: () => void, ms: number) => CancelTimerFn;

export interface DomLotteryControllerOptions {
  readonly durationMs?: number;
  readonly source?: "wheel_spin" | "post_game";
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: DomLotteryState) => void;
  readonly scheduleTimeout?: ScheduleTimerFn;
}

const DEFAULT_DURATION_MS = 1200;
const MIN_DURATION_MS = 300;
const MAX_DURATION_MS = 5000;

const defaultScheduleTimeout: ScheduleTimerFn = (callback, ms) => {
  const handle = setTimeout(callback, ms);
  return () => clearTimeout(handle);
};

export class DomLotteryController {
  private readonly durationMs: number;
  private readonly source: "wheel_spin" | "post_game";
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange?: (state: DomLotteryState) => void;
  private readonly scheduleTimeout: ScheduleTimerFn;

  private state: DomLotteryState = { kind: "idle" };
  private paused = false;
  private destroyed = false;
  private cancelAnimTimer: CancelTimerFn | null = null;
  private deferredReveal = false;

  constructor(options: DomLotteryControllerOptions) {
    const rawDuration = options.durationMs ?? DEFAULT_DURATION_MS;
    this.durationMs = Math.max(
      MIN_DURATION_MS,
      Math.min(MAX_DURATION_MS, Math.round(rawDuration)),
    );
    this.source = options.source ?? "wheel_spin";
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.scheduleTimeout = options.scheduleTimeout ?? defaultScheduleTimeout;
  }

  getState(): DomLotteryState {
    return this.state;
  }

  isPaused(): boolean {
    return this.paused;
  }

  requestDraw(selectedIndex = 0): boolean {
    if (this.destroyed || this.paused) {
      return false;
    }
    if (this.state.kind === "requesting" || this.state.kind === "animating") {
      return false;
    }
    this.setState({ kind: "requesting", selectedIndex });
    this.onEmit({ kind: "draw_request", source: this.source });
    return true;
  }

  dispatch(command: ShellCommand): void {
    if (this.destroyed || command.kind !== "reveal_draw") {
      return;
    }
    if (this.state.kind === "animating") {
      return;
    }
    const selectedIndex =
      this.state.kind === "idle" ? 0 : this.state.selectedIndex;
    this.clearTimer();
    this.deferredReveal = false;
    this.setState({
      kind: "animating",
      selectedIndex,
      outcome: command.outcome,
      prizeId: command.prizeId,
    });
    this.cancelAnimTimer = this.scheduleTimeout(() => {
      this.cancelAnimTimer = null;
      if (this.destroyed || this.state.kind !== "animating") {
        return;
      }
      if (this.paused) {
        this.deferredReveal = true;
        return;
      }
      this.completeReveal();
    }, this.durationMs);
  }

  setPaused(paused: boolean): void {
    if (this.destroyed || this.paused === paused) {
      return;
    }
    this.paused = paused;
    if (!paused && this.deferredReveal && this.state.kind === "animating") {
      this.deferredReveal = false;
      this.completeReveal();
    }
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.clearTimer();
    this.deferredReveal = false;
    this.setState({ kind: "idle" });
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.clearTimer();
    this.deferredReveal = false;
  }

  private completeReveal(): void {
    if (this.state.kind !== "animating") {
      return;
    }
    const { selectedIndex, outcome, prizeId } = this.state;
    this.setState({ kind: "revealed", selectedIndex, outcome, prizeId });
    this.onEmit({ kind: "reveal_complete", prizeId });
  }

  private setState(next: DomLotteryState): void {
    this.state = next;
    this.onStateChange?.(next);
  }

  private clearTimer(): void {
    if (this.cancelAnimTimer !== null) {
      const cancel = this.cancelAnimTimer;
      this.cancelAnimTimer = null;
      cancel();
    }
  }
}

export function createLotteryController(
  options: DomLotteryControllerOptions,
): DomLotteryController {
  return new DomLotteryController(options);
}
