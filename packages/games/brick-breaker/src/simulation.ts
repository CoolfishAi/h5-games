export type BrickBreakerStatus = "idle" | "running" | "paused" | "finished";
export type BrickKind = "normal" | "gold";

export interface Brick {
  readonly id: number;
  readonly kind: BrickKind;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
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
    }[],
  ): void;
  step(dtMs: number): readonly BrickBreakerEvent[];
  getSnapshot(): BrickBreakerSnapshot;
}

const MAX_SCORE = 2000;
const MISS_PENALTY = 10;
const CLEAR_BONUS = 40;
const RELAUNCH_DELAY_SEC = 0.35;

export function createBrickBreakerSimulation(
  config: BrickBreakerConfig = {},
): BrickBreakerSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 30);
  const brickPoints = config.brickPoints ?? 10;
  const goldBrickPoints = config.goldBrickPoints ?? 25;
  const ballSpeed = config.ballSpeed ?? 420;

  const paddleWidth = 148;
  const paddleHeight = 22;
  const paddleY = 852;
  const ballRadius = 17;

  let status: BrickBreakerStatus = "idle";
  let elapsedSec = 0;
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
    radius: ballRadius,
    active: false,
  };

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const clampPaddle = (x: number): number => {
    const half = paddleWidth / 2;
    return Math.max(half + 16, Math.min(logicalWidth - half - 16, x));
  };

  const spawnBurst = (x: number, y: number, color: string, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.45;
      const spd = 90 + nextRand() * 210;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 4 + nextRand() * 5,
        color,
        ageSec: 0,
        maxAgeSec: 0.45,
      });
    }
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
        bricks.push({
          id: nextId++,
          kind: isGold ? "gold" : "normal",
          x: sidePad + c * (brickW + gap),
          y: topY + r * (brickH + gap),
          width: brickW,
          height: brickH,
          alive: true,
        });
      }
    }
  };

  const launchBallFromPaddle = (): void => {
    const dir = nextRand() < 0.5 ? -1 : 1;
    const angle = (0.28 + nextRand() * 0.22) * Math.PI * dir;
    ball.x = paddleX;
    ball.y = paddleY - paddleHeight / 2 - ballRadius - 4;
    ball.vx = Math.sin(angle) * ballSpeed;
    ball.vy = -Math.cos(angle) * ballSpeed;
    ball.active = true;
    relaunchTimerSec = 0;
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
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
    particles.length = 0;
    popups.length = 0;
    buildFormation();
    ball.x = paddleX;
    ball.y = paddleY - paddleHeight / 2 - ballRadius - 4;
    ball.vx = 0;
    ball.vy = 0;
    ball.active = false;
  };

  resetInternal();

  return {
    start(): void {
      resetInternal();
      status = "running";
      launchBallFromPaddle();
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

    setPaddleX(x: number): void {
      if (!Number.isFinite(x)) return;
      paddleX = clampPaddle(x);
      if (!ball.active && status === "running") {
        ball.x = paddleX;
      }
    },

    movePaddleBy(dx: number): void {
      if (!Number.isFinite(dx)) return;
      paddleX = clampPaddle(paddleX + dx);
      if (!ball.active && status === "running") {
        ball.x = paddleX;
      }
    },

    setBallForTest(x: number, y: number, vx: number, vy: number): void {
      ball.x = x;
      ball.y = y;
      ball.vx = vx;
      ball.vy = vy;
      ball.active = true;
      relaunchTimerSec = 0;
    },

    setBricksForTest(list): void {
      bricks.length = 0;
      for (const item of list) {
        bricks.push({
          id: nextId++,
          kind: item.kind,
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height,
          alive: true,
        });
      }
    },

    step(dtMs: number): readonly BrickBreakerEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, Math.min(50, dtMs)) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);

      const events: BrickBreakerEvent[] = [];

      // Update particles and popups
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]!;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const pop = popups[i]!;
        pop.ageSec += dt;
        if (pop.ageSec >= pop.maxAgeSec) popups.splice(i, 1);
      }

      if (!ball.active) {
        relaunchTimerSec = Math.max(0, relaunchTimerSec - dt);
        ball.x = paddleX;
        ball.y = paddleY - paddleHeight / 2 - ballRadius - 4;
        if (relaunchTimerSec <= 0) {
          launchBallFromPaddle();
        }
      } else {
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Walls
        if (ball.x - ball.radius < 16) {
          ball.x = 16 + ball.radius;
          ball.vx = Math.abs(ball.vx);
        } else if (ball.x + ball.radius > logicalWidth - 16) {
          ball.x = logicalWidth - 16 - ball.radius;
          ball.vx = -Math.abs(ball.vx);
        }
        if (ball.y - ball.radius < 96) {
          ball.y = 96 + ball.radius;
          ball.vy = Math.abs(ball.vy);
        }

        // Paddle collision
        const pLeft = paddleX - paddleWidth / 2;
        const pRight = paddleX + paddleWidth / 2;
        const pTop = paddleY - paddleHeight / 2;
        const pBottom = paddleY + paddleHeight / 2;
        if (
          ball.vy > 0 &&
          ball.y + ball.radius >= pTop &&
          ball.y - ball.radius <= pBottom &&
          ball.x + ball.radius >= pLeft &&
          ball.x - ball.radius <= pRight
        ) {
          ball.y = pTop - ball.radius;
          const rel = Math.max(-1, Math.min(1, (ball.x - paddleX) / (paddleWidth / 2)));
          const bounceAngle = rel * 1.05;
          const speed = Math.max(ballSpeed, Math.hypot(ball.vx, ball.vy));
          ball.vx = Math.sin(bounceAngle) * speed;
          ball.vy = -Math.max(speed * 0.48, Math.cos(bounceAngle) * speed);
          events.push({ kind: "paddle_bounce" });
        }

        // Brick collision (one brick per step for crisp reflection)
        for (let i = 0; i < bricks.length; i += 1) {
          const brick = bricks[i]!;
          if (!brick.alive) continue;
          const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.width));
          const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.height));
          const dx = ball.x - closestX;
          const dy = ball.y - closestY;
          if (dx * dx + dy * dy <= ball.radius * ball.radius) {
            brick.alive = false;
            if (Math.abs(dx) > Math.abs(dy)) {
              ball.vx = -ball.vx;
            } else {
              ball.vy = -ball.vy;
            }
            const pts = brick.kind === "gold" ? goldBrickPoints : brickPoints;
            const prev = score;
            score = Math.min(MAX_SCORE, score + pts);
            const appliedDelta = score - prev;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            bricksBroken += 1;
            if (brick.kind === "gold") goldBroken += 1;

            const cx = brick.x + brick.width / 2;
            const cy = brick.y + brick.height / 2;
            spawnBurst(
              cx,
              cy,
              brick.kind === "gold" ? "#FDE047" : "#C084FC",
              brick.kind === "gold" ? 12 : 8,
            );
            popups.push({
              x: cx,
              y: cy,
              text: brick.kind === "gold" ? `金砖 +${pts}` : `+${pts}`,
              color: brick.kind === "gold" ? "#FDE047" : "#E0F2FE",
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
            });

            // Check wave clear
            if (bricks.every((b) => !b.alive)) {
              const prevClear = score;
              score = Math.min(MAX_SCORE, score + CLEAR_BONUS);
              const clearDelta = score - prevClear;
              wave += 1;
              buildFormation();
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
            }
            break;
          }
        }

        // Missed bottom boundary
        if (ball.y - ball.radius > logicalHeight + 16) {
          misses += 1;
          combo = 0;
          shakeSec = 0.28;
          const prev = score;
          score = Math.max(0, score - MISS_PENALTY);
          const appliedDelta = score - prev;
          ball.active = false;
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

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        events.push({
          kind: "finish",
          score,
          durationMs,
          metrics: { bricksBroken, goldBroken, wave, misses, maxCombo },
        });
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
