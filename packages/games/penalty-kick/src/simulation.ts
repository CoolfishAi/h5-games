import {
  createPhysicsWorld2D,
  type PhysicsCollisionPair,
  type PhysicsWorld2D,
} from "@h5-games/physics-2d";

export type PenaltyKickStatus = "idle" | "running" | "paused" | "finished";
export type BallPhase = "ready" | "flying" | "reloading";
export type ShotLane = "left" | "center" | "right";
export type WoodworkPart = "crossbar" | "post-left" | "post-right";

export interface PenaltyGoalBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface PenaltyShotOptions {
  readonly power?: number;
  readonly spin?: number;
}

export interface PenaltyPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type PenaltyKickEvent =
  | {
      readonly kind: "goal";
      readonly x: number;
      readonly y: number;
      readonly corner: boolean;
      readonly offWoodwork: boolean;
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
      readonly kind: "post";
      readonly part: WoodworkPart;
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
  readonly postHitCount: number;
  readonly keeperHitCount: number;
  readonly goal: PenaltyGoalBounds;
  readonly keeperX: number;
  readonly keeperY: number;
  readonly keeperWidth: number;
  readonly keeperHeight: number;
  readonly keeperDir: -1 | 1;
  readonly keeperDiveOffset: number;
  readonly ballPhase: BallPhase;
  readonly ballX: number;
  readonly ballY: number;
  readonly ballVx: number;
  readonly ballVy: number;
  readonly ballScale: number;
  readonly ballSpin: number;
  readonly physicsAngle: number;
  readonly shotPower: number;
  readonly shotSpin: number;
  readonly lastWoodworkPart: WoodworkPart | null;
  readonly trail: readonly { readonly x: number; readonly y: number }[];
  readonly popups: readonly PenaltyPopup[];
  readonly shakeSec: number;
  readonly netRippleSec: number;
  readonly netRippleX: number;
}

export interface PenaltyKickSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  step(dtMs: number): readonly PenaltyKickEvent[];
  shoot(targetX: number, targetY: number, options?: PenaltyShotOptions): boolean;
  shootLane(lane: ShotLane, options?: PenaltyShotOptions): boolean;
  setKeeperPositionForTest(x: number, dir?: -1 | 1): void;
  getSnapshot(): PenaltyKickSnapshot;
  destroy(): void;
}

const MAX_SCORE = 2000;
const SUBSTEP_SEC = 1 / 240;
const VELOCITY_SCALE = 1 / 60;
const BALL_PHYSICS_RADIUS = 18;
const POST_THICKNESS = 18;
const WOODWORK_REBOUND_EXTRA_SEC = 0.14;

export const DEFAULT_GOAL_BOUNDS: PenaltyGoalBounds = {
  left: 110,
  right: 640,
  top: 230,
  bottom: 445,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function isCornerGoalX(x: number, goal: PenaltyGoalBounds): boolean {
  const width = goal.right - goal.left;
  return x < goal.left + width * 0.3 || x > goal.right - width * 0.3;
}

function toWoodworkPart(label: string): WoodworkPart | null {
  if (label === "crossbar") return "crossbar";
  if (label === "post-left") return "post-left";
  if (label === "post-right") return "post-right";
  return null;
}

export function createPenaltyKickSimulation(
  config: PenaltyKickConfig,
): PenaltyKickSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const cornerPoints = config.cornerPoints ?? 30;
  const goalPoints = config.goalPoints ?? 20;
  const keeperSpeed = clamp(config.keeperSpeed ?? 160, 80, 280);
  const reloadSec = Math.max(0.05, (config.reloadMs ?? 280) / 1000);
  const baseFlightSec = Math.max(0.08, (config.flightMs ?? 320) / 1000);

  const goal = DEFAULT_GOAL_BOUNDS;
  const spotX = logicalWidth * 0.5;
  const spotY = 820;
  const keeperWidth = 96;
  const keeperHeight = 112;
  const keeperY = 382;
  const keeperMinX = goal.left + 72;
  const keeperMaxX = goal.right - 72;

  let status: PenaltyKickStatus = "idle";
  let destroyed = false;
  let elapsedSec = 0;
  let physicsAccumSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let goalsScored = 0;
  let savedCount = 0;
  let postHitCount = 0;
  let keeperHitCount = 0;

  let keeperX = spotX;
  let keeperDir: -1 | 1 = 1;
  let keeperDiveOffset = 0;

  let ballPhase: BallPhase = "ready";
  let ballX = spotX;
  let ballY = spotY;
  let ballVx = 0;
  let ballVy = 0;
  let ballScale = 1;
  let ballSpin = 0;
  let baseFlightSpin = 0;
  let physicsAngle = 0;
  let shotPower = 1;
  let shotSpin = 0;
  let curveAccelX = 0;
  let arrivalSec = baseFlightSec;
  let flightEndSec = baseFlightSec;
  let shotTimeSec = 0;
  let reloadRemainSec = 0;

  let inGoalZone = false;
  let shotAimedInsideMouth = false;
  let shotResolved = false;
  let touchedKeeper = false;
  let touchedWoodwork: WoodworkPart | null = null;
  let lastWoodworkPart: WoodworkPart | null = null;

  let shakeSec = 0;
  let netRippleSec = 0;
  let netRippleX = spotX;

  const trail: Array<{ readonly x: number; readonly y: number }> = [];
  const popups: PenaltyPopup[] = [];
  const pendingCollisions: PhysicsCollisionPair[] = [];

  let ballBodyId: number | null = null;
  let keeperBodyId: number | null = null;

  const world: PhysicsWorld2D = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      pendingCollisions.push(pair);
    }
  });

  const buildArenaColliders = (): void => {
    if (destroyed) return;
    const goalW = goal.right - goal.left;
    const goalH = goal.bottom - goal.top;
    const goalCenterX = (goal.left + goal.right) * 0.5;
    const goalCenterY = (goal.top + goal.bottom) * 0.5;

    // Physical rigid-body goal frame (crossbar + left & right goalposts)
    world.addRect({
      x: goalCenterX,
      y: goal.top,
      width: goalW + POST_THICKNESS,
      height: POST_THICKNESS,
      label: "crossbar",
      isStatic: true,
      restitution: 0.8,
      friction: 0.25,
    });
    world.addRect({
      x: goal.left,
      y: goalCenterY,
      width: POST_THICKNESS,
      height: goalH + POST_THICKNESS,
      label: "post-left",
      isStatic: true,
      restitution: 0.8,
      friction: 0.25,
    });
    world.addRect({
      x: goal.right,
      y: goalCenterY,
      width: POST_THICKNESS,
      height: goalH + POST_THICKNESS,
      label: "post-right",
      isStatic: true,
      restitution: 0.8,
      friction: 0.25,
    });

    // Goal scoring zone sensor inside the goal frame
    const sensorMarginX = 20;
    const sensorMarginTop = 20;
    const sensorMarginBottom = 10;
    world.addRect({
      x: goalCenterX,
      y: (goal.top + sensorMarginTop + (goal.bottom - sensorMarginBottom)) * 0.5,
      width: Math.max(40, goalW - sensorMarginX * 2),
      height: Math.max(40, goalH - sensorMarginTop - sensorMarginBottom),
      label: "goal-zone",
      isStatic: true,
      isSensor: true,
    });

    // Animated goalkeeper rigid body
    keeperBodyId = world.addRect({
      x: keeperX,
      y: keeperY,
      width: keeperWidth,
      height: keeperHeight,
      label: "keeper",
      isStatic: true,
      restitution: 0.88,
      friction: 0.22,
    });
  };

  const clearBallBody = (): void => {
    if (ballBodyId !== null) {
      world.removeBody(ballBodyId);
      ballBodyId = null;
    }
  };

  const resetBall = (): void => {
    clearBallBody();
    ballPhase = "ready";
    ballX = spotX;
    ballY = spotY;
    ballVx = 0;
    ballVy = 0;
    ballScale = 1;
    ballSpin = 0;
    baseFlightSpin = 0;
    physicsAngle = 0;
    curveAccelX = 0;
    shotTimeSec = 0;
    reloadRemainSec = 0;
    inGoalZone = false;
    shotAimedInsideMouth = false;
    shotResolved = false;
    touchedKeeper = false;
    touchedWoodwork = null;
    trail.length = 0;
  };

  const resetInternal = (): void => {
    if (destroyed) return;
    elapsedSec = 0;
    physicsAccumSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    goalsScored = 0;
    savedCount = 0;
    postHitCount = 0;
    keeperHitCount = 0;
    keeperX = spotX;
    keeperDir = 1;
    keeperDiveOffset = 0;
    shotPower = 1;
    shotSpin = 0;
    lastWoodworkPart = null;
    shakeSec = 0;
    netRippleSec = 0;
    netRippleX = spotX;
    popups.length = 0;
    pendingCollisions.length = 0;

    world.clear();
    ballBodyId = null;
    keeperBodyId = null;
    buildArenaColliders();
    resetBall();
  };

  const isBallInsideGoalMouth = (x: number, y: number): boolean => {
    return (
      x > goal.left + POST_THICKNESS * 0.5 &&
      x < goal.right - POST_THICKNESS * 0.5 &&
      y > goal.top + POST_THICKNESS * 0.5 &&
      y < goal.bottom + 8
    );
  };

  const shoot = (
    rawX: number,
    rawY: number,
    options?: PenaltyShotOptions,
  ): boolean => {
    if (destroyed || status !== "running" || ballPhase !== "ready") {
      return false;
    }
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) {
      return false;
    }

    const rawPower = options?.power ?? 1;
    const clampedPower = Number.isFinite(rawPower)
      ? clamp(rawPower, 0.75, 1.35)
      : 1;
    const targetX = clamp(rawX, goal.left - 24, goal.right + 24);
    const targetY = clamp(rawY, goal.top - 16, goal.bottom - 18);

    // Compute natural curl unless explicit spin is supplied
    const defaultSpin = clamp(((targetX - spotX) / 360) * 0.42, -0.5, 0.5);
    const rawSpin = options?.spin ?? defaultSpin;
    const clampedSpin = Number.isFinite(rawSpin) ? clamp(rawSpin, -1, 1) : defaultSpin;

    const T = Math.max(0.08, baseFlightSec / clampedPower);
    // Lateral mid-flight banana bend (px); zero when spin is 0
    const bendPx = clampedSpin * 76;
    const ax = (-8 * bendPx) / (T * T);
    // Discrete exact kinematics matching SUBSTEP_SEC integration
    const vx0 =
      (targetX - spotX - 0.5 * ax * T * (T + SUBSTEP_SEC)) / T;
    const vy0 = (targetY - spotY) / T;

    clearBallBody();
    const id = world.addCircle({
      x: spotX,
      y: spotY,
      radius: BALL_PHYSICS_RADIUS,
      label: "soccer-ball",
      restitution: 0.78,
      friction: 0.25,
      frictionAir: 0,
      density: 0.0018,
    });
    world.setVelocity(id, vx0 * VELOCITY_SCALE, vy0 * VELOCITY_SCALE);
    ballBodyId = id;

    ballPhase = "flying";
    ballX = spotX;
    ballY = spotY;
    ballVx = vx0;
    ballVy = vy0;
    ballScale = 1;
    ballSpin = 0;
    baseFlightSpin = 0;
    physicsAngle = 0;
    shotPower = clampedPower;
    shotSpin = clampedSpin;
    curveAccelX = ax;
    arrivalSec = T;
    flightEndSec = T;
    shotTimeSec = 0;
    inGoalZone = false;
    shotAimedInsideMouth = isBallInsideGoalMouth(targetX, targetY);
    shotResolved = false;
    touchedKeeper = false;
    touchedWoodwork = null;
    trail.length = 0;
    trail.push({ x: spotX, y: spotY });
    return true;
  };

  const shootLane = (
    lane: ShotLane,
    options?: PenaltyShotOptions,
  ): boolean => {
    if (lane === "left") return shoot(goal.left + 68, goal.top + 68, options);
    if (lane === "right") return shoot(goal.right - 68, goal.top + 68, options);
    return shoot((goal.left + goal.right) * 0.5, goal.top + 96, options);
  };

  buildArenaColliders();

  return {
    start(): void {
      if (destroyed) return;
      resetInternal();
      status = "running";
    },
    pause(): void {
      if (destroyed) return;
      if (status === "running") status = "paused";
    },
    resume(): void {
      if (destroyed) return;
      if (status === "paused") status = "running";
    },
    reset(): void {
      if (destroyed) return;
      resetInternal();
      status = "idle";
    },
    shoot,
    shootLane,
    setKeeperPositionForTest(x: number, dir?: -1 | 1): void {
      if (destroyed) return;
      keeperX = clamp(x, keeperMinX, keeperMaxX);
      if (dir) keeperDir = dir;
      if (keeperBodyId !== null) {
        world.setPosition(keeperBodyId, keeperX, keeperY);
      }
    },
    step(dtMs: number): readonly PenaltyKickEvent[] {
      if (destroyed || status !== "running") return [];
      const totalDt = Math.max(0, dtMs) / 1000;
      if (!Number.isFinite(totalDt) || totalDt <= 0) return [];

      const events: PenaltyKickEvent[] = [];
      physicsAccumSec += totalDt;
      const subDt = SUBSTEP_SEC;

      while (physicsAccumSec >= subDt - 1e-9) {
        physicsAccumSec = Math.max(0, physicsAccumSec - subDt);
        if (status !== "running") break;

        elapsedSec += subDt;
        shakeSec = Math.max(0, shakeSec - subDt);
        netRippleSec = Math.max(0, netRippleSec - subDt);

        // Patrol goalkeeper smoothly and sync Matter.js kinematic collider
        keeperX += keeperDir * keeperSpeed * subDt;
        if (keeperX >= keeperMaxX) {
          keeperX = keeperMaxX;
          keeperDir = -1;
        } else if (keeperX <= keeperMinX) {
          keeperX = keeperMinX;
          keeperDir = 1;
        }
        keeperDiveOffset =
          ballPhase === "flying" && !shotResolved
            ? clamp((ballX - keeperX) * 0.08, -14, 14)
            : keeperDiveOffset * 0.92;
        if (keeperBodyId !== null) {
          world.setPosition(keeperBodyId, keeperX, keeperY);
        }

        for (let i = popups.length - 1; i >= 0; i -= 1) {
          const p = popups[i]!;
          p.ageSec += subDt;
          if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
        }

        if (ballPhase === "flying" && ballBodyId !== null) {
          // Apply deterministic Magnus lateral curve while ball is in un-deflected flight
          if (!touchedKeeper && touchedWoodwork === null && curveAccelX !== 0) {
            ballVx += curveAccelX * subDt;
            world.setVelocity(
              ballBodyId,
              ballVx * VELOCITY_SCALE,
              ballVy * VELOCITY_SCALE,
            );
          }

          pendingCollisions.length = 0;
          world.step(subDt);
          shotTimeSec += subDt;
          baseFlightSpin += subDt * (16 + Math.abs(shotSpin) * 14);

          const snap = world.getBody(ballBodyId);
          if (snap) {
            ballX = snap.x;
            ballY = snap.y;
            ballVx = snap.vx / VELOCITY_SCALE;
            ballVy = snap.vy / VELOCITY_SCALE;
            physicsAngle = snap.angle;
            ballSpin = baseFlightSpin + snap.angle * 3;
          }

          const u = clamp(shotTimeSec / arrivalSec, 0, 1);
          ballScale = 1 - u * 0.42;

          for (const pair of pendingCollisions) {
            const isBallA = pair.bodyAId === ballBodyId;
            const isBallB = pair.bodyBId === ballBodyId;
            if (!isBallA && !isBallB) continue;
            const otherLabel = isBallA ? pair.labelB : pair.labelA;

            if (otherLabel === "goal-zone") {
              inGoalZone = true;
              continue;
            }

            if (otherLabel === "keeper" && !touchedKeeper && !shotResolved) {
              touchedKeeper = true;
              shotResolved = true;
              keeperHitCount += 1;
              savedCount += 1;
              combo = 0;
              shakeSec = 0.22;
              popups.push({
                x: clamp(ballX, 120, logicalWidth - 120),
                y: Math.max(180, ballY - 26),
                text: "门将扑救!",
                color: "#FCA5A5",
                ageSec: 0,
                maxAgeSec: 0.72,
              });
              events.push({ kind: "saved", x: ballX, y: ballY, score });
              continue;
            }

            const wood = toWoodworkPart(otherLabel);
            if (wood !== null && !touchedKeeper) {
              postHitCount += 1;
              if (touchedWoodwork === null) {
                touchedWoodwork = wood;
                lastWoodworkPart = wood;
                shakeSec = 0.2;
                flightEndSec = Math.max(
                  flightEndSec,
                  shotTimeSec + WOODWORK_REBOUND_EXTRA_SEC,
                );
              }
            }
          }

          // Evaluate outcome once ball reaches the goal line plane
          if (!shotResolved && shotTimeSec >= arrivalSec - 1e-6) {
            const bouncedOutByWoodwork =
              touchedWoodwork !== null &&
              (ballVy >= 0 || !isBallInsideGoalMouth(ballX, ballY));

            if (
              !touchedKeeper &&
              shotAimedInsideMouth &&
              !bouncedOutByWoodwork &&
              inGoalZone &&
              isBallInsideGoalMouth(ballX, ballY)
            ) {
              shotResolved = true;
              goalsScored += 1;
              combo += 1;
              if (combo > maxCombo) maxCombo = combo;
              const corner = isCornerGoalX(ballX, goal);
              const offWoodwork = touchedWoodwork !== null;
              const hatTrickBonus = corner && combo >= 3;
              const rawPts =
                (corner ? cornerPoints : goalPoints) + (hatTrickBonus ? 5 : 0);
              const prevScore = score;
              score = Math.min(MAX_SCORE, score + rawPts);
              const appliedDelta = score - prevScore;
              netRippleSec = 0.42;
              netRippleX = clamp(ballX, goal.left + 20, goal.right - 20);

              // Net catches the ball with soft damping
              world.setVelocity(
                ballBodyId,
                ballVx * 0.18 * VELOCITY_SCALE,
                ballVy * 0.15 * VELOCITY_SCALE,
              );

              const label = hatTrickBonus
                ? `死角帽子 +${rawPts}`
                : offWoodwork
                  ? `立柱折射破门 +${rawPts}`
                  : corner
                    ? `死角世界波 +${rawPts}`
                    : `破门 +${rawPts}`;
              popups.push({
                x: clamp(ballX, 140, logicalWidth - 140),
                y: Math.max(180, ballY - 28),
                text: label,
                color: corner || offWoodwork ? "#FDE047" : "#86EFAC",
                ageSec: 0,
                maxAgeSec: 0.78,
              });
              events.push({
                kind: "goal",
                x: ballX,
                y: ballY,
                corner,
                offWoodwork,
                points: rawPts,
                appliedDelta,
                score,
                combo,
                hatTrickBonus,
              });
              flightEndSec = arrivalSec;
            } else {
              shotResolved = true;
              combo = 0;
              const part: WoodworkPart =
                touchedWoodwork ??
                (ballY <= goal.top + POST_THICKNESS
                  ? "crossbar"
                  : ballX < (goal.left + goal.right) * 0.5
                    ? "post-left"
                    : "post-right");
              lastWoodworkPart = part;
              shakeSec = 0.2;
              popups.push({
                x: clamp(ballX, 140, logicalWidth - 140),
                y: Math.max(180, ballY - 26),
                text: part === "crossbar" ? "击中横梁!" : "击中立柱!",
                color: "#FDBA74",
                ageSec: 0,
                maxAgeSec: 0.75,
              });
              events.push({ kind: "post", part, x: ballX, y: ballY, score });
            }
          }

          if (shotTimeSec >= flightEndSec - 1e-6) {
            const overflow = Math.max(0, shotTimeSec - flightEndSec);
            clearBallBody();
            ballPhase = "reloading";
            reloadRemainSec = Math.max(0, reloadSec - overflow);
          }
        } else if (ballPhase === "reloading") {
          reloadRemainSec -= subDt;
          if (reloadRemainSec <= 1e-6) {
            resetBall();
          }
        }

        if (elapsedSec >= durationSec) {
          status = "finished";
          clearBallBody();
          events.push({
            kind: "finish",
            score,
            durationMs: Math.round(elapsedSec * 1000),
            metrics: { goalsScored, savedCount, postHitCount, maxCombo },
          });
          break;
        }
      }

      if (ballPhase === "flying") {
        trail.push({ x: ballX, y: ballY });
        if (trail.length > 10) trail.shift();
      }

      return events;
    },
    getSnapshot(): PenaltyKickSnapshot {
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
        postHitCount,
        keeperHitCount,
        goal,
        keeperX,
        keeperY,
        keeperWidth,
        keeperHeight,
        keeperDir,
        keeperDiveOffset,
        ballPhase,
        ballX,
        ballY,
        ballVx,
        ballVy,
        ballScale,
        ballSpin,
        physicsAngle,
        shotPower,
        shotSpin,
        lastWoodworkPart,
        trail,
        popups,
        shakeSec,
        netRippleSec,
        netRippleX,
      };
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      ballBodyId = null;
      keeperBodyId = null;
      pendingCollisions.length = 0;
      world.destroy();
    },
  };
}
