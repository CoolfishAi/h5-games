import { clamp } from "@h5-games/canvas-kit";

export type TrampolineFlipPhase = "idle" | "playing" | "paused" | "ended";
export type LandingOutcome = "none" | "perfect" | "safe" | "wipeout";

export interface SkyStarRing {
  readonly id: number;
  x: number;
  y: number;
  readonly radius: number;
  collected: boolean;
  pulsePhase: number;
}

export interface FlipPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface FlipBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface TrampolineFlipStepResult {
  readonly scoreDelta: number;
  readonly starsCollected: number;
  readonly flipMilestone: number;
  readonly landing: LandingOutcome;
  readonly ended: boolean;
  readonly burstPoints: readonly FlipBurstPoint[];
}

export const TRAMPOLINE_Y = 746;
export const TRAMPOLINE_CENTER_X = 375;
export const TRAMPOLINE_HALF_W = 195;
export const SWEET_ZONE_HALF_W = 88;
export const ACROBAT_RADIUS = 30;
export const GRAVITY_PX_S2 = 1280;
export const BASE_BOUNCE_SPEED = 780;
export const MAX_BOUNCE_SPEED = 1040;
export const SPIN_RATE_RAD_S = 9.4;
export const MAX_SCORE = 2000;

const MIN_ACROBAT_X = TRAMPOLINE_CENTER_X - 155;
const MAX_ACROBAT_X = TRAMPOLINE_CENTER_X + 155;
const PERFECT_LAND_RAD = 0.62;
const SAFE_LAND_RAD = 0.72;

export function normalizeAngleRad(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class TrampolineFlipSimulation {
  phase: TrampolineFlipPhase = "idle";
  score = 0;
  combo = 0;
  totalFlips = 0;
  elapsedSec = 0;
  durationSec: number;

  acrobatX = TRAMPOLINE_CENTER_X;
  acrobatY = TRAMPOLINE_Y - ACROBAT_RADIUS;
  acrobatVy = 0;
  acrobatAngle = 0;
  angularVel = 0;
  airSpinAccum = 0;
  announcedAirFlips = 0;
  bouncePower = BASE_BOUNCE_SPEED;
  holdingSpin = false;
  bedDip = 0;
  bedDipVel = 0;
  shakeTimer = 0;
  bannerText = "";
  bannerTimer = 0;

  starRings: SkyStarRing[] = [];
  popups: FlipPopup[] = [];

  private steerDir: -1 | 0 | 1 = 0;
  private targetX: number | null = null;
  private nextRingId = 1;
  private destroyed = false;
  private readonly rng: () => number;

  constructor(durationSec = 30, rng: () => number = Math.random) {
    this.durationSec = Math.max(5, durationSec);
    this.rng = rng;
    this.spawnStarRings();
  }

  private addScore(points: number): number {
    const gain = Math.max(0, Math.min(MAX_SCORE - this.score, Math.round(points)));
    this.score = clamp(this.score + gain, 0, MAX_SCORE);
    return gain;
  }

  private spawnStarRings(): void {
    const heights = [530, 386, 250];
    this.starRings = heights.map((y, idx) => {
      const offset = (this.rng() - 0.5) * 210;
      return {
        id: this.nextRingId++,
        x: clamp(TRAMPOLINE_CENTER_X + offset, 230, 520),
        y,
        radius: 26,
        collected: false,
        pulsePhase: idx * 1.4,
      };
    });
  }

  start(): void {
    if (this.destroyed) return;
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.totalFlips = 0;
    this.elapsedSec = 0;
    this.acrobatX = TRAMPOLINE_CENTER_X;
    this.acrobatY = TRAMPOLINE_Y - ACROBAT_RADIUS - 4;
    this.bouncePower = BASE_BOUNCE_SPEED;
    this.acrobatVy = -this.bouncePower;
    this.acrobatAngle = 0;
    this.angularVel = 0;
    this.airSpinAccum = 0;
    this.announcedAirFlips = 0;
    this.holdingSpin = false;
    this.bedDip = 28;
    this.bedDipVel = 0;
    this.shakeTimer = 0;
    this.steerDir = 0;
    this.targetX = null;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.popups = [];
    this.spawnStarRings();
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.holdingSpin = false;
      this.steerDir = 0;
      this.targetX = null;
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
    this.totalFlips = 0;
    this.elapsedSec = 0;
    this.acrobatX = TRAMPOLINE_CENTER_X;
    this.acrobatY = TRAMPOLINE_Y - ACROBAT_RADIUS;
    this.acrobatVy = 0;
    this.acrobatAngle = 0;
    this.angularVel = 0;
    this.airSpinAccum = 0;
    this.announcedAirFlips = 0;
    this.bouncePower = BASE_BOUNCE_SPEED;
    this.holdingSpin = false;
    this.bedDip = 0;
    this.bedDipVel = 0;
    this.steerDir = 0;
    this.targetX = null;
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.spawnStarRings();
  }

  setHoldingSpin(active: boolean): void {
    if (this.destroyed) return;
    this.holdingSpin = active && this.phase === "playing";
  }

  setPointerTargetX(x: number | null): void {
    if (this.destroyed) return;
    this.targetX =
      x !== null && Number.isFinite(x)
        ? clamp(x, MIN_ACROBAT_X, MAX_ACROBAT_X)
        : null;
  }

  setSteerDir(dir: -1 | 0 | 1): void {
    this.steerDir = dir;
  }

  step(dtSec: number): TrampolineFlipStepResult {
    if (this.destroyed || this.phase !== "playing") {
      return {
        scoreDelta: 0,
        starsCollected: 0,
        flipMilestone: 0,
        landing: "none",
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        starsCollected: 0,
        flipMilestone: 0,
        landing: "none",
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    // Elastic spring trampoline bed recovery oscillation
    const springForce = -110 * this.bedDip - 14 * this.bedDipVel;
    this.bedDipVel += springForce * dt;
    this.bedDip += this.bedDipVel * dt;
    if (Math.abs(this.bedDip) < 0.2 && Math.abs(this.bedDipVel) < 0.5) {
      this.bedDip = 0;
      this.bedDipVel = 0;
    }

    for (const ring of this.starRings) {
      ring.pulsePhase += dt * 4.2;
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 44 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    let scoreDelta = 0;
    let starsCollected = 0;
    let flipMilestone = 0;
    let landing: LandingOutcome = "none";
    const burstPoints: FlipBurstPoint[] = [];

    // Horizontal drift steering
    if (this.steerDir !== 0) {
      this.acrobatX = clamp(
        this.acrobatX + this.steerDir * 320 * dt,
        MIN_ACROBAT_X,
        MAX_ACROBAT_X,
      );
    } else if (this.targetX !== null) {
      const dx = this.targetX - this.acrobatX;
      this.acrobatX = clamp(
        this.acrobatX + dx * Math.min(1, dt * 6.5),
        MIN_ACROBAT_X,
        MAX_ACROBAT_X,
      );
    }

    // Vertical gravity & aerial spin
    this.acrobatVy += GRAVITY_PX_S2 * dt;
    this.acrobatY += this.acrobatVy * dt;

    // Gentle ceiling cushion if bounce goes very high
    if (this.acrobatY < 116) {
      this.acrobatY = 116;
      if (this.acrobatVy < 0) this.acrobatVy = 0;
    }

    const airborne = this.acrobatY < TRAMPOLINE_Y - ACROBAT_RADIUS - 14;
    if (airborne) {
      if (this.holdingSpin) {
        this.angularVel = SPIN_RATE_RAD_S;
      } else {
        this.angularVel *= Math.pow(1e-10, dt);
        // Subtle upright stabilization assist when near upright & released
        const norm = normalizeAngleRad(this.acrobatAngle);
        if (Math.abs(norm) < 0.65) {
          const assistDelta = -norm * Math.min(1, dt * 10);
          this.acrobatAngle += assistDelta;
          if (assistDelta > 0) {
            this.airSpinAccum += assistDelta;
          }
        }
      }
      const dAngle = this.angularVel * dt;
      this.acrobatAngle += dAngle;
      this.airSpinAccum += Math.abs(dAngle);

      const completedNow = Math.floor(this.airSpinAccum / (Math.PI * 2));
      if (completedNow > this.announcedAirFlips) {
        this.announcedAirFlips = completedNow;
        flipMilestone = completedNow;
        burstPoints.push({
          x: this.acrobatX,
          y: this.acrobatY,
          color: "#FACC15",
          major: completedNow >= 2,
        });
        this.popups.push({
          x: clamp(this.acrobatX, 140, 610),
          y: Math.max(150, this.acrobatY - 34),
          text: `${completedNow}周空翻!`,
          color: "#FDE047",
          timer: 0.65,
          maxTimer: 0.65,
        });
      }
    }

    // Collect floating star rings in midair
    for (const ring of this.starRings) {
      if (ring.collected) continue;
      const dist = Math.hypot(this.acrobatX - ring.x, this.acrobatY - ring.y);
      if (dist <= ACROBAT_RADIUS + ring.radius + 8) {
        ring.collected = true;
        starsCollected += 1;
        const gain = this.addScore(15 + Math.min(15, this.combo * 2));
        scoreDelta += gain;
        burstPoints.push({
          x: ring.x,
          y: ring.y,
          color: "#FACC15",
          major: false,
        });
        this.popups.push({
          x: clamp(ring.x, 140, 610),
          y: ring.y - 20,
          text: `星环 +${gain}`,
          color: "#FDE047",
          timer: 0.7,
          maxTimer: 0.7,
        });
      }
    }

    // Check landing contact on spring trampoline bed
    const surfaceY = TRAMPOLINE_Y - ACROBAT_RADIUS;
    if (this.acrobatVy > 0 && this.acrobatY >= surfaceY) {
      this.acrobatY = surfaceY;
      const angleErr = Math.abs(normalizeAngleRad(this.acrobatAngle));
      const flips =
        angleErr <= PERFECT_LAND_RAD
          ? Math.floor((this.airSpinAccum + 0.35) / (Math.PI * 2))
          : Math.floor(this.airSpinAccum / (Math.PI * 2));
      const inSweet = Math.abs(this.acrobatX - TRAMPOLINE_CENTER_X) <= SWEET_ZONE_HALF_W;

      if (angleErr <= PERFECT_LAND_RAD && flips >= 1) {
        landing = "perfect";
        this.combo += 1;
        this.totalFlips += flips;
        const sweetBonus = inSweet ? 15 : 6;
        const comboBonus = Math.min(25, (this.combo - 1) * 5);
        const gain = this.addScore(flips * 22 + sweetBonus + comboBonus);
        scoreDelta += gain;
        this.bouncePower = clamp(
          this.bouncePower + 65,
          BASE_BOUNCE_SPEED,
          MAX_BOUNCE_SPEED,
        );
        this.bedDip = 44;
        this.bedDipVel = 120;
        burstPoints.push({
          x: this.acrobatX,
          y: TRAMPOLINE_Y,
          color: inSweet ? "#FACC15" : "#C084FC",
          major: true,
        });
        this.popups.push({
          x: clamp(this.acrobatX, 150, 600),
          y: TRAMPOLINE_Y - 68,
          text: inSweet ? `甜区完美 +${gain}!` : `稳落 +${gain}!`,
          color: "#FDE047",
          timer: 0.85,
          maxTimer: 0.85,
        });
        if (flips >= 2 || this.combo >= 3) {
          this.bannerText = `高空 ${flips}周连翻 ×${this.combo}!`;
          this.bannerTimer = 0.85;
        }
      } else if (angleErr <= SAFE_LAND_RAD) {
        landing = "safe";
        if (inSweet) {
          const gain = this.addScore(6);
          scoreDelta += gain;
          this.popups.push({
            x: clamp(this.acrobatX, 150, 600),
            y: TRAMPOLINE_Y - 64,
            text: `甜区起跳 +${gain}`,
            color: "#C4B5FD",
            timer: 0.65,
            maxTimer: 0.65,
          });
        }
        this.bouncePower = clamp(
          this.bouncePower + 20,
          BASE_BOUNCE_SPEED,
          MAX_BOUNCE_SPEED,
        );
        this.bedDip = 30;
        this.bedDipVel = 80;
        burstPoints.push({
          x: this.acrobatX,
          y: TRAMPOLINE_Y,
          color: "#A78BFA",
          major: false,
        });
      } else {
        landing = "wipeout";
        this.combo = 0;
        this.bouncePower = BASE_BOUNCE_SPEED;
        this.bedDip = 36;
        this.bedDipVel = 90;
        this.shakeTimer = 0.2;
        burstPoints.push({
          x: this.acrobatX,
          y: TRAMPOLINE_Y,
          color: "#FB7185",
          major: false,
        });
        this.popups.push({
          x: clamp(this.acrobatX, 150, 600),
          y: TRAMPOLINE_Y - 68,
          text: "落地歪了 · 连击重置",
          color: "#FDA4AF",
          timer: 0.8,
          maxTimer: 0.8,
        });
      }

      // Reset upright angle for next clean ascent and respawn collected star rings
      this.acrobatAngle = 0;
      this.angularVel = 0;
      this.airSpinAccum = 0;
      this.announcedAirFlips = 0;
      this.acrobatVy = -this.bouncePower;

      if (this.starRings.some((r) => r.collected)) {
        this.spawnStarRings();
      }
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      this.holdingSpin = false;
      return {
        scoreDelta,
        starsCollected,
        flipMilestone,
        landing,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      starsCollected,
      flipMilestone,
      landing,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    this.destroyed = true;
    this.phase = "ended";
    this.holdingSpin = false;
    this.starRings = [];
    this.popups = [];
  }
}
