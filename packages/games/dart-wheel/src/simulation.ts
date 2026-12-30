export type DartWheelPhase = "idle" | "requesting" | "animating" | "revealed";

export interface DartPrizeSlot {
  readonly prizeId: string;
  readonly label: string;
  readonly isMiss: boolean;
}

export interface BalloonNode {
  readonly index: number;
  readonly prizeId: string;
  readonly label: string;
  readonly isMiss: boolean;
  readonly baseX: number;
  readonly baseY: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly color: string;
  readonly bobPhase: number;
  readonly popped: boolean;
}

export interface DartConfetti {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly size: number;
  readonly color: string;
  readonly ageSec: number;
  readonly maxAgeSec: number;
}

export interface DartWheelSimConfig {
  readonly prizes: readonly DartPrizeSlot[];
  readonly throwDurationMs?: number;
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
}

export interface DartWheelSnapshot {
  readonly phase: DartWheelPhase;
  readonly paused: boolean;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly balloons: readonly BalloonNode[];
  readonly targetBalloonIndex: number;
  readonly activePrizeId: string | null;
  readonly outcome: "win" | "miss" | null;
  readonly dartX: number;
  readonly dartY: number;
  readonly dartAngle: number;
  readonly dartScale: number;
  readonly progress: number;
  readonly confetti: readonly DartConfetti[];
  readonly clockSec: number;
}

export type DartWheelStepEvent =
  | { readonly kind: "balloon_pop"; readonly x: number; readonly y: number }
  | { readonly kind: "reveal_complete"; readonly prizeId: string | null };

export interface DartWheelSimulation {
  requestThrow(): boolean;
  beginThrow(prizeId: string | null, outcome: "win" | "miss"): boolean;
  step(dtMs: number): readonly DartWheelStepEvent[];
  setPaused(paused: boolean): void;
  reset(): void;
  getSnapshot(): DartWheelSnapshot;
}

const BALLOON_COUNT = 9;
const START_X = 375;
const START_Y = 918;
const BALLOON_COLORS = [
  "#F43F5E",
  "#F59E0B",
  "#8B5CF6",
  "#06B6D4",
  "#EC4899",
  "#10B981",
  "#FB7185",
  "#FACC15",
  "#38BDF8",
] as const;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function buildBalloons(prizes: readonly DartPrizeSlot[]): BalloonNode[] {
  const safePrizes: readonly DartPrizeSlot[] =
    prizes.length > 0
      ? prizes
      : [{ prizeId: "default-miss", label: "谢谢参与", isMiss: true }];
  const cols = 3;
  const colSpacing = 178;
  const rowSpacing = 166;
  const startX = 197;
  const startY = 238;

  const nodes: BalloonNode[] = [];
  for (let i = 0; i < BALLOON_COUNT; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const prize = safePrizes[i % safePrizes.length]!;
    nodes.push({
      index: i,
      prizeId: prize.prizeId,
      label: prize.label,
      isMiss: prize.isMiss,
      baseX: startX + col * colSpacing,
      baseY: startY + row * rowSpacing,
      radiusX: 60,
      radiusY: 70,
      color: prize.isMiss ? "#475569" : BALLOON_COLORS[i % BALLOON_COLORS.length]!,
      bobPhase: i * 0.72,
      popped: false,
    });
  }
  return nodes;
}

function resolveTargetBalloonIndex(
  balloons: readonly BalloonNode[],
  prizeId: string | null,
  outcome: "win" | "miss",
  throwCount: number,
): number {
  if (prizeId !== null) {
    const matches = balloons
      .filter((b) => b.prizeId === prizeId)
      .map((b) => b.index);
    if (matches.length > 0) {
      return matches[throwCount % matches.length]!;
    }
  }
  if (outcome === "miss") {
    const missMatches = balloons.filter((b) => b.isMiss).map((b) => b.index);
    if (missMatches.length > 0) {
      return missMatches[throwCount % missMatches.length]!;
    }
  }
  const winMatches = balloons.filter((b) => !b.isMiss).map((b) => b.index);
  if (winMatches.length > 0) {
    return winMatches[throwCount % winMatches.length]!;
  }
  return 0;
}

export function createDartWheelSimulation(
  config: DartWheelSimConfig,
): DartWheelSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const throwDurationMs = clamp(config.throwDurationMs ?? 1000, 700, 2400);

  let balloons = buildBalloons(config.prizes);
  let phase: DartWheelPhase = "idle";
  let paused = false;
  let targetBalloonIndex = 4;
  let activePrizeId: string | null = null;
  let outcome: "win" | "miss" | null = null;
  let elapsedMs = 0;
  let poppedEmitted = false;
  let dartX = START_X;
  let dartY = START_Y;
  let dartAngle = -Math.PI * 0.5;
  let dartScale = 1;
  let clockSec = 0;
  let throwCount = 0;
  let confetti: DartConfetti[] = [];

  const spawnConfetti = (x: number, y: number, primary: string): void => {
    const palette = [primary, "#FACC15", "#FFFFFF", "#38BDF8", "#FB7185"];
    for (let i = 0; i < 24; i += 1) {
      const ang = (Math.PI * 2 * i) / 24 + (clockSec % 0.7);
      const spd = 110 + (i % 4) * 58;
      confetti.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 120,
        size: 6 + (i % 3) * 3,
        color: palette[i % palette.length]!,
        ageSec: 0,
        maxAgeSec: 0.75,
      });
    }
  };

  return {
    requestThrow(): boolean {
      if (paused) return false;
      if (phase !== "idle" && phase !== "revealed") return false;
      // Restore balloons for the new throw
      balloons = balloons.map((b) => (b.popped ? { ...b, popped: false } : b));
      phase = "requesting";
      dartX = START_X;
      dartY = START_Y;
      dartAngle = -Math.PI * 0.5;
      dartScale = 1;
      return true;
    },

    beginThrow(prizeId: string | null, nextOutcome: "win" | "miss"): boolean {
      if (phase === "animating") return false;
      throwCount += 1;
      balloons = balloons.map((b) => (b.popped ? { ...b, popped: false } : b));
      targetBalloonIndex = resolveTargetBalloonIndex(
        balloons,
        prizeId,
        nextOutcome,
        throwCount,
      );
      activePrizeId = prizeId;
      outcome = nextOutcome;
      elapsedMs = 0;
      poppedEmitted = false;
      dartX = START_X;
      dartY = START_Y;
      dartAngle = -Math.PI * 0.5;
      dartScale = 1.05;
      phase = "animating";
      return true;
    },

    step(dtMs: number): readonly DartWheelStepEvent[] {
      const safeDtMs = Math.max(0, dtMs);
      const dtSec = safeDtMs / 1000;
      if (paused) return [];

      clockSec += dtSec;

      confetti = confetti
        .map((c) => ({
          ...c,
          x: c.x + c.vx * dtSec,
          y: c.y + c.vy * dtSec,
          vy: c.vy + 420 * dtSec,
          ageSec: c.ageSec + dtSec,
        }))
        .filter((c) => c.ageSec < c.maxAgeSec);

      if (phase !== "animating") {
        return [];
      }

      const events: DartWheelStepEvent[] = [];
      elapsedMs += safeDtMs;
      const progress = clamp(elapsedMs / throwDurationMs, 0, 1);
      const flightT = clamp(progress / 0.72, 0, 1);
      const target = balloons[targetBalloonIndex]!;
      const bobY = Math.sin(clockSec * 2.5 + target.bobPhase) * 8;
      const tx = target.baseX;
      const ty = target.baseY + bobY;

      // Parabolic arc toward target balloon
      const arcLift = Math.sin(flightT * Math.PI) * 95;
      dartX = START_X + (tx - START_X) * flightT;
      dartY = START_Y + (ty - START_Y) * flightT - arcLift;
      const dx = tx - START_X;
      const dy = ty - START_Y;
      const baseAngle = Math.atan2(dy, dx);
      dartAngle =
        flightT < 1 ? baseAngle + (1 - flightT) * Math.PI * 2 : baseAngle;
      dartScale = 1.15 - flightT * 0.4;

      if (flightT >= 1 && !poppedEmitted) {
        poppedEmitted = true;
        balloons = balloons.map((b) =>
          b.index === targetBalloonIndex ? { ...b, popped: true } : b,
        );
        spawnConfetti(tx, ty, target.isMiss ? "#94A3B8" : target.color);
        events.push({ kind: "balloon_pop", x: tx, y: ty });
      }

      if (progress >= 1) {
        dartX = tx;
        dartY = ty;
        phase = "revealed";
        events.push({ kind: "reveal_complete", prizeId: activePrizeId });
      }

      return events;
    },

    setPaused(nextPaused: boolean): void {
      paused = nextPaused;
    },

    reset(): void {
      phase = "idle";
      paused = false;
      activePrizeId = null;
      outcome = null;
      elapsedMs = 0;
      poppedEmitted = false;
      dartX = START_X;
      dartY = START_Y;
      dartAngle = -Math.PI * 0.5;
      dartScale = 1;
      confetti = [];
      balloons = balloons.map((b) => (b.popped ? { ...b, popped: false } : b));
    },

    getSnapshot(): DartWheelSnapshot {
      return {
        phase,
        paused,
        logicalWidth,
        logicalHeight,
        balloons,
        targetBalloonIndex,
        activePrizeId,
        outcome,
        dartX,
        dartY,
        dartAngle,
        dartScale,
        progress:
          phase === "animating"
            ? clamp(elapsedMs / throwDurationMs, 0, 1)
            : phase === "revealed"
              ? 1
              : 0,
        confetti,
        clockSec,
      };
    },
  };
}
