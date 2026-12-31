import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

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
      readonly x: number;
      readonly y: number;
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
  readonly ballVx: number;
  readonly ballVy: number;
  readonly ballScale: number;
  readonly ballRotation: number;
  readonly physicsAngle: number;
  readonly rimHitCount: number;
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
  destroy(): void;
}

const MAX_SCORE = 2000;
const START_X = 375;
const START_Y = 825;
const HOOP_Y = 338;
const RIM_RADIUS = 72;
const BALL_PHYSICS_RADIUS = 30;
const RIM_POST_RADIUS = 10;
const BACKBOARD_WING_OFFSET_X = 118;
const BACKBOARD_WING_OFFSET_Y = 8;
const FLIGHT_DURATION_SEC = 0.72;
const IMPACT_FRAC = 0.72;
const IMPACT_SEC = FLIGHT_DURATION_SEC * IMPACT_FRAC;
const RELOAD_DURATION_SEC = 0.18;
const SUBSTEP_SEC = 1 / 240;
const GRAVITY_Y = 12.2;
const GRAVITY_SCALE = 0.001;
const GRAVITY_PX_PER_SEC2 = GRAVITY_Y * GRAVITY_SCALE * 1_000_000;
const VELOCITY_SCALE = 1 / 60;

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
  let destroyed = false;
  let shotPhase: ShotPhase = "ready";
  let elapsedSec = 0;
  let physicsAccumSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let swishCount = 0;
  let bankCount = 0;
  let missCount = 0;

  let hoopX = START_X;
  let hoopDir: 1 | -1 = 1;
  let hoopSwayActive = false;
  let netRippleSec = 0;

  let ballX = START_X;
  let ballY = START_Y;
  let ballVx = 0;
  let ballVy = 0;
  let ballScale = 1;
  let ballRotation = 0;
  let baseFlightSpin = 0;
  let physicsAngle = 0;
  let rimHitCount = 0;
  let ballBehindRim = false;
  let dragAimDx: number | null = null;

  let flightTimeSec = 0;
  let shotEvaluated = false;
  let shotScored = false;
  let touchedRimOrBoard = false;
  let reloadTimerSec = 0;
  const popups: BasketballPopup[] = [];

  let ballBodyId: number | null = null;
  let rimLeftId: number | null = null;
  let rimRightId: number | null = null;
  let boardLeftId: number | null = null;
  let boardRightId: number | null = null;
  let hoopCollidersActive = false;

  const world: PhysicsWorld2D = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: GRAVITY_Y,
    gravityScale: GRAVITY_SCALE,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });

  world.onCollisionStart((pairs) => {
    if (ballBodyId === null) return;
    for (const pair of pairs) {
      if (pair.bodyAId === ballBodyId || pair.bodyBId === ballBodyId) {
        const otherLabel =
          pair.bodyAId === ballBodyId ? pair.labelB : pair.labelA;
        if (
          otherLabel === "rim-left" ||
          otherLabel === "rim-right" ||
          otherLabel === "backboard-left" ||
          otherLabel === "backboard-right"
        ) {
          touchedRimOrBoard = true;
          rimHitCount += 1;
        }
      }
    }
  });

  const removeHoopColliders = (): void => {
    if (rimLeftId !== null) {
      world.removeBody(rimLeftId);
      rimLeftId = null;
    }
    if (rimRightId !== null) {
      world.removeBody(rimRightId);
      rimRightId = null;
    }
    if (boardLeftId !== null) {
      world.removeBody(boardLeftId);
      boardLeftId = null;
    }
    if (boardRightId !== null) {
      world.removeBody(boardRightId);
      boardRightId = null;
    }
    hoopCollidersActive = false;
  };

  const activateHoopColliders = (): void => {
    if (hoopCollidersActive || destroyed) return;
    rimLeftId = world.addCircle({
      x: hoopX - RIM_RADIUS,
      y: HOOP_Y,
      radius: RIM_POST_RADIUS,
      label: "rim-left",
      isStatic: true,
      restitution: 0.3,
      friction: 0.35,
    });
    rimRightId = world.addCircle({
      x: hoopX + RIM_RADIUS,
      y: HOOP_Y,
      radius: RIM_POST_RADIUS,
      label: "rim-right",
      isStatic: true,
      restitution: 0.3,
      friction: 0.35,
    });
    boardLeftId = world.addRect({
      x: hoopX - BACKBOARD_WING_OFFSET_X,
      y: HOOP_Y + BACKBOARD_WING_OFFSET_Y,
      width: 64,
      height: 14,
      angle: -0.26,
      label: "backboard-left",
      isStatic: true,
      restitution: 0.55,
      friction: 0.35,
    });
    boardRightId = world.addRect({
      x: hoopX + BACKBOARD_WING_OFFSET_X,
      y: HOOP_Y + BACKBOARD_WING_OFFSET_Y,
      width: 64,
      height: 14,
      angle: 0.26,
      label: "backboard-right",
      isStatic: true,
      restitution: 0.55,
      friction: 0.35,
    });
    hoopCollidersActive = true;
  };

  const syncHoopColliders = (): void => {
    if (!hoopCollidersActive) return;
    if (rimLeftId !== null) {
      world.setPosition(rimLeftId, hoopX - RIM_RADIUS, HOOP_Y);
    }
    if (rimRightId !== null) {
      world.setPosition(rimRightId, hoopX + RIM_RADIUS, HOOP_Y);
    }
    if (boardLeftId !== null) {
      world.setPosition(
        boardLeftId,
        hoopX - BACKBOARD_WING_OFFSET_X,
        HOOP_Y + BACKBOARD_WING_OFFSET_Y,
      );
    }
    if (boardRightId !== null) {
      world.setPosition(
        boardRightId,
        hoopX + BACKBOARD_WING_OFFSET_X,
        HOOP_Y + BACKBOARD_WING_OFFSET_Y,
      );
    }
  };

  const clearShotBodies = (): void => {
    if (ballBodyId !== null) {
      world.removeBody(ballBodyId);
      ballBodyId = null;
    }
    removeHoopColliders();
  };

  const resetBall = (): void => {
    clearShotBodies();
    shotPhase = "ready";
    ballX = START_X;
    ballY = START_Y;
    ballVx = 0;
    ballVy = 0;
    ballScale = 1;
    ballRotation = 0;
    baseFlightSpin = 0;
    physicsAngle = 0;
    rimHitCount = 0;
    ballBehindRim = false;
    flightTimeSec = 0;
    shotEvaluated = false;
    shotScored = false;
    touchedRimOrBoard = false;
    reloadTimerSec = 0;
    if (combo >= 3) {
      hoopSwayActive = true;
    }
  };

  const resetAll = (): void => {
    if (destroyed) return;
    elapsedSec = 0;
    physicsAccumSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    swishCount = 0;
    bankCount = 0;
    missCount = 0;
    hoopX = START_X;
    hoopDir = 1;
    hoopSwayActive = false;
    netRippleSec = 0;
    dragAimDx = null;
    popups.length = 0;
    world.clear();
    ballBodyId = null;
    rimLeftId = null;
    rimRightId = null;
    boardLeftId = null;
    boardRightId = null;
    hoopCollidersActive = false;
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
    if (destroyed || status !== "running" || shotPhase !== "ready") {
      return false;
    }
    const clampedPower = clamp(power, 0.75, 1.25);
    const targetX = clamp(START_X + aimDx, 110, logicalWidth - 110);
    const targetY = HOOP_Y + (1 - clampedPower) * 40;

    clearShotBodies();

    const vx0 = (targetX - START_X) / IMPACT_SEC;
    const vy0 =
      (targetY -
        START_Y -
        0.5 * GRAVITY_PX_PER_SEC2 * IMPACT_SEC * (IMPACT_SEC + SUBSTEP_SEC)) /
      IMPACT_SEC;

    const id = world.addCircle({
      x: START_X,
      y: START_Y,
      radius: BALL_PHYSICS_RADIUS,
      label: "basketball",
      restitution: 0.45,
      friction: 0.35,
      frictionAir: 0,
      density: 0.002,
    });
    world.setVelocity(id, vx0 * VELOCITY_SCALE, vy0 * VELOCITY_SCALE);
    ballBodyId = id;

    ballX = START_X;
    ballY = START_Y;
    ballVx = vx0;
    ballVy = vy0;
    ballScale = 1;
    ballRotation = 0;
    baseFlightSpin = 0;
    physicsAngle = 0;
    rimHitCount = 0;
    ballBehindRim = false;
    flightTimeSec = 0;
    shotEvaluated = false;
    shotScored = false;
    touchedRimOrBoard = false;
    dragAimDx = null;
    shotPhase = "flying";

    return true;
  };

  const recordMiss = (
    events: BasketballShotEvent[],
    missX: number,
  ): void => {
    shotEvaluated = true;
    shotScored = false;
    combo = 0;
    hoopSwayActive = false;
    missCount += 1;
    const clampedX = clamp(missX, 110, logicalWidth - 110);
    popups.push({
      x: clampedX,
      y: HOOP_Y - 40,
      text: "弹框而出!",
      color: "#FCA5A5",
      ageSec: 0,
      maxAgeSec: 0.75,
    });
    events.push({ kind: "missed", x: clampedX, y: HOOP_Y });
  };

  return {
    start(): void {
      if (destroyed) return;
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
      if (destroyed) return;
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
      if (destroyed || status !== "running" || shotPhase !== "ready") {
        return false;
      }
      return shoot(0, 1);
    },
    step(dtMs: number): readonly BasketballShotEvent[] {
      if (destroyed || status !== "running") return [];
      const totalDt = Math.max(0, dtMs) / 1000;
      if (totalDt <= 0) return [];

      const events: BasketballShotEvent[] = [];
      physicsAccumSec += totalDt;
      const subDt = SUBSTEP_SEC;

      while (physicsAccumSec >= subDt - 1e-9) {
        physicsAccumSec = Math.max(0, physicsAccumSec - subDt);
        if (status !== "running") break;

        elapsedSec += subDt;
        netRippleSec = Math.max(0, netRippleSec - subDt);

        if (hoopSwayActive && combo >= 3 && hoopMoveSpeed > 0) {
          const nextHoop = advanceHoop(hoopX, hoopDir, hoopMoveSpeed, subDt);
          hoopX = nextHoop.x;
          hoopDir = nextHoop.dir;
        }

        for (let i = popups.length - 1; i >= 0; i -= 1) {
          const p = popups[i]!;
          p.ageSec += subDt;
          if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
        }

        if (shotPhase === "flying" && ballBodyId !== null) {
          const prevBallX = ballX;
          const prevBallY = ballY;

          // Activate physical rim posts & backboard wings once ball crests apex into hoop plane
          if (!hoopCollidersActive && !shotScored && ballVy >= 0 && flightTimeSec >= 0.25) {
            activateHoopColliders();
          }
          syncHoopColliders();

          world.step(subDt);
          flightTimeSec += subDt;
          baseFlightSpin += subDt * 11;

          const snap = world.getBody(ballBodyId);
          if (snap) {
            ballX = snap.x;
            ballY = snap.y;
            ballVx = snap.vx / VELOCITY_SCALE;
            ballVy = snap.vy / VELOCITY_SCALE;
            physicsAngle = snap.angle;
            ballRotation = baseFlightSpin + snap.angle * 3.5;
          }

          const u = clamp(flightTimeSec / IMPACT_SEC, 0, 1);
          ballScale = shotScored ? 0.56 : 1 - u * 0.42;

          if (!shotEvaluated && hoopCollidersActive && prevBallY < HOOP_Y && ballY >= HOOP_Y && ballVy > 0) {
            const frac = (HOOP_Y - prevBallY) / Math.max(0.0001, ballY - prevBallY);
            const crossX = prevBallX + (ballX - prevBallX) * frac;
            const errFromCenter = Math.abs(crossX - hoopX);

            if (errFromCenter <= RIM_RADIUS - 12) {
              shotEvaluated = true;
              shotScored = true;
              const shotKind: ShotKind = touchedRimOrBoard ? "bank" : "swish";
              combo += 1;
              if (combo > maxCombo) maxCombo = combo;
              const basePts = shotKind === "swish" ? swishPoints : bankPoints;
              const streakBonus = combo >= 3 ? 5 : 0;
              const rawGain = basePts + streakBonus;
              if (shotKind === "swish") swishCount += 1;
              else bankCount += 1;
              const prev = score;
              score = Math.min(MAX_SCORE, score + rawGain);
              const appliedDelta = score - prev;
              netRippleSec = 0.45;

              // Release rim posts after clean entry and apply nylon net horizontal damping
              removeHoopColliders();
              const dampedVx = ballVx * 0.22;
              const dampedVy = Math.min(ballVy, 720);
              world.setVelocity(
                ballBodyId,
                dampedVx * VELOCITY_SCALE,
                dampedVy * VELOCITY_SCALE,
              );

              popups.push({
                x: hoopX,
                y: HOOP_Y - 58,
                text:
                  shotKind === "swish"
                    ? `空心入网 +${rawGain}`
                    : `打板命中 +${rawGain}`,
                color: shotKind === "swish" ? "#FDE047" : "#FFFFFF",
                ageSec: 0,
                maxAgeSec: 0.85,
              });
              events.push({
                kind: "scored",
                shotKind,
                points: rawGain,
                appliedDelta,
                score,
                combo,
                x: hoopX,
                y: HOOP_Y,
              });
            } else {
              recordMiss(events, crossX);
            }
          }

          if (shotScored) {
            ballBehindRim = true;
          } else if (shotEvaluated) {
            ballBehindRim = false;
          } else {
            ballBehindRim = hoopCollidersActive;
          }

          if (flightTimeSec >= FLIGHT_DURATION_SEC - 1e-6) {
            if (!shotEvaluated) {
              recordMiss(events, ballX);
            }
            const overflow = Math.max(0, flightTimeSec - FLIGHT_DURATION_SEC);
            clearShotBodies();
            shotPhase = "reloading";
            reloadTimerSec = overflow;
          }
        } else if (shotPhase === "reloading") {
          reloadTimerSec += subDt;
          if (reloadTimerSec >= RELOAD_DURATION_SEC - 1e-6) {
            resetBall();
          }
        }

        if (elapsedSec >= durationSec) {
          status = "finished";
          clearShotBodies();
          const durationMs = Math.round(elapsedSec * 1000);
          events.push({
            kind: "finish",
            score,
            durationMs,
            metrics: { swishCount, bankCount, missCount, maxCombo },
          });
          break;
        }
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
        ballVx,
        ballVy,
        ballScale,
        ballRotation,
        physicsAngle,
        rimHitCount,
        ballBehindRim,
        dragAimDx,
        popups,
      };
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      ballBodyId = null;
      rimLeftId = null;
      rimRightId = null;
      boardLeftId = null;
      boardRightId = null;
      hoopCollidersActive = false;
      world.destroy();
    },
  };
}
