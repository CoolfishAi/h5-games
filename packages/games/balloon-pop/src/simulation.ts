export type BalloonPopStatus = "idle" | "running" | "paused" | "finished";
export type BalloonKind = "normal" | "star" | "hazard";

export interface BalloonEntity {
  readonly id: number;
  readonly kind: BalloonKind;
  x: number;
  baseX: number;
  y: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  radius: number;
}

export interface BalloonConfetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  spin: number;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface BalloonPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type BalloonPopEvent =
  | {
      readonly kind: "popped";
      readonly balloonKind: "normal" | "star";
      readonly x: number;
      readonly y: number;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
    }
  | {
      readonly kind: "hazard_hit";
      readonly x: number;
      readonly y: number;
      readonly penalty: number;
      readonly appliedDelta: number;
      readonly score: number;
    }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: Readonly<Record<string, number>>;
    };

export interface BalloonPopConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly normalPoints?: number;
  readonly starPoints?: number;
  readonly hazardPenalty?: number;
  readonly spawnIntervalMs?: number;
}

export interface BalloonPopSnapshot {
  readonly status: BalloonPopStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly shakeSec: number;
  readonly balloons: readonly BalloonEntity[];
  readonly confetti: readonly BalloonConfetti[];
  readonly popups: readonly BalloonPopup[];
}

export interface BalloonPopSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  step(dtMs: number): readonly BalloonPopEvent[];
  tap(x: number, y: number): readonly BalloonPopEvent[];
  popNearestSafe(): readonly BalloonPopEvent[];
  spawnBalloonForTest(input: {
    readonly kind: BalloonKind;
    readonly x: number;
    readonly y: number;
    readonly vy?: number;
    readonly radius?: number;
  }): void;
  getSnapshot(): BalloonPopSnapshot;
}

const MAX_SCORE = 2000;

export function comboMultiplierFor(combo: number): number {
  if (combo >= 6) return 1.5;
  if (combo >= 3) return 1.2;
  return 1;
}

export function createBalloonPopSimulation(
  config: BalloonPopConfig,
): BalloonPopSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const normalPoints = config.normalPoints ?? 10;
  const starPoints = config.starPoints ?? 25;
  const hazardPenalty = config.hazardPenalty ?? 15;
  const spawnIntervalSec = (config.spawnIntervalMs ?? 580) / 1000;

  let status: BalloonPopStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let poppedNormal = 0;
  let poppedStar = 0;
  let hazardHits = 0;
  let shakeSec = 0;
  let spawnAccumSec = 0;
  let nextId = 1;
  let rngState = 0x2c1b3c6d;

  const balloons: BalloonEntity[] = [];
  const confetti: BalloonConfetti[] = [];
  const popups: BalloonPopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const CONFETTI_COLORS = ["#F472B6", "#38BDF8", "#FACC15", "#4ADE80", "#C084FC"];

  const spawnConfetti = (
    x: number,
    y: number,
    palette: readonly string[],
    count: number,
  ): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.35;
      const spd = 110 + nextRand() * 250;
      confetti.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 7 + nextRand() * 7,
        color: palette[i % palette.length] ?? "#FACC15",
        rotation: nextRand() * Math.PI * 2,
        spin: (nextRand() - 0.5) * 9,
        ageSec: 0,
        maxAgeSec: 0.62,
      });
    }
  };

  const spawnWave = (): void => {
    const count = nextRand() < 0.4 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const roll = nextRand();
      const kind: BalloonKind =
        roll < 0.18 ? "hazard" : roll < 0.38 ? "star" : "normal";
      const baseX = 95 + nextRand() * (logicalWidth - 190);
      balloons.push({
        id: nextId++,
        kind,
        x: baseX,
        baseX,
        y: logicalHeight + 70 + i * 52,
        vy: -(165 + nextRand() * 95),
        swayAmp: 16 + nextRand() * 26,
        swayFreq: 1.6 + nextRand() * 1.4,
        phase: nextRand() * Math.PI * 2,
        radius: kind === "star" ? 52 : kind === "hazard" ? 48 : 50,
      });
    }
  };

  const popAtIndex = (index: number): readonly BalloonPopEvent[] => {
    const b = balloons[index];
    if (!b) return [];
    balloons.splice(index, 1);

    if (b.kind === "hazard") {
      hazardHits += 1;
      combo = 0;
      shakeSec = 0.3;
      const prev = score;
      score = Math.max(0, score - hazardPenalty);
      const appliedDelta = score - prev;
      spawnConfetti(b.x, b.y, ["#EF4444", "#F97316", "#FACC15"], 12);
      popups.push({
        x: b.x,
        y: b.y - 16,
        text: `刺球 -${hazardPenalty}`,
        color: "#FCA5A5",
        ageSec: 0,
        maxAgeSec: 0.8,
      });
      return [
        {
          kind: "hazard_hit",
          x: b.x,
          y: b.y,
          penalty: hazardPenalty,
          appliedDelta,
          score,
        },
      ];
    }

    combo += 1;
    if (combo > maxCombo) maxCombo = combo;
    if (b.kind === "star") poppedStar += 1;
    else poppedNormal += 1;
    const basePts = b.kind === "star" ? starPoints : normalPoints;
    const mult = comboMultiplierFor(combo);
    const rawGain = Math.round(basePts * mult);
    const prev = score;
    score = Math.min(MAX_SCORE, score + rawGain);
    const appliedDelta = score - prev;

    spawnConfetti(
      b.x,
      b.y,
      b.kind === "star" ? ["#FACC15", "#FEF08A", "#FB923C"] : CONFETTI_COLORS,
      b.kind === "star" ? 14 : 10,
    );
    popups.push({
      x: b.x,
      y: b.y - 18,
      text: mult > 1 ? `+${rawGain} ×${mult}` : `+${rawGain}`,
      color: b.kind === "star" ? "#FDE047" : "#F9A8D4",
      ageSec: 0,
      maxAgeSec: 0.72,
    });
    return [
      {
        kind: "popped",
        balloonKind: b.kind,
        x: b.x,
        y: b.y,
        points: rawGain,
        appliedDelta,
        score,
        combo,
      },
    ];
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    poppedNormal = 0;
    poppedStar = 0;
    hazardHits = 0;
    shakeSec = 0;
    spawnAccumSec = 0;
    balloons.length = 0;
    confetti.length = 0;
    popups.length = 0;
  };

  return {
    start(): void {
      resetInternal();
      status = "running";
      spawnWave();
    },
    pause(): void {
      if (status === "running") status = "paused";
    },
    resume(): void {
      if (status === "paused") status = "running";
    },
    reset(): void {
      resetInternal();
      status = "idle";
    },
    tap(x: number, y: number): readonly BalloonPopEvent[] {
      if (status !== "running") return [];
      for (let i = balloons.length - 1; i >= 0; i -= 1) {
        const b = balloons[i]!;
        const hitR = b.radius + 16;
        const dx = x - b.x;
        const dy = y - b.y;
        if (dx * dx + dy * dy <= hitR * hitR) {
          return popAtIndex(i);
        }
      }
      return [];
    },
    popNearestSafe(): readonly BalloonPopEvent[] {
      if (status !== "running") return [];
      let bestIdx = -1;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < balloons.length; i += 1) {
        const b = balloons[i]!;
        if (b.kind === "hazard") continue;
        if (b.y < -20 || b.y > logicalHeight + 40) continue;
        const dist = Math.abs(b.y - logicalHeight * 0.5);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      return bestIdx >= 0 ? popAtIndex(bestIdx) : [];
    },
    spawnBalloonForTest(input): void {
      balloons.push({
        id: nextId++,
        kind: input.kind,
        x: input.x,
        baseX: input.x,
        y: input.y,
        vy: input.vy ?? -150,
        swayAmp: 0,
        swayFreq: 0,
        phase: 0,
        radius: input.radius ?? 50,
      });
    },
    step(dtMs: number): readonly BalloonPopEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);

      spawnAccumSec += dt;
      if (spawnAccumSec >= spawnIntervalSec) {
        spawnAccumSec -= spawnIntervalSec;
        spawnWave();
      }

      for (let i = balloons.length - 1; i >= 0; i -= 1) {
        const b = balloons[i]!;
        b.y += b.vy * dt;
        b.x = b.baseX + Math.sin(elapsedSec * b.swayFreq + b.phase) * b.swayAmp;
        if (b.y < -110) {
          balloons.splice(i, 1);
        }
      }

      for (let i = confetti.length - 1; i >= 0; i -= 1) {
        const c = confetti[i]!;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += 460 * dt;
        c.rotation += c.spin * dt;
        c.ageSec += dt;
        if (c.ageSec >= c.maxAgeSec) confetti.splice(i, 1);
      }

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        return [
          {
            kind: "finish",
            score,
            durationMs: Math.round(elapsedSec * 1000),
            metrics: { poppedNormal, poppedStar, hazardHits, maxCombo },
          },
        ];
      }

      return [];
    },
    getSnapshot(): BalloonPopSnapshot {
      return {
        status,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs: Math.max(0, Math.round((durationSec - elapsedSec) * 1000)),
        score,
        combo,
        maxCombo,
        shakeSec,
        balloons,
        confetti,
        popups,
      };
    },
  };
}
