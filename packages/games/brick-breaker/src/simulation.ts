import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export type BrickBreakerStatus = "idle" | "running" | "paused" | "finished";
export type BrickKind = "normal" | "gold";

export interface Brick {
  readonly id: number;
  readonly kind: BrickKind;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  hp: number;
  readonly maxHp: number;
  alive: boolean;
}

export interface BrickParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  ageSec: number;
  maxAgeSec: number;
}

export interface BrickScorePopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface BrickBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  active: boolean;
}

export type BrickBreakerEvent =
  | {
      readonly kind: "brick_hit";
      readonly brickKind: BrickKind;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly x: number;
      readonly y: number;
      readonly broken: boolean;
    }
  | {
      readonly kind: "wave_cleared";
      readonly bonus: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly wave: number;
    }
  | {
      readonly kind: "ball_missed";
      readonly penalty: number;
      readonly appliedDelta: number;
      readonly score: number;
    }
  | {
      readonly kind: "paddle_bounce";
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "wall_bounce";
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: Readonly<Record<string, number>>;
    };

export interface BrickBreakerConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly brickPoints?: number;
  readonly goldBrickPoints?: number;
  readonly ballSpeed?: number;
}

export interface BrickBreakerSnapshot {
  readonly status: BrickBreakerStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly wave: number;
  readonly paddleX: number;
  readonly paddleY: number;
  readonly paddleWidth: number;
  readonly paddleHeight: number;
  readonly ball: BrickBall;
  readonly bricks: readonly Brick[];
  readonly particles: readonly BrickParticle[];
  readonly popups: readonly BrickScorePopup[];
  readonly shakeSec: number;
  readonly relaunchTimerSec: number;
}

export interface BrickBreakerSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  destroy(): void;
  setPaddleX(x: number): void;
  movePaddleBy(dx: number): void;
  setBallForTest(x: number, y: number, vx: number, vy: number): void;
  setBricksForTest(
    list: readonly {
      readonly kind: BrickKind;
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly hp?: number;
    }[],
  ): void;
  step(dtMs: number): readonly BrickBreakerEvent[];
  getSnapshot(): BrickBreakerSnapshot;
}

export const MAX_SCORE = 2000;
const MISS_PENALTY = 10;
const CLEAR_BONUS = 40;
const RELAUNCH_DELAY_SEC = 0.35;
const SUBSTEP_SEC = 1 / 120;
const VELOCITY_SCALE = 1 / 60;
const WALL_THICKNESS = 44;
const ARENA_SIDE_PAD = 16;
const ARENA_TOP_Y = 96;
const MIN_VERTICAL_RATIO = 0.25;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function createBrickBreakerSimulation(
  config: BrickBreakerConfig = {},
): BrickBreakerSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 30);
  const brickPoints = config.brickPoints ?? 10;
  const goldBrickPoints = config.goldBrickPoints ?? 25;
  const ballSpeed = config.ballSpeed ?? 420;
  const maxBallSpeed = Math.round(ballSpeed * 1.38);

  const paddleWidth = 148;
  const paddleHeight = 22;
  const paddleY = 852;
  const ballRadius = 17;

  let status: BrickBreakerStatus = "idle";
  let destroyed = false;
  let elapsedSec = 0;
  let physicsAccumSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let wave = 1;
  let bricksBroken = 0;
  let goldBroken = 0;
  let misses = 0;
  let shakeSec = 0;
  let relaunchTimerSec = 0;
  let paddleX = logicalWidth / 2;
  let nextId = 1;
  let rngState = 0x5f3759df;

  const bricks: Brick[] = [];
  const particles: BrickParticle[] = [];
  const popups: BrickScorePopup[] = [];
  const ball: BrickBall = {
    x: logicalWidth / 2,
    y: paddleY - paddleHeight / 2 - ballRadius - 4,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: ballRadius,
    active: false,
  };

  let ballBodyId: number | null = null;
  let paddleBodyId: number | null = null;
  const brickBodyById = new Map<number, number>();
  const brickByBodyId = new Map<number, Brick>();

  let hitPaddleThisSubstep = false;
  let hitWallThisSubstep = false;
  const hitBricksThisSubstep = new Set<number>();

  const world: PhysicsWorld2D = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 0,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });

  world.onCollisionStart((pairs) => {
    if (ballBodyId === null) return;
    for (const pair of pairs) {
      if (pair.bodyAId !== ballBodyId && pair.bodyBId !== ballBodyId) continue;
      const otherBodyId =
        pair.bodyAId === ballBodyId ? pair.bodyBId : pair.bodyAId;
      const otherLabel =
        pair.bodyAId === ballBodyId ? pair.labelB : pair.labelA;
      if (otherLabel === "paddle") {
        hitPaddleThisSubstep = true;
      } else if (otherLabel.startsWith("wall-")) {
        hitWallThisSubstep = true;
      } else {
        const brick = brickByBodyId.get(otherBodyId);
        if (brick && brick.alive) {
          hitBricksThisSubstep.add(brick.id);
        }
      }
    }
  });

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const clampPaddle = (x: number): number => {
    const half = paddleWidth / 2;
    return clamp(x, half + ARENA_SIDE_PAD, logicalWidth - half - ARENA_SIDE_PAD);
  };

  const addStaticWallsAndPaddle = (): void => {
    if (destroyed) return;
    const halfWall = WALL_THICKNESS / 2;
    const arenaW = logicalWidth - ARENA_SIDE_PAD * 2;
    const arenaH = logicalHeight - ARENA_TOP_Y + 80;
    const wallOpts = {
      isStatic: true,
      restitution: 1,
      friction: 0,
    };

    world.addRect({
      ...wallOpts,
      label: "wall-left",
      x: ARENA_SIDE_PAD - halfWall,
      y: ARENA_TOP_Y + arenaH / 2 - 40,
      width: WALL_THICKNESS,
      height: arenaH + WALL_THICKNESS * 2,
    });
    world.addRect({
      ...wallOpts,
      label: "wall-right",
      x: logicalWidth - ARENA_SIDE_PAD + halfWall,
      y: ARENA_TOP_Y + arenaH / 2 - 40,
      width: WALL_THICKNESS,
      height: arenaH + WALL_THICKNESS * 2,
    });
    world.addRect({
      ...wallOpts,
      label: "wall-top",
      x: logicalWidth / 2,
      y: ARENA_TOP_Y - halfWall,
      width: arenaW + WALL_THICKNESS * 2,
      height: WALL_THICKNESS,
    });

    paddleBodyId = world.addRect({
      isStatic: true,
      restitution: 1,
      friction: 0,
      label: "paddle",
      x: paddleX,
      y: paddleY,
      width: paddleWidth,
      height: paddleHeight,
    });
  };

  const clearBrickBodies = (): void => {
    for (const bodyId of brickBodyById.values()) {
      world.removeBody(bodyId);
    }
    brickBodyById.clear();
    brickByBodyId.clear();
  };

  const registerBrickBodies = (): void => {
    if (destroyed) return;
    clearBrickBodies();
    for (const brick of bricks) {
      if (!brick.alive) continue;
      const bodyId = world.addRect({
        isStatic: true,
        restitution: 1,
        friction: 0,
        label: `brick-${brick.id}`,
        x: brick.x + brick.width / 2,
        y: brick.y + brick.height / 2,
        width: brick.width,
        height: brick.height,
      });
      brickBodyById.set(brick.id, bodyId);
      brickByBodyId.set(bodyId, brick);
    }
  };

  const removeBallBody = (): void => {
    if (ballBodyId !== null) {
      world.removeBody(ballBodyId);
      ballBodyId = null;
    }
  };

  const ensureBallBody = (): number | null => {
    if (destroyed) return null;
    if (ballBodyId !== null) {
      world.setPosition(ballBodyId, ball.x, ball.y);
      world.setVelocity(
        ballBodyId,
        ball.vx * VELOCITY_SCALE,
        ball.vy * VELOCITY_SCALE,
      );
      return ballBodyId;
    }
    ballBodyId = world.addCircle({
      x: ball.x,
      y: ball.y,
      radius: ball.radius,
      label: "ball",
      restitution: 1,
      friction: 0,
      frictionAir: 0,
      density: 0.002,
    });
    world.setVelocity(
      ballBodyId,
      ball.vx * VELOCITY_SCALE,
      ball.vy * VELOCITY_SCALE,
    );
    return ballBodyId;
  };

  const buildFormation = (): void => {
    bricks.length = 0;
    const cols = 6;
    const rows = 4;
    const gap = 14;
    const sidePad = 48;
    const brickW = (logicalWidth - sidePad * 2 - gap * (cols - 1)) / cols;
    const brickH = 44;
    const topY = 176;

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const isGold =
          (r === 0 && (c === 2 || c === 3)) ||
          (r === 2 && (c === 0 || c === cols - 1)) ||
          (wave % 2 === 0 && r === 1 && (c === 1 || c === 4));
        const maxHp = wave >= 2 && isGold ? 2 : 1;
        bricks.push({
          id: nextId++,
          kind: isGold ? "gold" : "normal",
          x: sidePad + c * (brickW + gap),
          y: topY + r * (brickH + gap),
          width: brickW,
          height: brickH,
          hp: maxHp,
          maxHp,
          alive: true,
        });
      }
    }
    registerBrickBodies();
  };

  const launchBallFromPaddle = (): void => {
    if (destroyed) return;
    const dir = nextRand() < 0.5 ? -1 : 1;
    const angle = (0.28 + nextRand() * 0.22) * Math.PI * dir;
    ball.x = paddleX;
    ball.y = paddleY - paddleHeight / 2 - ballRadius - 4;
    ball.vx = Math.sin(angle) * ballSpeed;
    ball.vy = -Math.cos(angle) * ballSpeed;
    ball.angle = 0;
    ball.active = true;
    relaunchTimerSec = 0;
    ensureBallBody();
  };

  const enforceSpeedAndAntiStuck = (
    rawVx: number,
    rawVy: number,
  ): { readonly vx: number; readonly vy: number } => {
    let vx = rawVx;
    let vy = rawVy;
    let speed = Math.hypot(vx, vy);
    if (!Number.isFinite(speed) || speed < 1e-3) {
      return { vx: ballSpeed * 0.5, vy: -ballSpeed * 0.866 };
    }
    const targetSpeed = clamp(speed, ballSpeed, maxBallSpeed);
    const scale = targetSpeed / speed;
    vx *= scale;
    vy *= scale;
    speed = targetSpeed;

    // Anti-stuck horizontal angle guard: prevent shallow horizontal bounce lock
    const minVy = speed * MIN_VERTICAL_RATIO;
    if (Math.abs(vy) < minVy) {
      const signY =
        Math.abs(vy) > 1
          ? vy > 0
            ? 1
            : -1
          : ball.y < logicalHeight * 0.45
            ? 1
            : -1;
      vy = signY * minVy;
      const remX = Math.sqrt(Math.max(1, speed * speed - vy * vy));
      vx = (vx >= 0 ? 1 : -1) * remX;
    }

    return { vx, vy };
  };

  const resetInternal = (): void => {
    if (destroyed) return;
    elapsedSec = 0;
    physicsAccumSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    wave = 1;
    bricksBroken = 0;
    goldBroken = 0;
    misses = 0;
    shakeSec = 0;
    relaunchTimerSec = 0;
    paddleX = logicalWidth / 2;
    rngState = 0x5f3759df;
    particles.length = 0;
    popups.length = 0;

    world.clear();
    ballBodyId = null;
    paddleBodyId = null;
    brickBodyById.clear();
    brickByBodyId.clear();

    addStaticWallsAndPaddle();
    buildFormation();

    ball.x = paddleX;
    ball.y = paddleY - paddleHeight / 2 - ballRadius - 4;
    ball.vx = 0;
    ball.vy = 0;
    ball.angle = 0;
    ball.active = false;
  };

  resetInternal();

  return {
    start(): void {
      if (destroyed) return;
      resetInternal();
      status = "running";
      launchBallFromPaddle();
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

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      ballBodyId = null;
      paddleBodyId = null;
      brickBodyById.clear();
      brickByBodyId.clear();
      world.destroy();
    },

    setPaddleX(x: number): void {
      if (destroyed || status === "paused" || !Number.isFinite(x)) return;
      paddleX = clampPaddle(x);
      if (paddleBodyId !== null) {
        world.setPosition(paddleBodyId, paddleX, paddleY);
      }
      if (!ball.active && status === "running") {
        ball.x = paddleX;
      }
    },

    movePaddleBy(dx: number): void {
      if (destroyed || status === "paused" || !Number.isFinite(dx)) return;
      paddleX = clampPaddle(paddleX + dx);
      if (paddleBodyId !== null) {
        world.setPosition(paddleBodyId, paddleX, paddleY);
      }
      if (!ball.active && status === "running") {
        ball.x = paddleX;
      }
    },

    setBallForTest(x: number, y: number, vx: number, vy: number): void {
      if (destroyed) return;
      ball.x = x;
      ball.y = y;
      ball.vx = vx;
      ball.vy = vy;
      ball.active = true;
      relaunchTimerSec = 0;
      ensureBallBody();
    },

    setBricksForTest(list): void {
      if (destroyed) return;
      bricks.length = 0;
      for (const item of list) {
        const hp = Math.max(1, Math.floor(item.hp ?? 1));
        bricks.push({
          id: nextId++,
          kind: item.kind,
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
          hp,
          maxHp: hp,
          alive: true,
        });
      }
      registerBrickBodies();
    },

    step(dtMs: number): readonly BrickBreakerEvent[] {
      if (destroyed || status !== "running") return [];
      const totalDt = Math.max(0, dtMs) / 1000;
      if (!Number.isFinite(totalDt) || totalDt <= 0) return [];

      const events: BrickBreakerEvent[] = [];
      physicsAccumSec += totalDt;

      while (physicsAccumSec >= SUBSTEP_SEC - 1e-9) {
        physicsAccumSec = Math.max(0, physicsAccumSec - SUBSTEP_SEC);
        if (status !== "running") break;

        elapsedSec += SUBSTEP_SEC;
        shakeSec = Math.max(0, shakeSec - SUBSTEP_SEC);

        for (let i = popups.length - 1; i >= 0; i -= 1) {
          const pop = popups[i]!;
          pop.ageSec += SUBSTEP_SEC;
          if (pop.ageSec >= pop.maxAgeSec) popups.splice(i, 1);
        }

        if (paddleBodyId !== null) {
          world.setPosition(paddleBodyId, paddleX, paddleY);
        }

        if (!ball.active) {
          relaunchTimerSec = Math.max(0, relaunchTimerSec - SUBSTEP_SEC);
          ball.x = paddleX;
          ball.y = paddleY - paddleHeight / 2 - ballRadius - 4;
          if (relaunchTimerSec <= 0) {
            launchBallFromPaddle();
          }
        } else if (ballBodyId !== null) {
          hitPaddleThisSubstep = false;
          hitWallThisSubstep = false;
          hitBricksThisSubstep.clear();

          world.step(SUBSTEP_SEC);

          const snap = world.getBody(ballBodyId);
          if (snap) {
            ball.x = snap.x;
            ball.y = snap.y;
            ball.angle = snap.angle;
            let vx = snap.vx / VELOCITY_SCALE;
            let vy = snap.vy / VELOCITY_SCALE;

            if (hitPaddleThisSubstep) {
              const pTop = paddleY - paddleHeight / 2;
              if (ball.y > pTop - ball.radius) {
                ball.y = pTop - ball.radius;
                world.setPosition(ballBodyId, ball.x, ball.y);
              }
              const rel = clamp((ball.x - paddleX) / (paddleWidth / 2), -1, 1);
              const bounceAngle = rel * 1.05;
              const speed = clamp(
                Math.max(ballSpeed, Math.hypot(vx, vy)),
                ballSpeed,
                maxBallSpeed,
              );
              vx = Math.sin(bounceAngle) * speed;
              vy = -Math.max(speed * 0.48, Math.cos(bounceAngle) * speed);
              events.push({ kind: "paddle_bounce", x: ball.x, y: pTop });
            }

            if (hitWallThisSubstep) {
              events.push({ kind: "wall_bounce", x: ball.x, y: ball.y });
            }

            // Process destructible brick impacts
            if (hitBricksThisSubstep.size > 0) {
              for (const hitId of hitBricksThisSubstep) {
                const brick = bricks.find((b) => b.id === hitId);
                if (!brick || !brick.alive) continue;

                brick.hp = Math.max(0, brick.hp - 1);
                const broken = brick.hp <= 0;
                combo += 1;
                if (combo > maxCombo) maxCombo = combo;

                const streakBonus =
                  combo >= 3 ? Math.min(15, (combo - 2) * 5) : 0;
                const basePts = broken
                  ? brick.kind === "gold"
                    ? goldBrickPoints
                    : brickPoints
                  : Math.max(5, Math.floor(brickPoints / 2));
                const pts = basePts + streakBonus;

                const prev = score;
                score = clamp(score + pts, 0, MAX_SCORE);
                const appliedDelta = score - prev;

                if (broken) {
                  brick.alive = false;
                  bricksBroken += 1;
                  if (brick.kind === "gold") goldBroken += 1;
                  const bId = brickBodyById.get(brick.id);
                  if (bId !== undefined) {
                    world.removeBody(bId);
                    brickBodyById.delete(brick.id);
                    brickByBodyId.delete(bId);
                  }
                }

                const cx = brick.x + brick.width / 2;
                const cy = brick.y + brick.height / 2;
                popups.push({
                  x: cx,
                  y: cy,
                  text: !broken
                    ? `破甲 +${pts}`
                    : brick.kind === "gold"
                      ? `金砖 +${pts}`
                      : combo >= 3
                        ? `${combo}连击 +${pts}`
                        : `+${pts}`,
                  color:
                    brick.kind === "gold"
                      ? "#FDE047"
                      : combo >= 3
                        ? "#67E8F9"
                        : "#E0F2FE",
                  ageSec: 0,
                  maxAgeSec: 0.65,
                });

                events.push({
                  kind: "brick_hit",
                  brickKind: brick.kind,
                  points: pts,
                  appliedDelta,
                  score,
                  combo,
                  x: cx,
                  y: cy,
                  broken,
                });

                // Slight progressive speed ramp on combo hits
                const boostedSpeed = Math.min(
                  maxBallSpeed,
                  Math.hypot(vx, vy) * 1.015,
                );
                const curSpeed = Math.hypot(vx, vy) || 1;
                vx = (vx / curSpeed) * boostedSpeed;
                vy = (vy / curSpeed) * boostedSpeed;

                if (bricks.every((b) => !b.alive)) {
                  const prevClear = score;
                  score = clamp(score + CLEAR_BONUS, 0, MAX_SCORE);
                  const clearDelta = score - prevClear;
                  wave += 1;
                  buildFormation();
                  // Keep ball clear of newly spawned brick grid so it never overlaps static bricks
                  const formationClearY = 435;
                  if (ball.y < formationClearY) {
                    ball.y = formationClearY;
                    world.setPosition(ballBodyId, ball.x, ball.y);
                  }
                  if (vy < ballSpeed * 0.65) {
                    vy = Math.max(Math.abs(vy), ballSpeed * 0.75);
                  }
                  popups.push({
                    x: logicalWidth / 2,
                    y: 340,
                    text: `清场 +${CLEAR_BONUS}`,
                    color: "#FDE047",
                    ageSec: 0,
                    maxAgeSec: 0.9,
                  });
                  events.push({
                    kind: "wave_cleared",
                    bonus: CLEAR_BONUS,
                    appliedDelta: clearDelta,
                    score,
                    wave,
                  });
                  break;
                }
              }
            }

            const guarded = enforceSpeedAndAntiStuck(vx, vy);
            ball.vx = guarded.vx;
            ball.vy = guarded.vy;
            world.setVelocity(
              ballBodyId,
              ball.vx * VELOCITY_SCALE,
              ball.vy * VELOCITY_SCALE,
            );

            // Missed bottom boundary
            if (ball.y - ball.radius > logicalHeight + 16) {
              misses += 1;
              combo = 0;
              shakeSec = 0.28;
              const prev = score;
              score = clamp(score - MISS_PENALTY, 0, MAX_SCORE);
              const appliedDelta = score - prev;
              ball.active = false;
              ball.vx = 0;
              ball.vy = 0;
              removeBallBody();
              relaunchTimerSec = RELAUNCH_DELAY_SEC;
              popups.push({
                x: logicalWidth / 2,
                y: paddleY - 64,
                text: `漏球 -${MISS_PENALTY}`,
                color: "#FCA5A5",
                ageSec: 0,
                maxAgeSec: 0.72,
              });
              events.push({
                kind: "ball_missed",
                penalty: MISS_PENALTY,
                appliedDelta,
                score,
              });
            }
          }
        }

        if (elapsedSec >= durationSec - 1e-6) {
          status = "finished";
          removeBallBody();
          const durationMs = Math.round(elapsedSec * 1000);
          events.push({
            kind: "finish",
            score,
            durationMs,
            metrics: { bricksBroken, goldBroken, wave, misses, maxCombo },
          });
          break;
        }
      }

      return events;
    },

    getSnapshot(): BrickBreakerSnapshot {
      const remainingMs = Math.max(
        0,
        Math.round((durationSec - elapsedSec) * 1000),
      );
      return {
        status,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs,
        score,
        combo,
        maxCombo,
        wave,
        paddleX,
        paddleY,
        paddleWidth,
        paddleHeight,
        ball,
        bricks,
        particles,
        popups,
        shakeSec,
        relaunchTimerSec,
      };
    },
  };
}
