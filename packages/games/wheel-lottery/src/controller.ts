import type {
  DrawOutcome,
  GameEvent,
  PrizeConfig,
  PrizeId,
  ShellCommand,
} from "@h5-games/contract";
import {
  computeTargetWheelAngle,
  easeOutCubic,
  findPrizeSectorIndex,
  getSectorIndexAtPointer,
} from "./math.js";

export type WheelPhaseState =
  | {
      readonly kind: "idle";
      readonly angleRad: number;
    }
  | {
      readonly kind: "awaiting_draw";
      readonly angleRad: number;
    }
  | {
      readonly kind: "spinning";
      readonly angleRad: number;
      readonly startAngleRad: number;
      readonly targetAngleRad: number;
      readonly elapsedSec: number;
      readonly durationSec: number;
      readonly prizeId: PrizeId | null;
      readonly outcome: DrawOutcome;
      readonly lastSectorIndex: number;
      readonly angularVelocityRadPerSec: number;
    };

export interface WheelControllerOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly spinDurationSec?: number;
  readonly extraFullTurns?: number;
  readonly onEmit: (event: GameEvent) => void;
  readonly onPlaySfx?: (effect: "tick" | "win" | "lose") => void;
}

const DEFAULT_SPIN_DURATION_SEC = 3.2;
const DEFAULT_EXTRA_FULL_TURNS = 5;

export class WheelLotteryController {
  private readonly prizes: readonly PrizeConfig[];
  private readonly spinDurationSec: number;
  private readonly extraFullTurns: number;
  private readonly onEmit: (event: GameEvent) => void;
  private readonly onPlaySfx?: (effect: "tick" | "win" | "lose") => void;

  private state: WheelPhaseState = { kind: "idle", angleRad: 0 };
  private bulbClockSec = 0;

  constructor(options: WheelControllerOptions) {
    this.prizes = options.prizes;
    this.spinDurationSec = options.spinDurationSec ?? DEFAULT_SPIN_DURATION_SEC;
    this.extraFullTurns = options.extraFullTurns ?? DEFAULT_EXTRA_FULL_TURNS;
    this.onEmit = options.onEmit;
    this.onPlaySfx = options.onPlaySfx;
  }

  getState(): WheelPhaseState {
    return this.state;
  }

  getBulbClockSec(): number {
    return this.bulbClockSec;
  }

  getPrizes(): readonly PrizeConfig[] {
    return this.prizes;
  }

  requestDraw(): boolean {
    if (this.state.kind !== "idle") {
      return false;
    }
    this.state = {
      kind: "awaiting_draw",
      angleRad: this.state.angleRad,
    };
    this.onEmit({
      kind: "draw_request",
      source: "wheel_spin",
    });
    return true;
  }

  dispatch(command: ShellCommand): boolean {
    if (command.kind !== "reveal_draw") {
      return false;
    }
    if (this.state.kind === "spinning") {
      return false;
    }

    const sectorCount = Math.max(1, this.prizes.length);
    const sectorIndex = findPrizeSectorIndex(this.prizes, command.prizeId);
    const startAngleRad = this.state.angleRad;
    const targetAngleRad = computeTargetWheelAngle({
      currentAngleRad: startAngleRad,
      sectorIndex,
      sectorCount,
      extraFullTurns: this.extraFullTurns,
    });

    this.state = {
      kind: "spinning",
      angleRad: startAngleRad,
      startAngleRad,
      targetAngleRad,
      elapsedSec: 0,
      durationSec: this.spinDurationSec,
      prizeId: command.prizeId,
      outcome: command.outcome,
      lastSectorIndex: getSectorIndexAtPointer(startAngleRad, sectorCount),
      angularVelocityRadPerSec: 0,
    };
    return true;
  }

  step(dtSec: number): void {
    const safeDt = Math.max(0, dtSec);
    this.bulbClockSec += safeDt;

    if (this.state.kind !== "spinning") {
      return;
    }

    const nextElapsed = this.state.elapsedSec + safeDt;
    const progress =
      this.state.durationSec > 0 ? nextElapsed / this.state.durationSec : 1;
    const eased = easeOutCubic(progress);
    const nextAngle =
      this.state.startAngleRad +
      (this.state.targetAngleRad - this.state.startAngleRad) * eased;
    const velocity =
      safeDt > 0 ? (nextAngle - this.state.angleRad) / safeDt : 0;

    const sectorCount = Math.max(1, this.prizes.length);
    const currentSector = getSectorIndexAtPointer(nextAngle, sectorCount);

    if (currentSector !== this.state.lastSectorIndex) {
      this.onPlaySfx?.("tick");
    }

    if (progress >= 1) {
      const completedPrizeId = this.state.prizeId;
      const completedOutcome = this.state.outcome;
      this.state = {
        kind: "idle",
        angleRad: this.state.targetAngleRad,
      };
      this.onPlaySfx?.(completedOutcome.kind === "win" ? "win" : "lose");
      this.onEmit({
        kind: "reveal_complete",
        prizeId: completedPrizeId,
      });
      return;
    }

    this.state = {
      ...this.state,
      angleRad: nextAngle,
      elapsedSec: nextElapsed,
      lastSectorIndex: currentSector,
      angularVelocityRadPerSec: velocity,
    };
  }

  reset(): void {
    this.state = {
      kind: "idle",
      angleRad: 0,
    };
  }
}
