import { clamp } from "@h5-games/canvas-kit";

export type TennisRallyPhase = "idle" | "playing" | "paused" | "ended";
export type TennisHitKind = "none" | "return" | "smash" | "bot";

export interface TennisCornerZone {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  hot: boolean;
  flashTimer: number;
}

export interface TennisTrailPoint {
  readonly x: number;
  readonly y: number;
}

export interface TennisPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface TennisBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface TennisRallyStepResult {
  readonly scoreDelta: number;
  readonly hitKind: TennisHitKind;
  readonly aceScored: boolean;
  readonly cornerBonus: boolean;
  readonly missed: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly TennisBurstPoint[];
}

export const COURT_LEFT = 86;
export const COURT_RIGHT = 664;
export const COURT_TOP = 124;
export const COURT_BOTTOM = 794;
export const NET_Y = 456;
export const PLAYER_Y = 742;
export const BOT_Y = 178;
export const PLAYER_HALF_W = 64;
export const BOT_HALF_W = 50;
export const BALL_RADIUS = 15;
export const MAX_SCORE = 2000;

const MIN_PLAYER_X = COURT_LEFT + PLAYER_HALF_W + 4;
const MAX_PLAYER_X = COURT_RIGHT - PLAYER_HALF_W - 4;
const PLAYER_KEY_SPEED = 580;
const BOT_MAX_SPEED = 325;

export class TennisRallySimulation {
  phase: TennisRallyPhase = "idle";
  score = 0;
  combo = 0;
  rallyCount = 0;
  aces = 0;
  elapsedSec = 0;
  durationSec: number;

  playerX = 375;
  botX = 375;
  ballX = 375;
  ballY = BOT_Y + 42;
  ballVx = 170;
  ballVy = 480;
  ballSpin = 0;
  ballInPlay = false;
  ballSmashLit = false;

  swingTimer = 0;
  botSwingTimer = 0;
  netRippleTimer = 0;
  serveDelay = 0;
  bannerText = "";
  bannerTimer = 0;
  shakeTimer = 0;

  corners: [TennisCornerZone, TennisCornerZone] = [
    { x: 162, y: 204, radius: 52, hot: true, flashTimer: 0 },
    { x: 588, y: 204, radius: 52, hot: false, flashTimer: 0 },
  ];
  trail: TennisTrailPoint[] = [];
  popups: TennisPopup[] = [];

  private steerDir: -1 | 0 | 1 = 0;
  private cornerHitCooldown = 0;
  private destroyed = false;
  private readonly rng: () => number;

  constructor(durationSec = 30, rng: () => number = Math.random) {
    this.durationSec = Math.max(5, durationSec);
    this.rng = rng;
  }

  private addScore(points: number): number {
    const gain = Math.max(0, Math.min(MAX_SCORE - this.score, Math.round(points)));
    this.score = clamp(this.score + gain, 0, MAX_SCORE);
    return gain;
  }

  private serveBall(): void {
    this.ballX = clamp(this.botX, COURT_LEFT + 70, COURT_RIGHT - 70);
    this.ballY = BOT_Y + 34;
    const spread = (this.rng() - 0.5) * 320;
    this.ballVx = clamp(spread, -210, 210);
    this.ballVy = 490 + Math.min(120, this.combo * 14);
    this.ballInPlay = true;
    this.ballSmashLit = false;
    this.botSwingTimer = 0.2;
    this.trail = [];
    this.cornerHitCooldown = 0;
  }

  private flipHotCorner(): void {
    const leftHot = this.corners[0].hot;
    this.corners[0].hot = !leftHot;
    this.corners[1].hot = leftHot;
  }

  start(): void {
    if (this.destroyed) return;
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.rallyCount = 0;
    this.aces = 0;
    this.elapsedSec = 0;
    this.playerX = 375;
    this.botX = 375;
    this.steerDir = 0;
    this.swingTimer = 0;
    this.botSwingTimer = 0;
    this.netRippleTimer = 0;
    this.serveDelay = 0;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.shakeTimer = 0;
    this.popups = [];
    this.trail = [];
    this.corners[0].hot = true;
    this.corners[0].flashTimer = 0;
    this.corners[1].hot = false;
    this.corners[1].flashTimer = 0;
    this.serveBall();
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.steerDir = 0;
    }
  }

  resume(): void {
    if (this.phase === "paused" && !this.destroyed) {
      this.phase = "playing";
    }
  }

  reset(): void {
    if (this.destroyed) return;
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.rallyCount = 0;
    this.aces = 0;
    this.elapsedSec = 0;
    this.playerX = 375;
    this.botX = 375;
    this.ballX = 375;
    this.ballY = BOT_Y + 42;
    this.ballVx = 0;
    this.ballVy = 0;
    this.ballInPlay = false;
    this.ballSmashLit = false;
    this.steerDir = 0;
    this.swingTimer = 0;
    this.serveDelay = 0;
    this.popups = [];
    this.trail = [];
    this.bannerText = "";
    this.bannerTimer = 0;
  }

  setPlayerX(x: number): void {
    if (this.destroyed || !Number.isFinite(x)) return;
    this.playerX = clamp(x, MIN_PLAYER_X, MAX_PLAYER_X);
  }

  setSteerDir(dir: -1 | 0 | 1): void {
    this.steerDir = dir;
  }

  triggerSwing(): boolean {
    if (this.destroyed || this.phase !== "playing") return false;
    this.swingTimer = 0.24;
    return true;
  }

  step(dtSec: number): TennisRallyStepResult {
    if (this.destroyed || this.phase !== "playing") {
      return {
        scoreDelta: 0,
        hitKind: "none",
        aceScored: false,
        cornerBonus: false,
        missed: false,
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        hitKind: "none",
        aceScored: false,
        cornerBonus: false,
        missed: false,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.botSwingTimer = Math.max(0, this.botSwingTimer - dt);
    this.netRippleTimer = Math.max(0, this.netRippleTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    this.cornerHitCooldown = Math.max(0, this.cornerHitCooldown - dt);
    for (const c of this.corners) {
      c.flashTimer = Math.max(0, c.flashTimer - dt);
    }

    if (this.steerDir !== 0) {
      this.setPlayerX(this.playerX + this.steerDir * PLAYER_KEY_SPEED * dt);
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 44 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    let scoreDelta = 0;
    let hitKind: TennisHitKind = "none";
    let aceScored = false;
    let cornerBonus = false;
    let missed = false;
    const burstPoints: TennisBurstPoint[] = [];

    if (!this.ballInPlay) {
      this.serveDelay = Math.max(0, this.serveDelay - dt);
      if (this.serveDelay === 0) {
        this.serveBall();
      }
    } else {
      const prevY = this.ballY;
      this.ballX += this.ballVx * dt;
      this.ballY += this.ballVy * dt;
      this.ballSpin += dt * 14;

      this.trail.push({ x: this.ballX, y: this.ballY });
      if (this.trail.length > 10) {
        this.trail.shift();
      }

      // Crossing net triggers net wave
      if (
        (prevY < NET_Y && this.ballY >= NET_Y) ||
        (prevY > NET_Y && this.ballY <= NET_Y)
      ) {
        this.netRippleTimer = 0.25;
      }

      // Side-wall rebound inside court sidelines
      if (this.ballX - BALL_RADIUS < COURT_LEFT) {
        this.ballX = COURT_LEFT + BALL_RADIUS;
        this.ballVx = Math.abs(this.ballVx) * 0.96;
      } else if (this.ballX + BALL_RADIUS > COURT_RIGHT) {
        this.ballX = COURT_RIGHT - BALL_RADIUS;
        this.ballVx = -Math.abs(this.ballVx) * 0.96;
      }

      // Opponent bot AI chases incoming balls on upper half
      const botTargetX =
        this.ballVy < 0 ? this.ballX : 375 + (this.ballX - 375) * 0.35;
      const botDx = botTargetX - this.botX;
      const botStep = clamp(botDx, -BOT_MAX_SPEED * dt, BOT_MAX_SPEED * dt);
      this.botX = clamp(
        this.botX + botStep,
        COURT_LEFT + BOT_HALF_W + 6,
        COURT_RIGHT - BOT_HALF_W - 6,
      );

      // Check player racket return / sweet-spot smash
      if (
        this.ballVy > 0 &&
        this.ballY + BALL_RADIUS >= PLAYER_Y - 18 &&
        this.ballY - BALL_RADIUS <= PLAYER_Y + 26 &&
        Math.abs(this.ballX - this.playerX) <= PLAYER_HALF_W + BALL_RADIUS + 8
      ) {
        const offset = clamp(
          (this.ballX - this.playerX) / PLAYER_HALF_W,
          -1,
          1,
        );
        const isSweetSpot =
          this.swingTimer > 0 || Math.abs(offset) <= 0.34;
        const isActiveSmash = this.swingTimer > 0;

        this.rallyCount += 1;
        this.combo += 1;
        this.ballY = PLAYER_Y - 18 - BALL_RADIUS;

        const baseSpeed = isActiveSmash
          ? 740
          : isSweetSpot
            ? 640
            : 560;
        const speed = Math.min(880, baseSpeed + this.combo * 12);
        const angleRad = offset * 0.72;
        this.ballVx = Math.sin(angleRad) * speed;
        this.ballVy = -Math.cos(angleRad) * speed;
        this.ballSmashLit = isActiveSmash;
        hitKind = isActiveSmash ? "smash" : "return";

        const basePts = isActiveSmash ? 20 : isSweetSpot ? 14 : 10;
        const comboBonus = Math.min(20, (this.combo - 1) * 3);
        const gain = this.addScore(basePts + comboBonus);
        scoreDelta += gain;
        if (isActiveSmash) {
          this.shakeTimer = 0.14;
        }

        burstPoints.push({
          x: this.ballX,
          y: PLAYER_Y - 16,
          color: isActiveSmash ? "#FACC15" : "#D9F99D",
          major: isActiveSmash,
        });
        this.popups.push({
          x: clamp(this.ballX, 130, 620),
          y: PLAYER_Y - 46,
          text: isActiveSmash
            ? `扣杀 +${gain}!`
            : this.combo >= 3
              ? `+${gain} ×${this.combo}`
              : `+${gain}`,
          color: isActiveSmash ? "#FDE047" : "#D9F99D",
          timer: 0.72,
          maxTimer: 0.72,
        });
      }

      // Check glowing corner bonus zones when ball flies upward
      if (this.ballVy < 0 && this.cornerHitCooldown <= 0) {
        for (const corner of this.corners) {
          const dist = Math.hypot(this.ballX - corner.x, this.ballY - corner.y);
          if (dist <= corner.radius + BALL_RADIUS) {
            this.cornerHitCooldown = 0.45;
            corner.flashTimer = 0.45;
            cornerBonus = true;
            const bonusPts = corner.hot ? 28 : 16;
            const gain = this.addScore(bonusPts);
            scoreDelta += gain;
            burstPoints.push({
              x: corner.x,
              y: corner.y,
              color: corner.hot ? "#FACC15" : "#38BDF8",
              major: corner.hot,
            });
            this.popups.push({
              x: clamp(corner.x, 145, 605),
              y: corner.y + 34,
              text: corner.hot ? `金角压线 +${gain}!` : `底角加分 +${gain}`,
              color: corner.hot ? "#FDE047" : "#67E8F9",
              timer: 0.8,
              maxTimer: 0.8,
            });
            this.flipHotCorner();
            break;
          }
        }
      }

      // Check opponent bot return
      if (
        this.ballVy < 0 &&
        this.ballY - BALL_RADIUS <= BOT_Y + 18 &&
        this.ballY + BALL_RADIUS >= BOT_Y - 20 &&
        Math.abs(this.ballX - this.botX) <= BOT_HALF_W + BALL_RADIUS
      ) {
        hitKind = "bot";
        this.botSwingTimer = 0.22;
        this.ballY = BOT_Y + 18 + BALL_RADIUS;
        const botOffset = clamp(
          (this.ballX - this.botX) / BOT_HALF_W,
          -1,
          1,
        );
        const returnSpeed = clamp(520 + this.combo * 14, 520, 740);
        const aimBias = (this.rng() - 0.5) * 0.45 + botOffset * 0.45;
        const returnAngle = clamp(aimBias, -0.68, 0.68);
        this.ballVx = Math.sin(returnAngle) * returnSpeed;
        this.ballVy = Math.cos(returnAngle) * returnSpeed;
        this.ballSmashLit = false;
        burstPoints.push({
          x: this.ballX,
          y: BOT_Y + 14,
          color: "#38BDF8",
          major: false,
        });
      }

      // Ace past opponent baseline!
      if (this.ballY < COURT_TOP - 14) {
        aceScored = true;
        this.aces += 1;
        this.combo += 1;
        const gain = this.addScore(30 + Math.min(20, (this.combo - 1) * 4));
        scoreDelta += gain;
        this.bannerText = `ACE 制胜分! +${gain}`;
        this.bannerTimer = 0.85;
        this.shakeTimer = 0.16;
        burstPoints.push({
          x: clamp(this.ballX, 130, 620),
          y: COURT_TOP + 16,
          color: "#FACC15",
          major: true,
        });
        this.ballInPlay = false;
        this.serveDelay = 0.46;
      } else if (this.ballY > COURT_BOTTOM + 24) {
        // Player missed ball
        missed = true;
        this.combo = 0;
        this.popups.push({
          x: clamp(this.ballX, 150, 600),
          y: COURT_BOTTOM - 40,
          text: "漏球 · 连击重置",
          color: "#FB7185",
          timer: 0.72,
          maxTimer: 0.72,
        });
        this.ballInPlay = false;
        this.serveDelay = 0.52;
      }
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      return {
        scoreDelta,
        hitKind,
        aceScored,
        cornerBonus,
        missed,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      hitKind,
      aceScored,
      cornerBonus,
      missed,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    this.destroyed = true;
    this.phase = "ended";
    this.trail = [];
    this.popups = [];
  }
}
