import { clamp } from "@h5-games/canvas-kit";
import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export interface PlasmaOrb {
  readonly id: number;
  readonly bodyId: number;
  readonly radius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  age: number;
}

export interface CrystalBlock {
  readonly id: number;
  readonly bodyId: number;
  readonly width: number;
  readonly height: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly color: string;
  x: number;
  y: number;
  angle: number;
  broken: boolean;
}

export interface StarCore {
  readonly id: number;
  readonly bodyId: number;
  readonly radius: number;
  readonly spawnX: number;
  readonly spawnY: number;
  x: number;
  y: number;
  angle: number;
  collected: boolean;
}

export interface SlingshotPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface SlingshotBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface SlingshotStepResult {
  readonly scoreDelta: number;
  readonly blocksBroken: number;
  readonly coresCollected: number;
  readonly waveCleared: boolean;
  readonly collided: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly SlingshotBurstPoint[];
}

export type SlingshotPhase = "idle" | "playing" | "paused" | "ended";

export const SLING_ANCHOR_X = 158;
export const SLING_ANCHOR_Y = 626;
export const GROUND_Y = 772;
export const TOWER_PLATFORM_LEFT = 370;
export const TOWER_PLATFORM_RIGHT = 700;
export const MAX_PULL_RADIUS = 132;
export const LAUNCH_SPEED_SCALE = 8.4;
export const GRAVITY_PX_S2 = 1000;
export const RELOAD_COOLDOWN_SEC = 0.58;
export const MAX_ACTIVE_ORBS = 4;
export const MAX_SCORE = 2000;

const VELOCITY_SCALE = 1 / 60;

interface BlockSpec {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly color: string;
}

interface CoreSpec {
  readonly x: number;
  readonly y: number;
}

interface WaveTemplate {
  readonly blocks: readonly BlockSpec[];
  readonly cores: readonly CoreSpec[];
}

const WAVE_TEMPLATES: readonly WaveTemplate[] = [
  // Wave 1: Twin Neon Gate
  {
    blocks: [
      { x: 455, y: 710, w: 28, h: 112, color: "#6366F1" },
      { x: 585, y: 710, w: 28, h: 112, color: "#6366F1" },
      { x: 520, y: 642, w: 174, h: 24, color: "#22D3EE" },
      { x: 472, y: 582, w: 26, h: 94, color: "#818CF8" },
      { x: 568, y: 582, w: 26, h: 94, color: "#818CF8" },
      { x: 520, y: 524, w: 140, h: 22, color: "#38BDF8" },
    ],
    cores: [
      { x: 520, y: 742 },
      { x: 520, y: 604 },
      { x: 520, y: 490 },
    ],
  },
  // Wave 2: Stepped Crystal Citadel
  {
    blocks: [
      { x: 430, y: 714, w: 28, h: 106, color: "#6366F1" },
      { x: 520, y: 714, w: 28, h: 106, color: "#6366F1" },
      { x: 616, y: 714, w: 28, h: 106, color: "#6366F1" },
      { x: 475, y: 648, w: 132, h: 22, color: "#22D3EE" },
      { x: 568, y: 648, w: 132, h: 22, color: "#22D3EE" },
      { x: 494, y: 590, w: 26, h: 92, color: "#A855F7" },
      { x: 556, y: 590, w: 26, h: 92, color: "#A855F7" },
      { x: 525, y: 532, w: 108, h: 22, color: "#38BDF8" },
    ],
    cores: [
      { x: 475, y: 742 },
      { x: 568, y: 742 },
      { x: 525, y: 498 },
    ],
  },
  // Wave 3: Prism Bridge Outpost
  {
    blocks: [
      { x: 446, y: 712, w: 30, h: 110, color: "#0EA5E9" },
      { x: 618, y: 712, w: 30, h: 110, color: "#0EA5E9" },
      { x: 532, y: 645, w: 214, h: 24, color: "#22D3EE" },
      { x: 486, y: 584, w: 26, h: 96, color: "#6366F1" },
      { x: 578, y: 584, w: 26, h: 96, color: "#6366F1" },
      { x: 532, y: 524, w: 136, h: 22, color: "#F472B6" },
      { x: 532, y: 470, w: 26, h: 80, color: "#818CF8" },
    ],
    cores: [
      { x: 498, y: 742 },
      { x: 566, y: 742 },
      { x: 532, y: 608 },
      { x: 532, y: 407 },
    ],
  },
];

export class SlingshotStarSimulation {
  phase: SlingshotPhase = "idle";
  score = 0;
  combo = 0;
  wave = 1;
  elapsedSec = 0;
  durationSec: number;
  reloadCooldown = 0;
  aiming = false;
  pullX = SLING_ANCHOR_X;
  pullY = SLING_ANCHOR_Y;
  launchVx = 650;
  launchVy = -380;
  orbs: PlasmaOrb[] = [];
  blocks: CrystalBlock[] = [];
  cores: StarCore[] = [];
  popups: SlingshotPopup[] = [];
  bannerText = "";
  bannerTimer = 0;

  private world: PhysicsWorld2D | null = null;
  private nextEntityId = 1;
  private waveRespawnTimer = 0;
  private collidedThisStep = false;
  private orbHitBodyIds = new Set<number>();
  private destroyed = false;

  constructor(durationSec = 35) {
    this.durationSec = Math.max(5, durationSec);
    this.rebuildWorld(1);
  }

  getTotalBodyCount(): number {
    return this.world ? this.world.listBodies().length : 0;
  }

  private rebuildWorld(waveNum: number): void {
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
    this.orbs = [];
    this.blocks = [];
    this.cores = [];
    this.orbHitBodyIds.clear();
    this.wave = waveNum;

    if (this.destroyed) return;

    const world = createPhysicsWorld2D({
      gravityX: 0,
      gravityY: 1,
      gravityScale: 0.001,
    });
    this.world = world;

    // Ground platform supporting tower formation
    const floorThick = 46;
    world.addRect({
      x: 375,
      y: GROUND_Y + floorThick / 2,
      width: 820,
      height: floorThick,
      label: "ground",
      isStatic: true,
      restitution: 0.25,
      friction: 0.72,
    });

    // Subtle right boundary bumper far off-stage so stray blocks settle cleanly
    world.addRect({
      x: 780,
      y: 450,
      width: 40,
      height: 920,
      label: "wall-far-right",
      isStatic: true,
      restitution: 0.2,
      friction: 0.3,
    });

    world.onCollisionStart((pairs) => {
      for (const pair of pairs) {
        const aOrb = pair.labelA.startsWith("orb-");
        const bOrb = pair.labelB.startsWith("orb-");
        if (aOrb || bOrb) {
          this.collidedThisStep = true;
          if (aOrb) this.orbHitBodyIds.add(pair.bodyBId);
          if (bOrb) this.orbHitBodyIds.add(pair.bodyAId);
        } else if (
          (pair.labelA.startsWith("block-") || pair.labelA.startsWith("core-")) &&
          (pair.labelB.startsWith("block-") || pair.labelB.startsWith("core-"))
        ) {
          this.collidedThisStep = true;
        }
      }
    });

    this.spawnWaveFormation(waveNum);
  }

  private spawnWaveFormation(waveNum: number): void {
    if (!this.world || this.destroyed) return;
    // Clean any leftover blocks/cores from previous wave
    for (const block of this.blocks) {
      if (!block.broken) this.world.removeBody(block.bodyId);
    }
    for (const core of this.cores) {
      if (!core.collected) this.world.removeBody(core.bodyId);
    }
    this.blocks = [];
    this.cores = [];

    const template = WAVE_TEMPLATES[(waveNum - 1) % WAVE_TEMPLATES.length]!;
    for (const spec of template.blocks) {
      const id = this.nextEntityId++;
      const bodyId = this.world.addRect({
        x: spec.x,
        y: spec.y,
        width: spec.w,
        height: spec.h,
        label: `block-${id}`,
        restitution: 0.2,
        friction: 0.62,
        frictionAir: 0.012,
        density: 0.0016,
      });
      this.blocks.push({
        id,
        bodyId,
        width: spec.w,
        height: spec.h,
        spawnX: spec.x,
        spawnY: spec.y,
        color: spec.color,
        x: spec.x,
        y: spec.y,
        angle: 0,
        broken: false,
      });
    }

    for (const spec of template.cores) {
      const id = this.nextEntityId++;
      const radius = 21;
      const bodyId = this.world.addCircle({
        x: spec.x,
        y: spec.y,
        radius,
        label: `core-${id}`,
        restitution: 0.35,
        friction: 0.5,
        frictionAir: 0.01,
        density: 0.0012,
      });
      this.cores.push({
        id,
        bodyId,
        radius,
        spawnX: spec.x,
        spawnY: spec.y,
        x: spec.x,
        y: spec.y,
        angle: 0,
        collected: false,
      });
    }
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
    this.reloadCooldown = 0;
    this.aiming = false;
    this.pullX = SLING_ANCHOR_X;
    this.pullY = SLING_ANCHOR_Y;
    this.launchVx = 650;
    this.launchVy = -380;
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.waveRespawnTimer = 0;
    this.rebuildWorld(1);
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.aiming = false;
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
    this.reloadCooldown = 0;
    this.aiming = false;
    this.pullX = SLING_ANCHOR_X;
    this.pullY = SLING_ANCHOR_Y;
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.waveRespawnTimer = 0;
    this.rebuildWorld(1);
  }

  beginAim(pointerX: number, pointerY: number): void {
    if (this.destroyed || this.phase !== "playing" || this.reloadCooldown > 0) return;
    this.aiming = true;
    this.updateAim(pointerX, pointerY);
  }

  updateAim(pointerX: number, pointerY: number): void {
    if (!this.aiming || this.destroyed || this.phase !== "playing") return;
    let dx = pointerX - SLING_ANCHOR_X;
    let dy = pointerY - SLING_ANCHOR_Y;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_PULL_RADIUS) {
      dx = (dx / dist) * MAX_PULL_RADIUS;
      dy = (dy / dist) * MAX_PULL_RADIUS;
    }
    // Keep pullback to the left/bottom hemisphere so launches always go right/up toward tower
    dx = Math.min(-18, dx);
    dy = clamp(dy, -40, MAX_PULL_RADIUS);
    this.pullX = SLING_ANCHOR_X + dx;
    this.pullY = SLING_ANCHOR_Y + dy;
    this.launchVx = (SLING_ANCHOR_X - this.pullX) * LAUNCH_SPEED_SCALE;
    this.launchVy = (SLING_ANCHOR_Y - this.pullY) * LAUNCH_SPEED_SCALE;
  }

  releaseLaunch(): boolean {
    if (!this.aiming) return false;
    this.aiming = false;
    const pullDist = Math.hypot(
      SLING_ANCHOR_X - this.pullX,
      SLING_ANCHOR_Y - this.pullY,
    );
    if (pullDist < 22) {
      return this.autoAimFire();
    }
    return this.launchOrb(this.launchVx, this.launchVy);
  }

  launchOrb(vx: number, vy: number): boolean {
    if (this.destroyed || this.phase !== "playing" || !this.world) return false;
    if (this.reloadCooldown > 0) return false;

    while (this.orbs.length >= MAX_ACTIVE_ORBS) {
      const oldest = this.orbs.shift();
      if (oldest) this.world.removeBody(oldest.bodyId);
    }

    const clampedVx = clamp(vx, 280, 1180);
    const clampedVy = clamp(vy, -960, 180);
    const radius = 19;
    const id = this.nextEntityId++;
    const bodyId = this.world.addCircle({
      x: SLING_ANCHOR_X,
      y: SLING_ANCHOR_Y,
      radius,
      label: `orb-${id}`,
      restitution: 0.48,
      friction: 0.14,
      frictionAir: 0.002,
      density: 0.0046,
    });
    this.world.setVelocity(
      bodyId,
      clampedVx * VELOCITY_SCALE,
      clampedVy * VELOCITY_SCALE,
    );
    this.orbs.push({
      id,
      bodyId,
      radius,
      x: SLING_ANCHOR_X,
      y: SLING_ANCHOR_Y,
      vx: clampedVx,
      vy: clampedVy,
      angle: 0,
      age: 0,
    });
    this.reloadCooldown = RELOAD_COOLDOWN_SEC;
    this.pullX = SLING_ANCHOR_X;
    this.pullY = SLING_ANCHOR_Y;
    this.launchVx = clampedVx;
    this.launchVy = clampedVy;
    return true;
  }

  autoAimFire(): boolean {
    if (this.destroyed || this.phase !== "playing") return false;
    if (this.reloadCooldown > 0) return false;
    const targetCore =
      this.cores.find((c) => !c.collected) ??
      this.blocks.find((b) => !b.broken);
    const tx = targetCore ? targetCore.x : 520;
    const ty = targetCore ? targetCore.y : 600;
    const flightSec = 0.56;
    const vx = (tx - SLING_ANCHOR_X) / flightSec;
    const vy = (ty - SLING_ANCHOR_Y - 0.5 * GRAVITY_PX_S2 * flightSec * flightSec) / flightSec;
    return this.launchOrb(vx, vy);
  }

  step(dtSec: number): SlingshotStepResult {
    if (this.destroyed || this.phase !== "playing" || !this.world) {
      return {
        scoreDelta: 0,
        blocksBroken: 0,
        coresCollected: 0,
        waveCleared: false,
        collided: false,
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        blocksBroken: 0,
        coresCollected: 0,
        waveCleared: false,
        collided: false,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.reloadCooldown = Math.max(0, this.reloadCooldown - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 44 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    if (this.waveRespawnTimer > 0) {
      this.waveRespawnTimer = Math.max(0, this.waveRespawnTimer - dt);
      if (this.waveRespawnTimer === 0) {
        this.wave += 1;
        this.spawnWaveFormation(this.wave);
      }
    }

    let scoreDelta = 0;
    let blocksBroken = 0;
    let coresCollected = 0;
    let waveCleared = false;
    let collided = false;
    const burstPoints: SlingshotBurstPoint[] = [];

    this.collidedThisStep = false;
    this.orbHitBodyIds.clear();
    this.world.step(dt);
    if (this.collidedThisStep) {
      collided = true;
    }

    // Sync plasma orbs and despawn aged/off-screen orbs
    for (let i = this.orbs.length - 1; i >= 0; i -= 1) {
      const orb = this.orbs[i]!;
      orb.age += dt;
      const snap = this.world.getBody(orb.bodyId);
      if (!snap) {
        this.orbs.splice(i, 1);
        continue;
      }
      orb.x = snap.x;
      orb.y = snap.y;
      orb.vx = snap.vx / VELOCITY_SCALE;
      orb.vy = snap.vy / VELOCITY_SCALE;
      orb.angle = snap.angle;
      const speed = Math.hypot(orb.vx, orb.vy);
      if (
        orb.age > 4.2 ||
        (orb.age > 1.2 && speed < 35) ||
        orb.x > 790 ||
        orb.x < -50 ||
        orb.y > 920
      ) {
        this.world.removeBody(orb.bodyId);
        this.orbs.splice(i, 1);
      }
    }

    // Sync crystal blocks & check shatter conditions
    for (const block of this.blocks) {
      if (block.broken) continue;
      const snap = this.world.getBody(block.bodyId);
      if (!snap) {
        block.broken = true;
        continue;
      }
      block.x = snap.x;
      block.y = snap.y;
      block.angle = snap.angle;
      const speed = Math.hypot(snap.vx, snap.vy) / VELOCITY_SCALE;
      const displaced = Math.hypot(block.x - block.spawnX, block.y - block.spawnY);
      const hitByOrb = this.orbHitBodyIds.has(block.bodyId);

      if (
        (hitByOrb && speed > 75) ||
        displaced > 72 ||
        Math.abs(block.angle) > 0.78 ||
        block.x > 735
      ) {
        block.broken = true;
        this.world.removeBody(block.bodyId);
        blocksBroken += 1;
        this.combo += 1;
        const gain = this.addScore(15 + Math.min(12, (this.combo - 1) * 2));
        scoreDelta += gain;
        burstPoints.push({
          x: clamp(block.x, 80, 700),
          y: clamp(block.y, 120, 760),
          color: block.color,
          major: false,
        });
        this.popups.push({
          x: clamp(block.x, 120, 640),
          y: clamp(block.y - 16, 130, 730),
          text: `+${gain}`,
          color: "#67E8F9",
          timer: 0.65,
          maxTimer: 0.65,
        });
      }
    }

    // Sync star cores & check knock-off/collection
    for (const core of this.cores) {
      if (core.collected) continue;
      const snap = this.world.getBody(core.bodyId);
      if (!snap) {
        core.collected = true;
        continue;
      }
      core.x = snap.x;
      core.y = snap.y;
      core.angle = snap.angle;
      const displaced = Math.hypot(core.x - core.spawnX, core.y - core.spawnY);
      const hitByOrb = this.orbHitBodyIds.has(core.bodyId);

      if (hitByOrb || displaced > 44 || core.y > GROUND_Y - 16 || core.x > 730) {
        core.collected = true;
        this.world.removeBody(core.bodyId);
        coresCollected += 1;
        this.combo += 1;
        const gain = this.addScore(35 + Math.min(20, (this.combo - 1) * 4));
        scoreDelta += gain;
        burstPoints.push({
          x: clamp(core.x, 80, 700),
          y: clamp(core.y, 120, 760),
          color: "#FDE047",
          major: true,
        });
        this.popups.push({
          x: clamp(core.x, 130, 630),
          y: clamp(core.y - 20, 130, 720),
          text: `+${gain} 星核!`,
          color: "#FDE047",
          timer: 0.85,
          maxTimer: 0.85,
        });
      }
    }

    // Check wave clear
    if (
      this.waveRespawnTimer === 0 &&
      this.cores.length > 0 &&
      this.cores.every((c) => c.collected)
    ) {
      waveCleared = true;
      const bonus = this.addScore(50);
      scoreDelta += bonus;
      this.bannerText = `第 ${this.wave} 塔击破! +${bonus}`;
      this.bannerTimer = 0.95;
      this.waveRespawnTimer = 0.52;
      burstPoints.push({ x: 525, y: 560, color: "#22D3EE", major: true });
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      return {
        scoreDelta,
        blocksBroken,
        coresCollected,
        waveCleared,
        collided,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      blocksBroken,
      coresCollected,
      waveCleared,
      collided,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.phase = "ended";
    this.orbs = [];
    this.blocks = [];
    this.cores = [];
    this.popups = [];
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
  }
}
