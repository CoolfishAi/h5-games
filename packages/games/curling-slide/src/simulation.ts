import { clamp } from "@h5-games/canvas-kit";

export type CurlingPhase = "idle" | "playing" | "paused" | "ended";
export type StoneTurnState = "ready" | "charging" | "sliding" | "scored";
export type HouseRingResult = "bullseye" | "inner" | "outer" | "miss";

export interface CurlingStone {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  angle: number;
  readonly radius: number;
  readonly team: "primary" | "accent";
}

export interface CurlingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface CurlingBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface CurlingStepResult {
  readonly scoreDelta: number;
  readonly ringResult: HouseRingResult | null;
  readonly stoneCollided: boolean;
  readonly sweeping: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly CurlingBurstPoint[];
}

export const RINK_LEFT = 122;
export const RINK_RIGHT = 628;
export const RINK_TOP = 74;
export const RINK_BOTTOM = 846;
export const HOUSE_X = 375;
export const HOUSE_Y = 250;
export const LAUNCH_X = 375;
export const LAUNCH_Y = 746;
export const STONE_RADIUS = 22;
export const BULLSEYE_RADIUS = 36;
export const INNER_RING_RADIUS = 84;
export const OUTER_RING_RADIUS = 138;
export const BASE_DECEL = 320;
export const SWEEP_DECEL = 145;
export const MAX_RESTING_STONES = 4;
export const MAX_SCORE = 2000;

export class CurlingSlideSimulation {
  phase: CurlingPhase = "idle";
  turnState: StoneTurnState = "ready";
  score = 0;
  combo = 0;
  round = 1;
  elapsedSec = 0;
  durationSec: number;
  aimOffsetX = 0;
  chargePower = 0.54;
  chargeDir: 1 | -1 = 1;
  sweepTimer = 0;
  sweepStrokes = 0;
  activeStone: CurlingStone | null = null;
  restingStones: CurlingStone[] = [];
  popups: CurlingPopup[] = [];
  bannerText = "";
  bannerTimer = 0;
  lastRingResult: HouseRingResult | null = null;

  private nextStoneId = 1;
  private scoredPauseTimer = 0;
  private destroyed = false;

  constructor(durationSec = 35) {
    this.durationSec = Math.max(5, durationSec);
    this.prepareNextStone();
  }

  private prepareNextStone(): void {
    const id = this.nextStoneId++;
    this.activeStone = {
      id,
      x: LAUNCH_X,
      y: LAUNCH_Y,
      vx: 0,
      vy: 0,
      spin: 0,
      angle: 0,
      radius: STONE_RADIUS,
      team: id % 2 === 1 ? "accent" : "primary",
    };
    this.turnState = "ready";
    this.chargePower = 0.54;
    this.chargeDir = 1;
    this.sweepTimer = 0;
    this.sweepStrokes = 0;
  }

  private addScore(points: number): number {
    const gain = Math.max(0, Math.min(MAX_SCORE - this.score, Math.round(points)));
    this.score = clamp(this.score + gain, 0, MAX_SCORE);
    return gain;
  }

  start(): void {
    if (this.destroyed) return;
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.round = 1;
    this.elapsedSec = 0;
    this.aimOffsetX = 0;
    this.restingStones = [];
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.scoredPauseTimer = 0;
    this.lastRingResult = null;
    this.prepareNextStone();
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      if (this.turnState === "charging") {
        this.turnState = "ready";
      }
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
    this.round = 1;
    this.elapsedSec = 0;
    this.aimOffsetX = 0;
    this.restingStones = [];
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.scoredPauseTimer = 0;
    this.lastRingResult = null;
    this.prepareNextStone();
  }

  setAimTargetX(x: number): void {
    if (this.destroyed || this.phase !== "playing") return;
    if (this.turnState !== "ready" && this.turnState !== "charging") return;
    this.aimOffsetX = clamp(x - LAUNCH_X, -155, 155);
  }

  beginCharge(targetX?: number): boolean {
    if (this.destroyed || this.phase !== "playing") return false;
    if (this.turnState !== "ready") return false;
    if (targetX !== undefined) {
      this.setAimTargetX(targetX);
    }
    this.turnState = "charging";
    this.chargePower = 0.24;
    this.chargeDir = 1;
    return true;
  }

  releaseLaunch(powerOverride?: number, aimOffsetOverride?: number): boolean {
    if (this.destroyed || this.phase !== "playing" || !this.activeStone) {
      return false;
    }
    if (this.turnState !== "ready" && this.turnState !== "charging") {
      return false;
    }
    const power = clamp(
      powerOverride !== undefined ? powerOverride : this.chargePower,
      0.16,
      1,
    );
    const offset = clamp(
      aimOffsetOverride !== undefined ? aimOffsetOverride : this.aimOffsetX,
      -155,
      155,
    );
    const speed = 370 + power * 360;
    const angleRad = Math.atan2(offset, LAUNCH_Y - HOUSE_Y);
    this.activeStone.vx = Math.sin(angleRad) * speed;
    this.activeStone.vy = -Math.cos(angleRad) * speed;
    this.activeStone.spin = offset === 0 ? 0.6 : Math.sign(offset) * 1.4;
    this.turnState = "sliding";
    this.sweepTimer = 0;
    this.sweepStrokes = 0;
    return true;
  }

  sweepIce(): boolean {
    if (this.destroyed || this.phase !== "playing") return false;
    if (this.turnState !== "sliding" || !this.activeStone) return false;
    this.sweepTimer = 0.28;
    this.sweepStrokes += 1;
    return true;
  }

  private evaluateRing(x: number, y: number): HouseRingResult {
    const dist = Math.hypot(x - HOUSE_X, y - HOUSE_Y);
    if (dist <= BULLSEYE_RADIUS) return "bullseye";
    if (dist <= INNER_RING_RADIUS) return "inner";
    if (dist <= OUTER_RING_RADIUS) return "outer";
    return "miss";
  }

  step(dtSec: number): CurlingStepResult {
    if (this.destroyed || this.phase !== "playing") {
      return {
        scoreDelta: 0,
        ringResult: null,
        stoneCollided: false,
        sweeping: false,
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        ringResult: null,
        stoneCollided: false,
        sweeping: false,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 42 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    let scoreDelta = 0;
    let ringResult: HouseRingResult | null = null;
    let stoneCollided = false;
    let sweeping = false;
    const burstPoints: CurlingBurstPoint[] = [];

    if (this.turnState === "charging") {
      this.chargePower += this.chargeDir * dt * 1.15;
      if (this.chargePower >= 0.98) {
        this.chargePower = 0.98;
        this.chargeDir = -1;
      } else if (this.chargePower <= 0.18) {
        this.chargePower = 0.18;
        this.chargeDir = 1;
      }
    } else if (this.turnState === "sliding" && this.activeStone) {
      const wasSweeping = this.sweepTimer > 0;
      if (wasSweeping) {
        sweeping = true;
        this.sweepTimer = Math.max(0, this.sweepTimer - dt);
        burstPoints.push({
          x: this.activeStone.x,
          y: Math.max(RINK_TOP + 20, this.activeStone.y - STONE_RADIUS - 10),
          color: "#BAE6FD",
          major: false,
        });
      }

      const active = this.activeStone;
      const decel = wasSweeping ? SWEEP_DECEL : BASE_DECEL;
      const allStones: CurlingStone[] = [...this.restingStones, active];

      // Integrate velocities with ice friction & mild curl
      for (const stone of allStones) {
        const speed = Math.hypot(stone.vx, stone.vy);
        if (speed <= 0.01) continue;
        const stoneDecel = stone === active ? decel : BASE_DECEL;
        const nextSpeed = Math.max(0, speed - stoneDecel * dt);
        const scale = nextSpeed / speed;
        stone.vx *= scale;
        stone.vy *= scale;
        if (stone === active && nextSpeed > 40) {
          stone.vx += stone.spin * (wasSweeping ? 5 : 11) * dt;
        }
        stone.x += stone.vx * dt;
        stone.y += stone.vy * dt;
        stone.angle += stone.spin * (nextSpeed / 420) * dt * 2.4;

        // Cushion side rail bounce
        const minX = RINK_LEFT + stone.radius;
        const maxX = RINK_RIGHT - stone.radius;
        if (stone.x < minX) {
          stone.x = minX;
          stone.vx = Math.abs(stone.vx) * 0.65;
        } else if (stone.x > maxX) {
          stone.x = maxX;
          stone.vx = -Math.abs(stone.vx) * 0.65;
        }
      }

      // Elastic stone-to-stone collisions
      for (let i = 0; i < allStones.length; i += 1) {
        for (let j = i + 1; j < allStones.length; j += 1) {
          const a = allStones[i]!;
          const b = allStones[j]!;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.radius + b.radius;
          if (dist > 0.001 && dist < minDist) {
            stoneCollided = true;
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.52;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const relNormal = rvx * nx + rvy * ny;
            if (relNormal < 0) {
              const impulse = -relNormal * 0.92;
              a.vx -= impulse * nx;
              a.vy -= impulse * ny;
              b.vx += impulse * nx;
              b.vy += impulse * ny;
            }
          }
        }
      }

      // Remove resting stones pushed off the backline
      for (let i = this.restingStones.length - 1; i >= 0; i -= 1) {
        const rs = this.restingStones[i]!;
        if (rs.y < RINK_TOP - rs.radius) {
          this.restingStones.splice(i, 1);
        }
      }

      const activeOffBack = active.y < RINK_TOP + 8;
      const allStopped = allStones.every((s) => Math.hypot(s.vx, s.vy) < 10);

      if (activeOffBack || allStopped) {
        for (const s of allStones) {
          s.vx = 0;
          s.vy = 0;
        }
        const evaluated = activeOffBack
          ? "miss"
          : this.evaluateRing(active.x, active.y);
        ringResult = evaluated;
        this.lastRingResult = evaluated;

        if (evaluated === "miss") {
          this.combo = 0;
          this.popups.push({
            x: clamp(active.x, 180, 570),
            y: clamp(active.y, 130, 680),
            text: activeOffBack ? "滑出底线!" : "未进营垒",
            color: "#94A3B8",
            timer: 0.72,
            maxTimer: 0.72,
          });
        } else {
          this.combo += 1;
          const base =
            evaluated === "bullseye" ? 40 : evaluated === "inner" ? 25 : 12;
          const streakBonus = Math.min(20, (this.combo - 1) * 5);
          const gain = this.addScore(base + streakBonus);
          scoreDelta += gain;
          const label =
            evaluated === "bullseye"
              ? `+${gain} 圆心精准!`
              : evaluated === "inner"
                ? `+${gain} 内环!`
                : `+${gain} 外环`;
          const color =
            evaluated === "bullseye"
              ? "#FDE047"
              : evaluated === "inner"
                ? "#38BDF8"
                : "#A7F3D0";
          burstPoints.push({
            x: active.x,
            y: active.y,
            color,
            major: evaluated === "bullseye",
          });
          this.popups.push({
            x: clamp(active.x, 175, 575),
            y: clamp(active.y - 26, 130, 650),
            text: label,
            color,
            timer: 0.85,
            maxTimer: 0.85,
          });
          if (evaluated === "bullseye") {
            this.bannerText =
              this.combo >= 2
                ? `圆心 ${this.combo} 连击! +${gain}`
                : `完美圆心! +${gain}`;
            this.bannerTimer = 0.85;
          }
        }

        if (!activeOffBack) {
          this.restingStones.push(active);
          if (this.restingStones.length > MAX_RESTING_STONES) {
            this.restingStones = [];
            this.round += 1;
            this.bannerText = `第 ${this.round} 局清冰开推!`;
            this.bannerTimer = 0.75;
          }
        }
        this.activeStone = null;
        this.turnState = "scored";
        this.scoredPauseTimer = 0.42;
      }
    } else if (this.turnState === "scored") {
      this.scoredPauseTimer = Math.max(0, this.scoredPauseTimer - dt);
      if (this.scoredPauseTimer === 0) {
        this.prepareNextStone();
      }
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      return {
        scoreDelta,
        ringResult,
        stoneCollided,
        sweeping,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      ringResult,
      stoneCollided,
      sweeping,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.phase = "ended";
    this.activeStone = null;
    this.restingStones = [];
    this.popups = [];
  }
}
