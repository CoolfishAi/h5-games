import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  createLotteryController,
  type CancelTimerFn,
  type DomLotteryController,
  type DomLotteryState,
} from "@h5-games/dom-kit";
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
  type MarqueePlan,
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
  private readonly onStateChange?: (state: GridLotteryState) => void;
  private readonly core: DomLotteryController;

  private state: GridLotteryState;
  private lastRingIndex = 0;
  private activePlan: MarqueePlan | null = null;
  private activeBlindBoxIndex = CENTER_CELL_INDEX;
  private destroyed = false;
  private stepTimerId: ReturnType<typeof setTimeout> | null = null;
  private pausedStepTask: PendingTimerTask | null = null;

  constructor(options: GridLotteryControllerOptions) {
    this.variant = parseGridEngineParams(options.engineParams ?? {}).variant;
    this.slots = mapPrizesToEightSlots(options.prizes);
    this.extraLaps = options.extraLaps;
    this.minStepDelayMs = options.minStepDelayMs;
    this.maxStepDelayMs = options.maxStepDelayMs;
    this.blindBoxRevealDelayMs =
      options.blindBoxRevealDelayMs ?? DEFAULT_BLIND_BOX_REVEAL_DELAY_MS;
    this.onStateChange = options.onStateChange;
    this.state = { kind: "idle", variant: this.variant };

    this.core = createLotteryController({
      durationMs: this.blindBoxRevealDelayMs,
      onEmit: (event) => {
        if (!this.destroyed) {
          options.onEmit(event);
        }
      },
      onStateChange: (next) => {
        if (!this.destroyed) {
          this.handleCoreStateChange(next);
        }
      },
      scheduleTimeout: (onDone) => this.scheduleAnimation(onDone),
    });
  }

  getVariant(): GridVariant {
    return this.variant;
  }
  getSlots(): EightGridSlots {
    return this.slots;
  }
  getState(): GridLotteryState {
    return this.state;
  }
  getLastRingIndex(): number {
    return this.lastRingIndex;
  }

  requestDraw(preferredBoxIndex?: number): boolean {
    if (this.destroyed || this.core.isPaused() || this.state.kind !== "idle") {
      return false;
    }
    const selectedIndex =
      this.variant === "blind_box" ? normalizeBoxIndex(preferredBoxIndex) : 0;
    return this.core.requestDraw(selectedIndex);
  }

  dispatch(command: ShellCommand): boolean {
    if (
      this.destroyed ||
      command.kind !== "reveal_draw" ||
      this.core.getState().kind === "animating"
    ) {
      return false;
    }
    if (this.variant === "blind_box") {
      this.activeBlindBoxIndex =
        this.state.kind === "requesting" && this.state.selectedBoxIndex !== null
          ? this.state.selectedBoxIndex
          : CENTER_CELL_INDEX;
      this.activePlan = null;
    } else {
      const targetRingIndex = findTargetRingIndex(this.slots, command.prizeId);
      this.activePlan = computeMarqueePlan({
        currentRingIndex: this.lastRingIndex,
        targetRingIndex,
        extraLaps: this.extraLaps,
        minDelayMs: this.minStepDelayMs,
        maxDelayMs: this.maxStepDelayMs,
      });
    }
    this.core.dispatch(command);
    return true;
  }

  isPaused(): boolean {
    return this.core.isPaused();
  }

  pause(): void {
    if (this.destroyed || this.core.isPaused()) {
      return;
    }
    this.core.setPaused(true);
    if (this.variant === "nine_grid" && this.stepTimerId !== null) {
      clearTimeout(this.stepTimerId);
      this.stepTimerId = null;
    }
  }

  resume(): void {
    if (this.destroyed || !this.core.isPaused()) {
      return;
    }
    this.core.setPaused(false);
    if (
      this.variant === "nine_grid" &&
      this.pausedStepTask !== null &&
      this.core.getState().kind === "animating"
    ) {
      this.scheduleStepTask(this.pausedStepTask);
    }
  }

  reset(): void {
    if (this.destroyed) {
      return;
    }
    this.lastRingIndex = 0;
    this.activePlan = null;
    this.activeBlindBoxIndex = CENTER_CELL_INDEX;
    this.core.reset();
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.activePlan = null;
    this.core.destroy();
    this.clearStepTimer();
  }

  private setState(nextState: GridLotteryState): void {
    this.state = nextState;
    if (!this.destroyed) {
      this.onStateChange?.(nextState);
    }
  }

  private clearStepTimer(): void {
    if (this.stepTimerId !== null) {
      clearTimeout(this.stepTimerId);
      this.stepTimerId = null;
    }
    this.pausedStepTask = null;
  }

  private scheduleStepTask(task: PendingTimerTask): void {
    if (this.destroyed) {
      return;
    }
    this.pausedStepTask = task;
    if (this.core.isPaused()) {
      return;
    }
    this.stepTimerId = setTimeout(() => {
      this.stepTimerId = null;
      this.pausedStepTask = null;
      if (!this.destroyed && !this.core.isPaused()) {
        task.run();
      }
    }, task.delayMs);
  }

  private handleCoreStateChange(next: DomLotteryState): void {
    switch (next.kind) {
      case "idle":
        this.setState({ kind: "idle", variant: this.variant });
        return;
      case "requesting":
        this.setState({
          kind: "requesting",
          variant: this.variant,
          selectedBoxIndex:
            this.variant === "blind_box" ? next.selectedIndex : null,
        });
        return;
      case "animating": {
        if (this.variant === "blind_box") {
          this.setState({
            kind: "animating",
            variant: "blind_box",
            activeRingIndex: null,
            activeCellIndex: this.activeBlindBoxIndex,
            selectedBoxIndex: this.activeBlindBoxIndex,
            targetRingIndex: null,
            stepIndex: 0,
            totalSteps: 1,
            prizeId: next.prizeId,
            outcome: next.outcome,
          });
          return;
        }
        const plan = this.activePlan;
        if (plan === null) {
          return;
        }
        const firstStep = plan.steps[0];
        this.setState({
          kind: "animating",
          variant: "nine_grid",
          activeRingIndex: firstStep.ringIndex,
          activeCellIndex: firstStep.cellIndex,
          selectedBoxIndex: null,
          targetRingIndex: plan.targetRingIndex,
          stepIndex: 0,
          totalSteps: plan.steps.length,
          prizeId: next.prizeId,
          outcome: next.outcome,
        });
        return;
      }
      case "revealed": {
        if (this.variant === "blind_box") {
          this.setState({
            kind: "revealed",
            variant: "blind_box",
            activeRingIndex: null,
            activeCellIndex: this.activeBlindBoxIndex,
            selectedBoxIndex: this.activeBlindBoxIndex,
            prizeId: next.prizeId,
            outcome: next.outcome,
          });
          return;
        }
        const plan = this.activePlan;
        if (plan === null) {
          return;
        }
        this.lastRingIndex = plan.targetRingIndex;
        const finalCell = RING_ORDER[plan.targetRingIndex] ?? plan.targetCellIndex;
        this.setState({
          kind: "revealed",
          variant: "nine_grid",
          activeRingIndex: plan.targetRingIndex,
          activeCellIndex: finalCell,
          selectedBoxIndex: null,
          prizeId: next.prizeId,
          outcome: next.outcome,
        });
        return;
      }
    }
  }

  private scheduleAnimation(onDone: () => void): CancelTimerFn {
    if (this.variant === "blind_box") {
      const handle = setTimeout(() => {
        this.stepTimerId = null;
        onDone();
      }, this.blindBoxRevealDelayMs);
      this.stepTimerId = handle;
      return () => {
        if (this.stepTimerId !== null) {
          clearTimeout(this.stepTimerId);
          this.stepTimerId = null;
        }
      };
    }

    const plan = this.activePlan;
    const coreState = this.core.getState();
    if (plan === null || coreState.kind !== "animating") {
      return () => {};
    }
    const { prizeId, outcome } = coreState;

    const scheduleStep = (stepIndex: number): void => {
      const step = plan.steps[stepIndex];
      if (step === undefined) {
        onDone();
        return;
      }
      const isFinalStep = stepIndex >= plan.steps.length - 1;
      this.scheduleStepTask({
        delayMs: step.delayMs,
        run: () => {
          if (this.destroyed || this.activePlan !== plan) {
            return;
          }
          if (isFinalStep) {
            onDone();
            return;
          }
          const nextIndex = stepIndex + 1;
          const nextStep = plan.steps[nextIndex];
          if (nextStep === undefined) {
            onDone();
            return;
          }
          this.setState({
            kind: "animating",
            variant: "nine_grid",
            activeRingIndex: nextStep.ringIndex,
            activeCellIndex: nextStep.cellIndex,
            selectedBoxIndex: null,
            targetRingIndex: plan.targetRingIndex,
            stepIndex: nextIndex,
            totalSteps: plan.steps.length,
            prizeId,
            outcome,
          });
          if (
            this.destroyed ||
            this.activePlan !== plan ||
            this.core.getState().kind !== "animating"
          ) {
            return;
          }
          scheduleStep(nextIndex);
        },
      });
    };

    scheduleStep(0);
    return () => {
      this.clearStepTimer();
    };
  }
}

export * from "./planner.js";
