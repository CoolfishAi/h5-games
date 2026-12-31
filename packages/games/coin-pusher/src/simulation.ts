import { clamp } from "@h5-games/canvas-kit";
import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export type CoinTokenKind = "gold" | "star" | "gift";

export interface PusherCoin {
  readonly id: number;
  readonly bodyId: number;
  readonly kind: CoinTokenKind;
  readonly radius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

export interface PusherPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface PusherBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface CoinPusherStepResult {
  readonly scoreDelta: number;
  readonly scoredCoins: number;
  readonly gutteredCoins: number;
  readonly collided: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly PusherBurstPoint[];
}

export type CoinPusherPhase = "idle" | "playing" | "paused" | "ended";

export const TRAY_LEFT = 104;
export const TRAY_RIGHT = 646;
export const TRAY_TOP = 148;
export const TRAY_WIN_Y = 738;
export const GUTTER_START_Y = 646;
export const DROP_MIN_X = 160;
export const DROP_MAX_X = 590;
export const PUSHER_MIN_FRONT_Y = 250;
export const PUSHER_MAX_FRONT_Y = 408;
export const PUSHER_HEIGHT = 136;
export const DROP_COOLDOWN_SEC = 0.24;
export const MAX_ACTIVE_COINS = 36;
export const MAX_TOTAL_BODIES = 42;
export const MAX_SCORE = 2000;

const VELOCITY_SCALE = 1 / 60;
const COMBO_WINDOW_SEC = 2.5;

const SEED_TRAY_LAYOUT: readonly {
  readonly x: number;
  readonly y: number;
  readonly kind: CoinTokenKind;
}[] = [
  // Front-edge tempting cluster (immediate cascade reward!)
  { x: 205, y: 702, kind: "gold" },
  { x: 262, y: 712, kind: "star" },
  { x: 322, y: 706, kind: "gold" },
  { x: 376, y: 714, kind: "gift" },
  { x: 432, y: 706, kind: "gold" },
  { x: 492, y: 710, kind: "star" },
  { x: 546, y: 700, kind: "gold" },
  // Mid-tray dense deck
  { x: 185, y: 638, kind: "gold" },
  { x: 242, y: 644, kind: "gold" },
  { x: 302, y: 640, kind: "gold" },
  { x: 362, y: 646, kind: "gold" },
  { x: 422, y: 642, kind: "gold" },
  { x: 482, y: 646, kind: "gold" },
  { x: 542, y: 638, kind: "gold" },
  // Upper-mid deck ready to push forward
  { x: 218, y: 568, kind: "gold" },
  { x: 282, y: 572, kind: "star" },
  { x: 348, y: 566, kind: "gold" },
  { x: 412, y: 574, kind: "gift" },
  { x: 476, y: 568, kind: "gold" },
  { x: 534, y: 564, kind: "gold" },
  // Near pusher front line
  { x: 270, y: 494, kind: "gold" },
  { x: 375, y: 488, kind: "gold" },
  { x: 480, y: 494, kind: "gold" },
];

export class CoinPusherSimulation {
  phase: CoinPusherPhase = "idle";
  score = 0;
  combo = 0;
  elapsedSec = 0;
  durationSec: number;
  aimX = 375;
  dropCooldown = 0;
  pusherPhase = 0;
  pusherFrontY = PUSHER_MIN_FRONT_Y;
  pusherVelocityY = 0;
  comboTimer = 0;
  coinsDropped = 0;
  coinsScored = 0;
  chuteFlashTimer = 0;
  bannerText = "";
  bannerTimer = 0;
  coins: PusherCoin[] = [];
  popups: PusherPopup[] = [];

  private world: PhysicsWorld2D | null = null;
  private pusherBodyId = -1;
  private nextCoinId = 1;
  private collidedThisStep = false;
  private destroyed = false;
  private steerDir: -1 | 0 | 1 = 0;
  private topUpTimer = 0;
  private readonly rng: () => number;

  constructor(durationSec = 35, rng: () => number = Math.random) {
    this.durationSec = Math.max(5, durationSec);
    this.rng = rng;
    this.rebuildWorld();
  }

  getTotalBodyCount(): number {
    return this.world ? this.world.listBodies().length : 0;
  }

  private rebuildWorld(): void {
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
    this.coins = [];
    this.popups = [];
    this.nextCoinId = 1;
    this.pusherPhase = 0;
    this.pusherFrontY = PUSHER_MIN_FRONT_Y;
    this.pusherVelocityY = 0;

    if (this.destroyed) {
      return;
    }

    const world = createPhysicsWorld2D({
      gravityX: 0,
      gravityY: 0.18,
    });
    this.world = world;

    const wallThick = 34;
    const upperWallHeight = GUTTER_START_Y - TRAY_TOP;
    const upperWallCenterY = TRAY_TOP + upperWallHeight / 2;

    // 1. Left & right upper walls (leaving open side gutters below GUTTER_START_Y)
    world.addRect({
      x: TRAY_LEFT - wallThick / 2,
      y: upperWallCenterY,
      width: wallThick,
      height: upperWallHeight,
      label: "tray-wall-left",
      isStatic: true,
      restitution: 0.35,
      friction: 0.05,
    });
    world.addRect({
      x: TRAY_RIGHT + wallThick / 2,
      y: upperWallCenterY,
      width: wallThick,
      height: upperWallHeight,
      label: "tray-wall-right",
      isStatic: true,
      restitution: 0.35,
      friction: 0.05,
    });

    // 2. Top backstop wall
    world.addRect({
      x: 375,
      y: TRAY_TOP - wallThick / 2,
      width: TRAY_RIGHT - TRAY_LEFT + wallThick * 2,
      height: wallThick,
      label: "tray-wall-top",
      isStatic: true,
      restitution: 0.2,
      friction: 0.08,
    });

    // 3. Oscillating kinematic pusher bar (thick slab so coins cannot tunnel behind)
    this.pusherBodyId = world.addRect({
      x: 375,
      y: this.pusherFrontY - PUSHER_HEIGHT / 2,
      width: TRAY_RIGHT - TRAY_LEFT - 8,
      height: PUSHER_HEIGHT,
      label: "pusher-bar",
      isStatic: true,
      restitution: 0.15,
      friction: 0.04,
    });

    world.onCollisionStart((pairs) => {
      for (const pair of pairs) {
        if (
          pair.labelA.startsWith("coin-") ||
          pair.labelB.startsWith("coin-")
        ) {
          this.collidedThisStep = true;
          break;
        }
      }
    });

    for (const slot of SEED_TRAY_LAYOUT) {
      this.spawnCoin(slot.x, slot.y, slot.kind, 0, 0);
    }
  }

  private spawnCoin(
    x: number,
    y: number,
    kind: CoinTokenKind,
    vx: number,
    vy: number,
  ): PusherCoin | null {
    if (!this.world || this.destroyed) return null;
    if (this.coins.length >= MAX_ACTIVE_COINS) return null;
    if (this.world.listBodies().length >= MAX_TOTAL_BODIES) return null;

    const radius = kind === "gold" ? 22 : kind === "star" ? 25 : 26;
    const clampedX = clamp(x, TRAY_LEFT + radius + 4, TRAY_RIGHT - radius - 4);
    const id = this.nextCoinId++;
    const bodyId = this.world.addCircle({
      x: clampedX,
      y,
      radius,
      label: `coin-${kind}-${id}`,
      restitution: 0.28,
      friction: 0.04,
      frictionAir: 0.13,
      density: kind === "gold" ? 0.0022 : 0.0025,
    });
    this.world.setVelocity(bodyId, vx * VELOCITY_SCALE, vy * VELOCITY_SCALE);

    const coin: PusherCoin = {
      id,
      bodyId,
      kind,
      radius,
      x: clampedX,
      y,
      vx,
      vy,
      angle: 0,
    };
    this.coins.push(coin);
    return coin;
  }

  private removeCoinAt(index: number): void {
    const coin = this.coins[index];
    if (!coin) return;
    if (this.world) {
      this.world.removeBody(coin.bodyId);
    }
    this.coins.splice(index, 1);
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
    this.aimX = 375;
    this.dropCooldown = 0;
    this.comboTimer = 0;
    this.coinsDropped = 0;
    this.coinsScored = 0;
    this.chuteFlashTimer = 0;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.steerDir = 0;
    this.topUpTimer = 0;
    this.rebuildWorld();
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
    this.elapsedSec = 0;
    this.aimX = 375;
    this.dropCooldown = 0;
    this.comboTimer = 0;
    this.coinsDropped = 0;
    this.coinsScored = 0;
    this.chuteFlashTimer = 0;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.steerDir = 0;
    this.topUpTimer = 0;
    this.rebuildWorld();
  }

  setAimX(x: number): void {
    if (this.destroyed) return;
    this.aimX = clamp(x, DROP_MIN_X, DROP_MAX_X);
  }

  setSteerDir(dir: -1 | 0 | 1): void {
    this.steerDir = dir;
  }

  dropCoin(xOverride?: number, kindOverride?: CoinTokenKind): boolean {
    if (this.destroyed || this.phase !== "playing") return false;
    if (this.dropCooldown > 0) return false;
    if (this.coins.length >= MAX_ACTIVE_COINS) return false;

    if (xOverride !== undefined) {
      this.setAimX(xOverride);
    }

    const roll = this.rng();
    const kind: CoinTokenKind =
      kindOverride ?? (roll < 0.14 ? "star" : roll < 0.22 ? "gift" : "gold");
    const radius = kind === "gold" ? 22 : kind === "star" ? 25 : 26;
    const spawnY = Math.max(TRAY_TOP + radius + 8, this.pusherFrontY + radius + 6);
    const jitterVx = (this.rng() - 0.5) * 44;

    const spawned = this.spawnCoin(this.aimX, spawnY, kind, jitterVx, 290);
    if (!spawned) return false;

    this.dropCooldown = DROP_COOLDOWN_SEC;
    this.coinsDropped += 1;
    this.chuteFlashTimer = 0.22;
    return true;
  }

  step(dtSec: number): CoinPusherStepResult {
    if (this.destroyed || this.phase !== "playing" || !this.world) {
      return {
        scoreDelta: 0,
        scoredCoins: 0,
        gutteredCoins: 0,
        collided: false,
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        scoredCoins: 0,
        gutteredCoins: 0,
        collided: false,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    this.chuteFlashTimer = Math.max(0, this.chuteFlashTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.combo = 0;
      }
    }

    if (this.steerDir !== 0) {
      this.setAimX(this.aimX + this.steerDir * 440 * dt);
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 48 * dt;
      if (p.timer <= 0) {
        this.popups.splice(i, 1);
      }
    }

    // Periodic bonus token refill if tray becomes sparse
    this.topUpTimer += dt;
    if (this.topUpTimer >= 3.2 && this.coins.length < 18) {
      this.topUpTimer = 0;
      const bonusX = DROP_MIN_X + this.rng() * (DROP_MAX_X - DROP_MIN_X);
      const bonusKind: CoinTokenKind = this.rng() < 0.55 ? "star" : "gift";
      this.spawnCoin(
        bonusX,
        this.pusherFrontY + 34,
        bonusKind,
        (this.rng() - 0.5) * 30,
        140,
      );
    }

    // Oscillate pusher bar smoothly and drive physics in 2 substeps
    let scoreDelta = 0;
    let scoredCoins = 0;
    let gutteredCoins = 0;
    let collided = false;
    const burstPoints: PusherBurstPoint[] = [];

    const substeps = 2;
    const subDt = dt / substeps;
    const midY = (PUSHER_MIN_FRONT_Y + PUSHER_MAX_FRONT_Y) / 2;
    const ampY = (PUSHER_MAX_FRONT_Y - PUSHER_MIN_FRONT_Y) / 2;

    for (let s = 0; s < substeps; s += 1) {
      const prevFrontY = this.pusherFrontY;
      this.pusherPhase += subDt * 2.85;
      this.pusherFrontY = midY - Math.cos(this.pusherPhase) * ampY;
      this.pusherVelocityY = (this.pusherFrontY - prevFrontY) / Math.max(1e-4, subDt);

      this.world.setPosition(
        this.pusherBodyId,
        375,
        this.pusherFrontY - PUSHER_HEIGHT / 2,
      );
      this.world.setVelocity(
        this.pusherBodyId,
        0,
        this.pusherVelocityY * VELOCITY_SCALE,
      );

      // Push any coin directly touching the advancing front face so zero tunneling occurs
      if (this.pusherVelocityY > 0) {
        const pushSpeed = Math.max(130, this.pusherVelocityY * 1.15);
        for (const coin of this.coins) {
          const minCoinY = this.pusherFrontY + coin.radius + 1;
          if (coin.y < minCoinY) {
            this.world.setPosition(coin.bodyId, coin.x, minCoinY);
            this.world.setVelocity(
              coin.bodyId,
              coin.vx * VELOCITY_SCALE,
              Math.max(coin.vy, pushSpeed) * VELOCITY_SCALE,
            );
          }
        }
      }

      this.collidedThisStep = false;
      this.world.step(subDt);
      if (this.collidedThisStep) {
        collided = true;
      }

      for (let i = this.coins.length - 1; i >= 0; i -= 1) {
        const coin = this.coins[i]!;
        const snap = this.world.getBody(coin.bodyId);
        if (!snap) {
          this.coins.splice(i, 1);
          continue;
        }
        coin.x = snap.x;
        coin.y = snap.y;
        coin.vx = snap.vx / VELOCITY_SCALE;
        coin.vy = snap.vy / VELOCITY_SCALE;
        coin.angle = snap.angle;

        // Check side gutters first (discard safely)
        if (
          coin.y >= GUTTER_START_Y &&
          (coin.x < TRAY_LEFT - 4 || coin.x > TRAY_RIGHT + 4)
        ) {
          gutteredCoins += 1;
          this.removeCoinAt(i);
          continue;
        }

        // Check front winning edge drop-off
        if (coin.y >= TRAY_WIN_Y) {
          scoredCoins += 1;
          this.coinsScored += 1;
          this.combo += 1;
          this.comboTimer = COMBO_WINDOW_SEC;
          const base =
            coin.kind === "gift" ? 30 : coin.kind === "star" ? 25 : 10;
          const streakBonus = Math.min(20, (this.combo - 1) * 3);
          const gain = this.addScore(base + streakBonus);
          scoreDelta += gain;

          const major = coin.kind !== "gold" || this.combo >= 4;
          const color =
            coin.kind === "gift"
              ? "#F472B6"
              : coin.kind === "star"
                ? "#FDE047"
                : "#FBBF24";
          burstPoints.push({
            x: clamp(coin.x, 130, 620),
            y: TRAY_WIN_Y - 6,
            color,
            major,
          });
          this.popups.push({
            x: clamp(coin.x, 155, 595),
            y: TRAY_WIN_Y - 26,
            text:
              coin.kind === "gift"
                ? `+${gain} 礼盒!`
                : coin.kind === "star"
                  ? `+${gain} 星币!`
                  : this.combo >= 3
                    ? `+${gain} ×${this.combo}`
                    : `+${gain}`,
            color,
            timer: 0.78,
            maxTimer: 0.78,
          });
          if (this.combo === 5 || (this.combo > 5 && this.combo % 5 === 0)) {
            this.bannerText = `金币狂潮 ${this.combo}连落!`;
            this.bannerTimer = 0.85;
          }
          this.removeCoinAt(i);
        }
      }
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      return {
        scoreDelta,
        scoredCoins,
        gutteredCoins,
        collided,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      scoredCoins,
      gutteredCoins,
      collided,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.phase = "ended";
    this.coins = [];
    this.popups = [];
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
  }
}
