import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  CENTER_CELL_INDEX,
  GRID_CELL_COUNT,
  RING_ORDER,
  computeMarqueePlan,
  findTargetRingIndex,
  mapPrizesToEightSlots,
  parseGridEngineParams,
  type EightGridSlots,
  type GridVariant,
} from "./planner.js";

export type GridLotteryState =
  | {
      readonly kind: "idle";
      readonly variant: GridVariant;
    }
  | {
      readonly kind: "requesting";
      readonly variant: GridVariant;
      readonly selectedBoxIndex: number | null;
    }
  | {
      readonly kind: "animating";
      readonly variant: GridVariant;
      readonly activeRingIndex: number | null;
      readonly activeCellIndex: number;
      readonly selectedBoxIndex: number | null;
      readonly targetRingIndex: number | null;
      readonly stepIndex: number;
      readonly totalSteps: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    }
  | {
      readonly kind: "revealed";
      readonly variant: GridVariant;
      readonly activeRingIndex: number | null;
      readonly activeCellIndex: number;
      readonly selectedBoxIndex: number | null;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
    };

export interface GridLotteryControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly engineParams?: Readonly<Record<string, unknown>>;
  readonly extraLaps?: number;
  readonly minStepDelayMs?: number;
  readonly maxStepDelayMs?: number;
  readonly blindBoxRevealDelayMs?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onStateChange?: (state: GridLotteryState) => void;
}

const DEFAULT_BLIND_BOX_REVEAL_DELAY_MS = 650;

interface PendingTimerTask {
  readonly delayMs: number;
  readonly run: () => void;
}

function normalizeBoxIndex(preferredBoxIndex: number | undefined): number {
  if (
    preferredBoxIndex !== undefined &&
    Number.isInteger(preferredBoxIndex) &&
    preferredBoxIndex >= 0 &&
    preferredBoxIndex < GRID_CELL_COUNT
  ) {
    return preferredBoxIndex;
  }
  return CENTER_CELL_INDEX;
}

export class GridLotteryController {
  private readonly variant: GridVariant;
  private readonly slots: EightGridSlots;
  private readonly extraLaps?: number;
  private readonly minStepDelayMs?: number;
  private readonly maxStepDelayMs?: number;
  private readonly blindBoxRevealDelayMs: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onStateChange?: (state: GridLotteryState) => void;

  private state: GridLotteryState;
  private lastRingIndex = 0;
  private paused = false;
  private destroyed = false;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private pausedTask: PendingTimerTask | null = null;

  constructor(options: GridLotteryControllerOptions) {
    this.variant = parseGridEngineParams(options.engineParams ?? {}).variant;
    this.slots = mapPrizesToEightSlots(options.prizes);
    this.extraLaps = options.extraLaps;
    this.minStepDelayMs = options.minStepDelayMs;
    this.maxStepDelayMs = options.maxStepDelayMs;
    this.blindBoxRevealDelayMs =
      options.blindBoxRevealDelayMs ?? DEFAULT_BLIND_BOX_REVEAL_DELAY_MS;
    this.onEmit = options.onEmit;
    this.onStateChange = options.onStateChange;
    this.state = { kind: "idle", variant: this.variant };
  }

  getVariant(): GridVariant { return this.variant; }
  getSlots(): EightGridSlots { return this.slots; }
  getState(): GridLotteryState { return this.state; }
  getLastRingIndex(): number { return this.lastRingIndex; }

  requestDraw(preferredBoxIndex?: number): boolean {
    if (this.destroyed || this.paused || this.state.kind !== "idle") {
      return false;
    }
    const selectedBoxIndex =
      this.variant === "blind_box" ? normalizeBoxIndex(preferredBoxIndex) : null;
    this.setState({ kind: "requesting", variant: this.variant, selectedBoxIndex });
    this.onEmit({ kind: "draw_request", source: "wheel_spin" });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (this.destroyed || command.kind !== "reveal_draw" || this.state.kind === "animating") {
      return false;
    }
    this.clearScheduledTimer();
    if (this.variant === "blind_box") {
      this.startBlindBoxReveal(command.prizeId, command.outcome);
    } else {
      this.startMarqueeReveal(command.prizeId, command.outcome);
    }
    return true;
  }

  pause(): void {
    if (this.destroyed || this.paused) {
      return;
    }
    this.paused = true;
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  resume(): void {
    if (this.destroyed || !this.paused) {
      return;
    }
    this.paused = false;
    if (this.pausedTask !== null) {
      this.scheduleTask(this.pausedTask);
    }
  }

  reset(): void {
    this.clearScheduledTimer();
    this.paused = false;
    this.lastRingIndex = 0;
    this.setState({ kind: "idle", variant: this.variant });
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.clearScheduledTimer();
  }

  private setState(nextState: GridLotteryState): void {
    this.state = nextState;
    if (!this.destroyed) {
      this.onStateChange?.(nextState);
    }
  }

  private clearScheduledTimer(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.pausedTask = null;
  }

  private scheduleTask(task: PendingTimerTask): void {
    if (this.destroyed) {
      return;
    }
    this.pausedTask = task;
    if (this.paused) {
      return;
    }
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.pausedTask = null;
      if (!this.destroyed && !this.paused) {
        task.run();
      }
    }, task.delayMs);
  }

  private startMarqueeReveal(prizeId: PrizeId | null, outcome: DrawOutcome): void {
    const targetRingIndex = findTargetRingIndex(this.slots, prizeId);
    const plan = computeMarqueePlan({
      currentRingIndex: this.lastRingIndex,
      targetRingIndex,
      extraLaps: this.extraLaps,
      minDelayMs: this.minStepDelayMs,
      maxDelayMs: this.maxStepDelayMs,
    });

    const advanceToStep = (stepIndex: number): void => {
      const step = plan.steps[stepIndex];
      if (step === undefined) {
        return;
      }
      this.setState({
        kind: "animating",
        variant: "nine_grid",
        activeRingIndex: step.ringIndex,
        activeCellIndex: step.cellIndex,
        selectedBoxIndex: null,
        targetRingIndex: plan.targetRingIndex,
        stepIndex,
        totalSteps: plan.steps.length,
        prizeId,
        outcome,
      });

      const isFinalStep = stepIndex >= plan.steps.length - 1;
      this.scheduleTask({
        delayMs: step.delayMs,
        run: () => {
          if (isFinalStep) {
            this.lastRingIndex = plan.targetRingIndex;
            const finalCell = RING_ORDER[plan.targetRingIndex] ?? plan.targetCellIndex;
            this.setState({
              kind: "revealed",
              variant: "nine_grid",
              activeRingIndex: plan.targetRingIndex,
              activeCellIndex: finalCell,
              selectedBoxIndex: null,
              prizeId,
              outcome,
            });
            this.onEmit({ kind: "reveal_complete", prizeId });
            return;
          }
          advanceToStep(stepIndex + 1);
        },
      });
    };

    advanceToStep(0);
  }

  private startBlindBoxReveal(prizeId: PrizeId | null, outcome: DrawOutcome): void {
    const boxIndex =
      this.state.kind === "requesting" && this.state.selectedBoxIndex !== null
        ? this.state.selectedBoxIndex
        : CENTER_CELL_INDEX;
    this.setState({
      kind: "animating",
      variant: "blind_box",
      activeRingIndex: null,
      activeCellIndex: boxIndex,
      selectedBoxIndex: boxIndex,
      targetRingIndex: null,
      stepIndex: 0,
      totalSteps: 1,
      prizeId,
      outcome,
    });
    this.scheduleTask({
      delayMs: this.blindBoxRevealDelayMs,
      run: () => {
        this.setState({
          kind: "revealed",
          variant: "blind_box",
          activeRingIndex: null,
          activeCellIndex: boxIndex,
          selectedBoxIndex: boxIndex,
          prizeId,
          outcome,
        });
        this.onEmit({ kind: "reveal_complete", prizeId });
      },
    });
  }
}

export * from "./planner.js";
