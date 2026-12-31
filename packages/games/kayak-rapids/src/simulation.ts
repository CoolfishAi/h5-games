import { clamp } from "@h5-games/canvas-kit";

export type KayakRapidsPhase = "idle" | "playing" | "paused" | "ended";
export type RiverItemKind = "gate" | "buoy" | "rock" | "whirlpool";

export interface RiverItem {
  readonly id: number;
  readonly lane: 0 | 1 | 2;
  readonly kind: RiverItemKind;
  readonly x: number;
  y: number;
  readonly radius: number;
  resolved: boolean;
  spinPhase: number;
}

export interface RiverPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface RiverBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface KayakRapidsStepResult {
  readonly scoreDelta: number;
  readonly gatesPassed: number;
  readonly buoysCollected: number;
  readonly hazardHit: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly RiverBurstPoint[];
}

export const RIVER_LEFT = 84;
export const RIVER_RIGHT = 666;
export const LANE_XS: readonly [number, number, number] = [188, 375, 562];
export const KAYAK_Y = 716;
export const KAYAK_RADIUS = 30;
export const MAX_SCORE = 2000;

const BASE_SCROLL_SPEED = 365;
const MAX_SCROLL_SPEED = 515;
const ROW_SPAWN_INTERVAL_PX = 250;

export class KayakRapidsSimulation {
  phase: KayakRapidsPhase = "idle";
  score = 0;
  combo = 0;
  gatesCleared = 0;
  elapsedSec = 0;
  durationSec: number;

  targetLane: 0 | 1 | 2 = 1;
  kayakX: number = LANE_XS[1];
  kayakTilt = 0;
  paddlePhase = 0;
  waterScrollY = 0;
  invulnTimer = 0;
  shakeTimer = 0;
  bannerText = "";
  bannerTimer = 0;

  items: RiverItem[] = [];
  popups: RiverPopup[] = [];

  private nextItemId = 1;
  private spawnAccumPx = 0;
  private lastRewardLane: 0 | 1 | 2 = 1;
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

  private spawnRow(y: number): void {
    // Pick a rewarding lane smoothly reachable from the previous reward lane
    const candidateLanes: (0 | 1 | 2)[] = [0, 1, 2];
    const roll = this.rng();
    let rewardLane: 0 | 1 | 2;
    if (roll < 0.34) rewardLane = 0;
    else if (roll < 0.68) rewardLane = 1;
    else rewardLane = 2;

    // Avoid jumping straight from 0 to 2 too abruptly twice in a row
    if (Math.abs(rewardLane - this.lastRewardLane) === 2 && this.rng() < 0.5) {
      rewardLane = 1;
    }
    this.lastRewardLane = rewardLane;

    const rewardKind: RiverItemKind = this.rng() < 0.62 ? "gate" : "buoy";
    this.items.push({
      id: this.nextItemId++,
      lane: rewardLane,
      kind: rewardKind,
      x: LANE_XS[rewardLane],
      y,
      radius: rewardKind === "gate" ? 42 : 28,
      resolved: false,
      spinPhase: this.rng() * Math.PI * 2,
    });

    // Spawn 1 (or occasionally 2) hazards in the remaining lanes, never blocking rewardLane
    const otherLanes = candidateLanes.filter((l) => l !== rewardLane);
    const hazardCount = this.rng() < 0.58 ? 1 : 2;
    for (let i = 0; i < hazardCount; i += 1) {
      const lane = otherLanes[i];
      if (lane === undefined) continue;
      const hazardKind: RiverItemKind = this.rng() < 0.62 ? "rock" : "whirlpool";
      this.items.push({
        id: this.nextItemId++,
        lane,
        kind: hazardKind,
        x: LANE_XS[lane],
        y: y + (i === 1 ? -18 : 12),
        radius: hazardKind === "rock" ? 34 : 36,
        resolved: false,
        spinPhase: this.rng() * Math.PI * 2,
      });
    }
  }

  start(): void {
    if (this.destroyed) return;
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.gatesCleared = 0;
    this.elapsedSec = 0;
    this.targetLane = 1;
    this.kayakX = LANE_XS[1];
    this.kayakTilt = 0;
    this.paddlePhase = 0;
    this.waterScrollY = 0;
    this.invulnTimer = 0;
    this.shakeTimer = 0;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.items = [];
    this.popups = [];
    this.spawnAccumPx = 0;
    this.lastRewardLane = 1;

    // Seed initial visible rows so action starts immediately
    this.spawnRow(300);
    this.spawnRow(50);
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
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
    this.gatesCleared = 0;
    this.elapsedSec = 0;
    this.targetLane = 1;
    this.kayakX = LANE_XS[1];
    this.kayakTilt = 0;
    this.invulnTimer = 0;
    this.shakeTimer = 0;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.items = [];
    this.popups = [];
    this.spawnAccumPx = 0;
  }

  setLane(lane: number): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.targetLane = clamp(Math.round(lane), 0, 2) as 0 | 1 | 2;
  }

  shiftLane(delta: -1 | 1): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.targetLane = clamp(this.targetLane + delta, 0, 2) as 0 | 1 | 2;
  }

  steerByLogicalX(x: number): void {
    if (this.destroyed || this.phase !== "playing" || !Number.isFinite(x)) return;
    if (x < 282) this.targetLane = 0;
    else if (x > 468) this.targetLane = 2;
    else this.targetLane = 1;
  }

  step(dtSec: number): KayakRapidsStepResult {
    if (this.destroyed || this.phase !== "playing") {
      return {
        scoreDelta: 0,
        gatesPassed: 0,
        buoysCollected: 0,
        hazardHit: false,
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        gatesPassed: 0,
        buoysCollected: 0,
        hazardHit: false,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.paddlePhase += dt * 9.5;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    const scrollSpeed = clamp(
      BASE_SCROLL_SPEED + this.combo * 14 + this.elapsedSec * 2.5,
      BASE_SCROLL_SPEED,
      MAX_SCROLL_SPEED,
    );
    const dy = scrollSpeed * dt;
    this.waterScrollY = (this.waterScrollY + dy) % 900;

    // Smooth horizontal kayak glide & yaw tilt
    const desiredX = LANE_XS[this.targetLane];
    const diffX = desiredX - this.kayakX;
    const stepX = diffX * Math.min(1, dt * 15);
    this.kayakX += stepX;
    this.kayakTilt = clamp(diffX / 260, -0.34, 0.34);

    // Spawn new river rows
    this.spawnAccumPx += dy;
    if (this.spawnAccumPx >= ROW_SPAWN_INTERVAL_PX) {
      this.spawnAccumPx -= ROW_SPAWN_INTERVAL_PX;
      this.spawnRow(-60);
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 48 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    let scoreDelta = 0;
    let gatesPassed = 0;
    let buoysCollected = 0;
    let hazardHit = false;
    const burstPoints: RiverBurstPoint[] = [];

    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i]!;
      item.y += dy;
      item.spinPhase += dt * 4.5;

      if (!item.resolved) {
        const dist = Math.hypot(item.x - this.kayakX, item.y - KAYAK_Y);
        const hitRange =
          item.kind === "gate"
            ? KAYAK_RADIUS + item.radius
            : KAYAK_RADIUS + item.radius - 6;

        if (dist <= hitRange) {
          item.resolved = true;
          if (item.kind === "gate") {
            gatesPassed += 1;
            this.gatesCleared += 1;
            this.combo += 1;
            const gain = this.addScore(18 + Math.min(18, (this.combo - 1) * 3));
            scoreDelta += gain;
            burstPoints.push({
              x: item.x,
              y: item.y,
              color: "#34D399",
              major: this.combo >= 4,
            });
            this.popups.push({
              x: clamp(item.x, 120, 630),
              y: KAYAK_Y - 46,
              text: this.combo >= 3 ? `旗门 +${gain} ×${this.combo}` : `旗门 +${gain}`,
              color: "#6EE7B7",
              timer: 0.72,
              maxTimer: 0.72,
            });
            if (this.combo === 5 || (this.combo > 5 && this.combo % 5 === 0)) {
              this.bannerText = `激流破浪 ${this.combo}连穿!`;
              this.bannerTimer = 0.85;
            }
          } else if (item.kind === "buoy") {
            buoysCollected += 1;
            this.combo += 1;
            const gain = this.addScore(25 + Math.min(15, (this.combo - 1) * 3));
            scoreDelta += gain;
            burstPoints.push({
              x: item.x,
              y: item.y,
              color: "#FBBF24",
              major: true,
            });
            this.popups.push({
              x: clamp(item.x, 120, 630),
              y: KAYAK_Y - 46,
              text: `金浮标 +${gain}!`,
              color: "#FDE047",
              timer: 0.78,
              maxTimer: 0.78,
            });
          } else if (this.invulnTimer <= 0) {
            hazardHit = true;
            this.combo = 0;
            this.invulnTimer = 0.75;
            this.shakeTimer = 0.2;
            burstPoints.push({
              x: this.kayakX,
              y: KAYAK_Y - 12,
              color: "#F43F5E",
              major: false,
            });
            this.popups.push({
              x: clamp(this.kayakX, 140, 610),
              y: KAYAK_Y - 50,
              text: item.kind === "rock" ? "撞礁 · 连击重置" : "漩涡 · 连击重置",
              color: "#FDA4AF",
              timer: 0.72,
              maxTimer: 0.72,
            });
          }
        }
      }

      if (item.y > 960) {
        this.items.splice(i, 1);
      }
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      return {
        scoreDelta,
        gatesPassed,
        buoysCollected,
        hazardHit,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      gatesPassed,
      buoysCollected,
      hazardHit,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    this.destroyed = true;
    this.phase = "ended";
    this.items = [];
    this.popups = [];
  }
}
