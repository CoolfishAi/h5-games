export type BasketballShotStatus = "idle" | "running" | "paused" | "finished";
export type ShotPhase = "ready" | "flying" | "reloading";
export type ShotKind = "swish" | "bank";

export interface BasketballPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type BasketballShotEvent =
  | {
      readonly kind: "scored";
      readonly shotKind: ShotKind;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
    }
  | { readonly kind: "missed"; readonly x: number; readonly y: number }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: Readonly<Record<string, number>>;
    };

export interface BasketballShotConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly swishPoints?: number;
  readonly bankPoints?: number;
  readonly hoopMoveSpeed?: number;
}

export interface BasketballShotSnapshot {
  readonly status: BasketballShotStatus;
  readonly shotPhase: ShotPhase;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly hoopX: number;
  readonly hoopY: number;
  readonly rimRadius: number;
  readonly netRippleSec: number;
  readonly ballX: number;
  readonly ballY: number;
  readonly ballScale: number;
  readonly ballRotation: number;
  readonly ballBehindRim: boolean;
  readonly dragAimDx: number | null;
  readonly popups: readonly BasketballPopup[];
}

export interface BasketballShotSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  setDragAim(dx: number | null): void;
  shoot(aimDx: number, power?: number): boolean;
  quickShoot(): boolean;
  step(dtMs: number): readonly BasketballShotEvent[];
  getSnapshot(): BasketballShotSnapshot;
}

const MAX_SCORE = 2000;
const START_X = 375;
const START_Y = 825;
const HOOP_Y = 338;
const RIM_RADIUS = 72;
const FLIGHT_DURATION_SEC = 0.72;
const RELOAD_DURATION_SEC = 0.22;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function createBasketballShotSimulation(
  config: BasketballShotConfig,
): BasketballShotSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const swishPoints = config.swishPoints ?? 20;
  const bankPoints = config.bankPoints ?? 15;
  const hoopMoveSpeed = Math.max(0, config.hoopMoveSpeed ?? 110);

  let status: BasketballShotStatus = "idle";
  let shotPhase: ShotPhase = "ready";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let swishCount = 0;
  let bankCount = 0;
  let missCount = 0;

  let hoopX = START_X;
  let hoopDir: 1 | -1 = 1;
  let netRippleSec = 0;

  let ballX = START_X;
  let ballY = START_Y;
  let ballScale = 1;
  let ballRotation = 0;
  let ballBehindRim = false;
  let dragAimDx: number | null = null;

  let flightTimeSec = 0;
  let flightTargetX = START_X;
  let flightTargetY = HOOP_Y;
  let flightPeakY = 140;
  let shotOutcome: "swish" | "bank" | "miss" = "swish";
  let shotEvaluated = false;
  let reloadTimerSec = 0;
  const popups: BasketballPopup[] = [];

  const resetBall = (): void => {
    shotPhase = "ready";
    ballX = START_X;
    ballY = START_Y;
    ballScale = 1;
    ballRotation = 0;
    ballBehindRim = false;
    flightTimeSec = 0;
    shotEvaluated = false;
    reloadTimerSec = 0;
  };

  const resetAll = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    swishCount = 0;
    bankCount = 0;
    missCount = 0;
    hoopX = START_X;
    hoopDir = 1;
    netRippleSec = 0;
    dragAimDx = null;
    popups.length = 0;
    resetBall();
  };

  const advanceHoop = (
    x: number,
    dir: 1 | -1,
    speed: number,
    dtSec: number,
  ): { x: number; dir: 1 | -1 } => {
    const minX = 195;
    const maxX = logicalWidth - 195;
    let nx = x + dir * speed * dtSec;
    let ndir: 1 | -1 = dir;
    let guard = 0;
    while ((nx < minX || nx > maxX) && guard < 8) {
      if (nx > maxX) {
        nx = maxX - (nx - maxX);
        ndir = -1;
      } else if (nx < minX) {
        nx = minX + (minX - nx);
        ndir = 1;
      }
      guard += 1;
    }
    return { x: clamp(nx, minX, maxX), dir: ndir };
  };

  const shoot = (aimDx: number, power = 1): boolean => {
    if (status !== "running" || shotPhase !== "ready") return false;
    const clampedPower = clamp(power, 0.75, 1.25);
    const targetX = clamp(START_X + aimDx, 110, logicalWidth - 110);
    flightTargetX = targetX;
    flightTargetY = HOOP_Y + (1 - clampedPower) * 40;
    flightPeakY = 128;
    flightTimeSec = 0;
    shotEvaluated = false;
    dragAimDx = null;
    shotPhase = "flying";

    // Predict hoop position at rim crossing (~72% of flight) with wall reflection
    const impactSec = FLIGHT_DURATION_SEC * 0.72;
    let predictedHoopX = hoopX;
    if (combo >= 3 && hoopMoveSpeed > 0) {
      predictedHoopX = advanceHoop(hoopX, hoopDir, hoopMoveSpeed, impactSec).x;
    }
    const errX = Math.abs(targetX - predictedHoopX);
    if (errX <= 30) {
      shotOutcome = "swish";
    } else if (errX <= 62) {
      shotOutcome = "bank";
    } else {
      shotOutcome = "miss";
    }
    return true;
  };

  return {
    start(): void {
      resetAll();
      status = "running";
    },
    pause(): void {
      if (status === "running") status = "paused";
    },
    resume(): void {
      if (status === "paused") status = "running";
    },
    reset(): void {
      resetAll();
      status = "idle";
    },
    setDragAim(dx: number | null): void {
      if (status !== "running" || shotPhase !== "ready") {
        dragAimDx = null;
        return;
      }
      dragAimDx = dx === null ? null : clamp(dx, -260, 260);
    },
    shoot,
    quickShoot(): boolean {
      if (status !== "running" || shotPhase !== "ready") return false;
      // Aim straight up at center; player times hoop crossing center when swaying
      return shoot(0, 1);
    },
    step(dtMs: number): readonly BasketballShotEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      elapsedSec += dt;
      netRippleSec = Math.max(0, netRippleSec - dt);

      if (combo >= 3 && hoopMoveSpeed > 0) {
        const nextHoop = advanceHoop(hoopX, hoopDir, hoopMoveSpeed, dt);
        hoopX = nextHoop.x;
        hoopDir = nextHoop.dir;
      }

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      const events: BasketballShotEvent[] = [];

      if (shotPhase === "flying") {
        flightTimeSec += dt;
        const t = clamp(flightTimeSec / FLIGHT_DURATION_SEC, 0, 1);
        ballRotation += dt * 11;

        if (t <= 0.72) {
          const u = t / 0.72;
          ballX = START_X + (flightTargetX - START_X) * u;
          const arcY = (1 - u) * (1 - u) * START_Y + 2 * (1 - u) * u * flightPeakY + u * u * flightTargetY;
          ballY = arcY;
          ballScale = 1 - u * 0.42;
          ballBehindRim = u > 0.56;
        } else {
          if (!shotEvaluated) {
            shotEvaluated = true;
            if (shotOutcome === "swish" || shotOutcome === "bank") {
              combo += 1;
              if (combo > maxCombo) maxCombo = combo;
              const basePts = shotOutcome === "swish" ? swishPoints : bankPoints;
              const streakBonus = combo >= 3 ? 5 : 0;
              const rawGain = basePts + streakBonus;
              if (shotOutcome === "swish") swishCount += 1;
              else bankCount += 1;
              const prev = score;
              score = Math.min(MAX_SCORE, score + rawGain);
              const appliedDelta = score - prev;
              netRippleSec = 0.45;
              popups.push({
                x: hoopX,
                y: HOOP_Y - 58,
                text:
                  shotOutcome === "swish"
                    ? `空心入网 +${rawGain}`
                    : `打板命中 +${rawGain}`,
                color: shotOutcome === "swish" ? "#FDE047" : "#FFFFFF",
                ageSec: 0,
                maxAgeSec: 0.85,
              });
              events.push({
                kind: "scored",
                shotKind: shotOutcome,
                points: rawGain,
                appliedDelta,
                score,
                combo,
              });
            } else {
              combo = 0;
              missCount += 1;
              popups.push({
                x: flightTargetX,
                y: HOOP_Y - 40,
                text: "弹框而出!",
                color: "#FCA5A5",
                ageSec: 0,
                maxAgeSec: 0.75,
              });
              events.push({ kind: "missed", x: flightTargetX, y: HOOP_Y });
            }
          }

          const d = (t - 0.72) / 0.28;
          if (shotOutcome === "miss") {
            const bounceSide = flightTargetX >= hoopX ? 1 : -1;
            ballX = flightTargetX + bounceSide * d * 95;
            ballY = flightTargetY - Math.sin(d * Math.PI) * 48 + d * 130;
            ballScale = 0.58;
            ballBehindRim = false;
          } else {
            // Drop cleanly through the net
            ballX = flightTargetX + (hoopX - flightTargetX) * d * 0.7;
            ballY = HOOP_Y + d * 135;
            ballScale = 0.56;
            ballBehindRim = true;
          }
        }

        if (t >= 1) {
          shotPhase = "reloading";
          reloadTimerSec = 0;
        }
      } else if (shotPhase === "reloading") {
        reloadTimerSec += dt;
        if (reloadTimerSec >= RELOAD_DURATION_SEC) {
          resetBall();
        }
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        events.push({
          kind: "finish",
          score,
          durationMs,
          metrics: { swishCount, bankCount, missCount, maxCombo },
        });
      }

      return events;
    },
    getSnapshot(): BasketballShotSnapshot {
      return {
        status,
        shotPhase,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs: Math.max(0, Math.round((durationSec - elapsedSec) * 1000)),
        score,
        combo,
        maxCombo,
        hoopX,
        hoopY: HOOP_Y,
        rimRadius: RIM_RADIUS,
        netRippleSec,
        ballX,
        ballY,
        ballScale,
        ballRotation,
        ballBehindRim,
        dragAimDx,
        popups,
      };
    },
  };
}
