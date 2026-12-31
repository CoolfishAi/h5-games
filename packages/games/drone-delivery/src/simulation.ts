import { clamp } from "@h5-games/canvas-kit";

export type DronePhase = "idle" | "playing" | "paused" | "ended";
export type DeliveryLandingKind = "bullseye" | "pad" | "miss";

export interface DeliveryParcel {
  readonly id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly ribbonColor: string;
}

export interface RooftopBeacon {
  readonly id: number;
  x: number;
  readonly y: number;
  vx: number;
  readonly halfWidth: number;
  readonly bullseyeRadius: number;
  readonly express: boolean;
  flashTimer: number;
}

export interface DeliveryPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface DeliveryBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface DroneStepResult {
  readonly scoreDelta: number;
  readonly deliveries: number;
  readonly missedDeliveries: number;
  readonly ended: boolean;
  readonly burstPoints: readonly DeliveryBurstPoint[];
}

export const DRONE_Y = 204;
export const DRONE_MIN_X = 96;
export const DRONE_MAX_X = 654;
export const LANDING_Y = 776;
export const PARCEL_GRAVITY = 680;
export const PARCEL_INITIAL_VY = 150;
export const DROP_COOLDOWN_SEC = 0.34;
export const MAX_ACTIVE_PARCELS = 6;
export const MAX_SCORE = 2000;

const WIND_CHANGE_INTERVAL_SEC = 4.4;

export class DroneDeliverySimulation {
  phase: DronePhase = "idle";
  score = 0;
  combo = 0;
  elapsedSec = 0;
  durationSec: number;
  droneX = 375;
  droneVx = 0;
  droneTilt = 0;
  targetX: number | null = null;
  dropCooldown = 0;
  windForce = 0;
  targetWindForce = 55;
  parcels: DeliveryParcel[] = [];
  beacons: RooftopBeacon[] = [];
  popups: DeliveryPopup[] = [];
  bannerText = "";
  bannerTimer = 0;

  private nextParcelId = 1;
  private windTimer = 0;
  private steerDir: -1 | 0 | 1 = 0;
  private destroyed = false;
  private readonly rng: () => number;

  constructor(durationSec = 30, rng: () => number = Math.random) {
    this.durationSec = Math.max(5, durationSec);
    this.rng = rng;
    this.resetBeacons();
  }

  private resetBeacons(): void {
    this.beacons = [
      {
        id: 1,
        x: 240,
        y: LANDING_Y,
        vx: 118,
        halfWidth: 74,
        bullseyeRadius: 28,
        express: false,
        flashTimer: 0,
      },
      {
        id: 2,
        x: 540,
        y: LANDING_Y,
        vx: -146,
        halfWidth: 66,
        bullseyeRadius: 26,
        express: true,
        flashTimer: 0,
      },
    ];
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
    this.elapsedSec = 0;
    this.droneX = 375;
    this.droneVx = 0;
    this.droneTilt = 0;
    this.targetX = null;
    this.dropCooldown = 0;
    this.windForce = 0;
    this.targetWindForce = (this.rng() < 0.5 ? -1 : 1) * (45 + this.rng() * 55);
    this.windTimer = WIND_CHANGE_INTERVAL_SEC;
    this.steerDir = 0;
    this.parcels = [];
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.resetBeacons();
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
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
    this.elapsedSec = 0;
    this.droneX = 375;
    this.droneVx = 0;
    this.droneTilt = 0;
    this.targetX = null;
    this.dropCooldown = 0;
    this.windForce = 0;
    this.targetWindForce = 0;
    this.steerDir = 0;
    this.parcels = [];
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.resetBeacons();
  }

  setTargetX(x: number): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.targetX = clamp(x, DRONE_MIN_X, DRONE_MAX_X);
  }

  setSteerDir(dir: -1 | 0 | 1): void {
    this.steerDir = dir;
    if (dir !== 0) {
      this.targetX = null;
    }
  }

  setWindForTest(windForce: number): void {
    this.windForce = clamp(windForce, -160, 160);
    this.targetWindForce = this.windForce;
    this.windTimer = 999;
  }

  dropParcel(): boolean {
    if (this.destroyed || this.phase !== "playing") return false;
    if (this.dropCooldown > 0) return false;
    if (this.parcels.length >= MAX_ACTIVE_PARCELS) return false;

    const palette = ["#F43F5E", "#FACC15", "#38BDF8", "#A855F7"] as const;
    const id = this.nextParcelId++;
    this.parcels.push({
      id,
      x: this.droneX,
      y: DRONE_Y + 26,
      vx: this.droneVx * 0.18,
      vy: PARCEL_INITIAL_VY,
      angle: 0,
      ribbonColor: palette[id % palette.length]!,
    });
    this.dropCooldown = DROP_COOLDOWN_SEC;
    return true;
  }

  step(dtSec: number): DroneStepResult {
    if (this.destroyed || this.phase !== "playing") {
      return {
        scoreDelta: 0,
        deliveries: 0,
        missedDeliveries: 0,
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        deliveries: 0,
        missedDeliveries: 0,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    // Periodic smooth crosswind shifts
    this.windTimer -= dt;
    if (this.windTimer <= 0) {
      this.windTimer = WIND_CHANGE_INTERVAL_SEC;
      const sign = this.targetWindForce >= 0 ? -1 : 1;
      this.targetWindForce = sign * (40 + this.rng() * 105);
    }
    this.windForce += (this.targetWindForce - this.windForce) * Math.min(1, dt * 1.8);

    // Update drone horizontal movement (pointer target, keyboard, and light wind push)
    const prevDroneX = this.droneX;
    if (this.steerDir !== 0) {
      this.droneX += this.steerDir * 480 * dt;
    } else if (this.targetX !== null) {
      const diff = this.targetX - this.droneX;
      const maxStep = 660 * dt;
      this.droneX += clamp(diff, -maxStep, maxStep);
    }
    this.droneX += this.windForce * 0.14 * dt;
    this.droneX = clamp(this.droneX, DRONE_MIN_X, DRONE_MAX_X);
    this.droneVx = (this.droneX - prevDroneX) / dt;
    const desiredTilt = clamp(this.droneVx / 920, -0.32, 0.32);
    this.droneTilt += (desiredTilt - this.droneTilt) * Math.min(1, dt * 12);

    // Update moving rooftop landing beacons
    for (const beacon of this.beacons) {
      beacon.flashTimer = Math.max(0, beacon.flashTimer - dt);
      beacon.x += beacon.vx * dt;
      const minX = 96 + beacon.halfWidth;
      const maxX = 654 - beacon.halfWidth;
      if (beacon.x < minX) {
        beacon.x = minX;
        beacon.vx = Math.abs(beacon.vx);
      } else if (beacon.x > maxX) {
        beacon.x = maxX;
        beacon.vx = -Math.abs(beacon.vx);
      }
    }

    // Prevent the two beacons from overlapping directly on top of each other
    if (this.beacons.length === 2) {
      const a = this.beacons[0]!;
      const b = this.beacons[1]!;
      const minGap = a.halfWidth + b.halfWidth + 24;
      const gap = b.x - a.x;
      if (Math.abs(gap) < minGap) {
        const dir = gap >= 0 ? 1 : -1;
        const push = (minGap - Math.abs(gap)) * 0.5;
        a.x = clamp(a.x - dir * push, 96 + a.halfWidth, 654 - a.halfWidth);
        b.x = clamp(b.x + dir * push, 96 + b.halfWidth, 654 - b.halfWidth);
        if ((a.vx > 0 && b.vx < 0) || (a.vx < 0 && b.vx > 0)) {
          a.vx = -a.vx;
          b.vx = -b.vx;
        }
      }
    }

    let scoreDelta = 0;
    let deliveries = 0;
    let missedDeliveries = 0;
    const burstPoints: DeliveryBurstPoint[] = [];

    for (let i = this.parcels.length - 1; i >= 0; i -= 1) {
      const parcel = this.parcels[i]!;
      parcel.vx += this.windForce * 0.95 * dt;
      parcel.vy += PARCEL_GRAVITY * dt;
      parcel.x += parcel.vx * dt;
      parcel.y += parcel.vy * dt;
      parcel.angle = clamp(parcel.vx / 480, -0.45, 0.45);

      if (parcel.y >= LANDING_Y - 12) {
        // Evaluate best matching beacon landing
        let bestBeacon: RooftopBeacon | null = null;
        let bestAbsDx = Infinity;
        for (const beacon of this.beacons) {
          const absDx = Math.abs(parcel.x - beacon.x);
          if (absDx <= beacon.halfWidth + 14 && absDx < bestAbsDx) {
            bestAbsDx = absDx;
            bestBeacon = beacon;
          }
        }

        if (bestBeacon) {
          deliveries += 1;
          this.combo += 1;
          bestBeacon.flashTimer = 0.36;
          const isBullseye = bestAbsDx <= bestBeacon.bullseyeRadius + 6;
          const base = bestBeacon.express
            ? isBullseye
              ? 40
              : 22
            : isBullseye
              ? 30
              : 15;
          const streakBonus = Math.min(20, (this.combo - 1) * 4);
          const gain = this.addScore(base + streakBonus);
          scoreDelta += gain;

          const color = isBullseye ? "#FDE047" : "#38BDF8";
          burstPoints.push({
            x: clamp(parcel.x, 80, 670),
            y: LANDING_Y - 12,
            color,
            major: isBullseye || bestBeacon.express,
          });
          this.popups.push({
            x: clamp(parcel.x, 150, 600),
            y: LANDING_Y - 40,
            text: isBullseye
              ? `+${gain} 精准靶心!`
              : this.combo >= 2
                ? `+${gain} ${this.combo}连投!`
                : `+${gain} 签收!`,
            color,
            timer: 0.8,
            maxTimer: 0.8,
          });
          if (this.combo === 4 || (this.combo > 4 && this.combo % 4 === 0)) {
            this.bannerText = `极速空投 ${this.combo} 连击!`;
            this.bannerTimer = 0.85;
          }
        } else {
          missedDeliveries += 1;
          this.combo = 0;
          this.popups.push({
            x: clamp(parcel.x, 140, 610),
            y: LANDING_Y - 30,
            text: "投偏了",
            color: "#94A3B8",
            timer: 0.55,
            maxTimer: 0.55,
          });
        }
        this.parcels.splice(i, 1);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 44 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      return {
        scoreDelta,
        deliveries,
        missedDeliveries,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      deliveries,
      missedDeliveries,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.phase = "ended";
    this.parcels = [];
    this.popups = [];
  }
}
