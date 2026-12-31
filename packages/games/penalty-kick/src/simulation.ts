export type PenaltyKickStatus = "idle" | "running" | "paused" | "finished";
export type BallPhase = "ready" | "flying" | "reloading";
export type ShotLane = "left" | "center" | "right";

export interface PenaltyGoalBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface PenaltyPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface PenaltySpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type PenaltyKickEvent =
  | {
      readonly kind: "goal";
      readonly x: number;
      readonly y: number;
      readonly corner: boolean;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly hatTrickBonus: boolean;
    }
  | {
      readonly kind: "saved";
      readonly x: number;
      readonly y: number;
      readonly score: number;
    }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: Readonly<Record<string, number>>;
    };

export interface PenaltyKickConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly cornerPoints?: number;
  readonly goalPoints?: number;
  readonly keeperSpeed?: number;
  readonly reloadMs?: number;
  readonly flightMs?: number;
}

export interface PenaltyKickSnapshot {
  readonly status: PenaltyKickStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly goalsScored: number;
  readonly savedCount: number;
  readonly goal: PenaltyGoalBounds;
  readonly keeperX: number;
  readonly keeperY: number;
  readonly keeperWidth: number;
  readonly keeperHeight: number;
  readonly keeperDir: -1 | 1;
  readonly ballPhase: BallPhase;
  readonly ballX: number;
  readonly ballY: number;
  readonly ballScale: number;
  readonly ballSpin: number;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly trailFade: number;
  readonly popups: readonly PenaltyPopup[];
  readonly sparks: readonly PenaltySpark[];
  readonly shakeSec: number;
  readonly netRippleSec: number;
  readonly netRippleMaxSec: number;
  readonly netRippleX: number;
  readonly netRippleY: number;
}

export interface PenaltyKickSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  step(dtMs: number): readonly PenaltyKickEvent[];
  shoot(targetX: number, targetY: number): boolean;
  shootLane(lane: ShotLane): boolean;
  setKeeperPositionForTest(x: number, dir?: -1 | 1): void;
  getSnapshot(): PenaltyKickSnapshot;
}

const MAX_SCORE = 2000;

export const DEFAULT_GOAL_BOUNDS: PenaltyGoalBounds = {
  left: 110,
  right: 640,
  top: 230,
  bottom: 445,
};

export function isCornerGoalX(x: number, goal: PenaltyGoalBounds): boolean {
  const width = goal.right - goal.left;
  return x < goal.left + width * 0.3 || x > goal.right - width * 0.3;
}

export function createPenaltyKickSimulation(
  config: PenaltyKickConfig,
): PenaltyKickSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const cornerPoints = config.cornerPoints ?? 30;
  const goalPoints = config.goalPoints ?? 20;
  const keeperSpeed = Math.max(80, Math.min(280, config.keeperSpeed ?? 160));
  const reloadSec = (config.reloadMs ?? 280) / 1000;
  const flightSec = (config.flightMs ?? 320) / 1000;

  const goal = DEFAULT_GOAL_BOUNDS;
  const spotX = logicalWidth * 0.5;
  const spotY = 820;
  const keeperWidth = 96;
  const keeperHeight = 112;
  const keeperY = 382;
  const keeperMinX = goal.left + 72;
  const keeperMaxX = goal.right - 72;

  let status: PenaltyKickStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let goalsScored = 0;
  let savedCount = 0;
  let keeperX = spotX;
  let keeperDir: -1 | 1 = 1;
  let ballPhase: BallPhase = "ready";
  let ballX = spotX;
  let ballY = spotY;
  let ballScale = 1;
  let ballSpin = 0;
  let shotTimeSec = 0;
  let reloadRemainSec = 0;
  let targetX = spotX;
  let targetY = 330;
  let curveOffset = 0;
  let shakeSec = 0;
  let netRippleSec = 0;
  let netRippleMaxSec = 0.45;
  let netRippleX = spotX;
  let netRippleY = 330;
  let rngState = 0x5f3759df;

  const trail: Array<{ x: number; y: number }> = [];
  const popups: PenaltyPopup[] = [];
  const sparks: PenaltySpark[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const sampleBallCurve = (u: number): { readonly x: number; readonly y: number } => {
    const ctrlX = (spotX + targetX) * 0.5 + curveOffset;
    const ctrlY = (spotY + targetY) * 0.5 - 70;
    const inv = 1 - u;
    return {
      x: inv * inv * spotX + 2 * inv * u * ctrlX + u * u * targetX,
      y: inv * inv * spotY + 2 * inv * u * ctrlY + u * u * targetY,
    };
  };

  const spawnBurst = (x: number, y: number, color: string, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.3;
      const spd = 110 + nextRand() * 210;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        radius: 5 + nextRand() * 5,
        color,
        ageSec: 0,
        maxAgeSec: 0.52,
      });
    }
  };

  const resetBall = (): void => {
    ballPhase = "ready";
    ballX = spotX;
    ballY = spotY;
    ballScale = 1;
    shotTimeSec = 0;
    reloadRemainSec = 0;
    trail.length = 0;
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    goalsScored = 0;
    savedCount = 0;
    keeperX = spotX;
    keeperDir = 1;
    shakeSec = 0;
    netRippleSec = 0;
    netRippleMaxSec = 0.45;
    netRippleX = spotX;
    netRippleY = 330;
    popups.length = 0;
    sparks.length = 0;
    resetBall();
  };

  const shoot = (rawX: number, rawY: number): boolean => {
    if (status !== "running" || ballPhase !== "ready") return false;
    targetX = Math.max(goal.left + 28, Math.min(goal.right - 28, rawX));
    targetY = Math.max(goal.top + 32, Math.min(goal.bottom - 24, rawY));
    curveOffset = (targetX - spotX) * 0.24;
    ballPhase = "flying";
    shotTimeSec = 0;
    trail.length = 0;
    trail.push({ x: spotX, y: spotY });
    return true;
  };

  const shootLane = (lane: ShotLane): boolean => {
    if (lane === "left") return shoot(goal.left + 68, goal.top + 68);
    if (lane === "right") return shoot(goal.right - 68, goal.top + 68);
    return shoot((goal.left + goal.right) * 0.5, goal.top + 96);
  };

  return {
    start(): void {
      resetInternal();
      status = "running";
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
    shoot,
    shootLane,
    setKeeperPositionForTest(x: number, dir?: -1 | 1): void {
      keeperX = Math.max(keeperMinX, Math.min(keeperMaxX, x));
      if (dir) keeperDir = dir;
    },
    step(dtMs: number): readonly PenaltyKickEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);
      netRippleSec = Math.max(0, netRippleSec - dt);

      const events: PenaltyKickEvent[] = [];

      // Patrol goalkeeper smoothly
      keeperX += keeperDir * keeperSpeed * dt;
      if (keeperX >= keeperMaxX) {
        keeperX = keeperMaxX;
        keeperDir = -1;
      } else if (keeperX <= keeperMinX) {
        keeperX = keeperMinX;
        keeperDir = 1;
      }

      if (ballPhase === "flying") {
        const prevT = Math.min(1, shotTimeSec / flightSec);
        shotTimeSec += dt;
        const t = Math.min(1, shotTimeSec / flightSec);
        if (t - prevT > 0.25) {
          const steps = 4;
          for (let s = 1; s < steps; s += 1) {
            const sample = sampleBallCurve(prevT + ((t - prevT) * s) / steps);
            trail.push({ x: sample.x, y: sample.y });
          }
        }
        const pos = sampleBallCurve(t);
        ballX = pos.x;
        ballY = pos.y;
        ballScale = 1 - t * 0.42;
        ballSpin += dt * 18;
        trail.push({ x: ballX, y: ballY });
        while (trail.length > 14) trail.shift();

        if (t >= 1) {
          const hitKeeper = Math.abs(targetX - keeperX) <= keeperWidth * 0.56;
          if (hitKeeper) {
            savedCount += 1;
            combo = 0;
            shakeSec = 0.22;
            spawnBurst(ballX, ballY, "#94A3B8", 8);
            popups.push({
              x: ballX,
              y: ballY - 26,
              text: "扑救!",
              color: "#FCA5A5",
              ageSec: 0,
              maxAgeSec: 0.72,
            });
            events.push({ kind: "saved", x: ballX, y: ballY, score });
          } else {
            goalsScored += 1;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            const corner = isCornerGoalX(targetX, goal);
            const hatTrickBonus = corner && combo >= 3;
            const rawPts =
              (corner ? cornerPoints : goalPoints) + (hatTrickBonus ? 5 : 0);
            const prevScore = score;
            score = Math.min(MAX_SCORE, score + rawPts);
            const appliedDelta = score - prevScore;
            if (corner) {
              shakeSec = hatTrickBonus ? 0.26 : 0.2;
            }
            netRippleMaxSec = corner ? 0.52 : 0.42;
            netRippleSec = netRippleMaxSec;
            netRippleX = targetX;
            netRippleY = targetY;
            spawnBurst(
              ballX,
              ballY,
              corner ? "#FACC15" : "#4ADE80",
              corner ? 14 : 10,
            );
            popups.push({
              x: ballX,
              y: ballY - 28,
              text: corner ? `+${rawPts} 死角绝杀!` : `+${rawPts} 破门!`,
              color: corner ? "#FDE047" : "#86EFAC",
              ageSec: 0,
              maxAgeSec: 0.82,
            });
            if (hatTrickBonus) {
              popups.push({
                x: ballX,
                y: ballY - 72,
                text: `x${combo} 帽子戏法`,
                color: "#FB923C",
                ageSec: 0,
                maxAgeSec: 0.82,
              });
            } else if (combo >= 2) {
              popups.push({
                x: ballX,
                y: ballY - 70,
                text: `x${combo} 连进`,
                color: "#38BDF8",
                ageSec: 0,
                maxAgeSec: 0.76,
              });
            }
            events.push({
              kind: "goal",
              x: ballX,
              y: ballY,
              corner,
              points: rawPts,
              appliedDelta,
              score,
              combo,
              hatTrickBonus,
            });
          }
          ballPhase = "reloading";
          reloadRemainSec = reloadSec;
        }
      } else if (ballPhase === "reloading") {
        reloadRemainSec -= dt;
        if (reloadRemainSec <= 0) {
          resetBall();
        }
      }

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i]!;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 420 * dt;
        s.ageSec += dt;
        if (s.ageSec >= s.maxAgeSec) sparks.splice(i, 1);
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        events.push({
          kind: "finish",
          score,
          durationMs: Math.round(elapsedSec * 1000),
          metrics: { goalsScored, savedCount, maxCombo },
        });
      }

      return events;
    },
    getSnapshot(): PenaltyKickSnapshot {
      const trailFade =
        ballPhase === "reloading"
          ? Math.max(0, reloadRemainSec / Math.max(0.01, reloadSec))
          : 1;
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
        goalsScored,
        savedCount,
        goal,
        keeperX,
        keeperY,
        keeperWidth,
        keeperHeight,
        keeperDir,
        ballPhase,
        ballX,
        ballY,
        ballScale,
        ballSpin,
        trail,
        trailFade,
        popups,
        sparks,
        shakeSec,
        netRippleSec,
        netRippleMaxSec,
        netRippleX,
        netRippleY,
      };
    },
  };
}
