import { clamp } from "@h5-games/canvas-kit";
import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export type DominoChainPhase = "idle" | "playing" | "paused" | "ended";
export type DominoPieceKind = "tile" | "prize";

export interface DominoPlatform {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
}

export interface DominoPiece {
  readonly id: number;
  readonly bodyId: number;
  readonly kind: DominoPieceKind;
  readonly width: number;
  readonly height: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly color: string;
  readonly pipsTop: number;
  readonly pipsBottom: number;
  x: number;
  y: number;
  angle: number;
  toppled: boolean;
}

export interface StrikerBall {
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

export interface DominoPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface DominoBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface DominoChainStepResult {
  readonly scoreDelta: number;
  readonly tilesToppled: number;
  readonly prizesKnocked: number;
  readonly waveCleared: boolean;
  readonly collided: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly DominoBurstPoint[];
}

export const LAUNCHER_X = 104;
export const MAX_PULL_RADIUS = 112;
export const STRIKE_COOLDOWN_SEC = 0.52;
export const MAX_ACTIVE_STRIKERS = 3;
export const MAX_TOTAL_BODIES = 48;
export const MAX_SCORE = 2000;

const VELOCITY_SCALE = 1 / 60;
const GRAVITY_PX_S2 = 1000;
const COMBO_WINDOW_SEC = 2.6;

interface PieceSpec {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly kind: DominoPieceKind;
  readonly color: string;
}

interface StageTemplate {
  readonly name: string;
  readonly launchY: number;
  readonly platforms: readonly DominoPlatform[];
  readonly pieces: readonly PieceSpec[];
}

const STAGE_TEMPLATES: readonly StageTemplate[] = [
  // Stage 1: Twin Ledge Cascade (tight 38px domino pitch + bridge ramp + unobstructed lob arcs)
  {
    name: "双阶连锁瀑布",
    launchY: 368,
    platforms: [
      { x: 248, y: 450, width: 224, height: 18, angle: 0 },
      { x: 398, y: 556, width: 128, height: 14, angle: 0.72 },
      { x: 576, y: 716, width: 264, height: 18, angle: 0 },
    ],
    pieces: [
      { x: 166, y: 403, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 204, y: 403, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 242, y: 403, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 280, y: 403, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 318, y: 403, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 346, y: 420, w: 30, h: 42, kind: "prize", color: "#FACC15" },
      { x: 472, y: 669, w: 16, h: 76, kind: "tile", color: "#38BDF8" },
      { x: 510, y: 669, w: 16, h: 76, kind: "tile", color: "#818CF8" },
      { x: 548, y: 669, w: 16, h: 76, kind: "tile", color: "#38BDF8" },
      { x: 586, y: 669, w: 16, h: 76, kind: "tile", color: "#818CF8" },
      { x: 624, y: 669, w: 16, h: 76, kind: "tile", color: "#38BDF8" },
      { x: 662, y: 686, w: 30, h: 42, kind: "prize", color: "#FACC15" },
    ],
  },
  // Stage 2: Grand Express Runway + Elevated Bonus Balcony
  {
    name: "高低双层冲阵",
    launchY: 556,
    platforms: [
      { x: 426, y: 650, width: 540, height: 20, angle: 0 },
      { x: 516, y: 412, width: 296, height: 18, angle: 0 },
    ],
    pieces: [
      { x: 184, y: 602, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 224, y: 602, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 264, y: 602, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 304, y: 602, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 344, y: 602, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 384, y: 602, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 424, y: 602, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 464, y: 602, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 504, y: 602, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 544, y: 602, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 584, y: 619, w: 30, h: 42, kind: "prize", color: "#FACC15" },
      { x: 632, y: 619, w: 30, h: 42, kind: "prize", color: "#FACC15" },
      { x: 404, y: 365, w: 16, h: 76, kind: "tile", color: "#C084FC" },
      { x: 444, y: 365, w: 16, h: 76, kind: "tile", color: "#A855F7" },
      { x: 484, y: 365, w: 16, h: 76, kind: "tile", color: "#C084FC" },
      { x: 524, y: 365, w: 16, h: 76, kind: "tile", color: "#A855F7" },
      { x: 564, y: 365, w: 16, h: 76, kind: "tile", color: "#C084FC" },
      { x: 604, y: 382, w: 30, h: 42, kind: "prize", color: "#FACC15" },
    ],
  },
  // Stage 3: Triple Staircase Finale (3 cascading ledges with unobstructed high-lob clearance)
  {
    name: "三阶阶梯大满贯",
    launchY: 304,
    platforms: [
      { x: 216, y: 376, width: 160, height: 18, angle: 0 },
      { x: 322, y: 452, width: 76, height: 12, angle: 0.72 },
      { x: 422, y: 540, width: 152, height: 18, angle: 0 },
      { x: 524, y: 620, width: 76, height: 12, angle: 0.72 },
      { x: 628, y: 720, width: 176, height: 18, angle: 0 },
    ],
    pieces: [
      { x: 162, y: 329, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 200, y: 329, w: 16, h: 76, kind: "tile", color: "#F43F5E" },
      { x: 238, y: 329, w: 16, h: 76, kind: "tile", color: "#FB7185" },
      { x: 272, y: 346, w: 30, h: 42, kind: "prize", color: "#FACC15" },
      { x: 370, y: 493, w: 16, h: 76, kind: "tile", color: "#38BDF8" },
      { x: 408, y: 493, w: 16, h: 76, kind: "tile", color: "#60A5FA" },
      { x: 446, y: 493, w: 16, h: 76, kind: "tile", color: "#38BDF8" },
      { x: 478, y: 510, w: 30, h: 42, kind: "prize", color: "#FACC15" },
      { x: 564, y: 673, w: 16, h: 76, kind: "tile", color: "#34D399" },
      { x: 602, y: 673, w: 16, h: 76, kind: "tile", color: "#10B981" },
      { x: 640, y: 673, w: 16, h: 76, kind: "tile", color: "#34D399" },
      { x: 676, y: 690, w: 30, h: 42, kind: "prize", color: "#FACC15" },
    ],
  },
];

export class DominoChainSimulation {
  phase: DominoChainPhase = "idle";
  score = 0;
  combo = 0;
  comboTimer = 0;
  wave = 1;
  wavesCleared = 0;
  elapsedSec = 0;
  durationSec: number;
  strikeCooldown = 0;
  launchY = STAGE_TEMPLATES[0]!.launchY;
  stageName = STAGE_TEMPLATES[0]!.name;

  aiming = false;
  pullX = LAUNCHER_X;
  pullY = STAGE_TEMPLATES[0]!.launchY;
  aimVx = 660;
  aimVy = -90;

  platforms: readonly DominoPlatform[] = [];
  pieces: DominoPiece[] = [];
  strikers: StrikerBall[] = [];
  popups: DominoPopup[] = [];
  bannerText = "";
  bannerTimer = 0;

  private world: PhysicsWorld2D | null = null;
  private nextId = 1;
  private waveRespawnTimer = 0;
  private collidedThisStep = false;
  private aimOriginX = LAUNCHER_X;
  private aimOriginY = STAGE_TEMPLATES[0]!.launchY;
  private destroyed = false;

  constructor(durationSec = 35) {
    this.durationSec = Math.max(5, durationSec);
    this.rebuildStage(1);
  }

  loadStage(waveNum: number): void {
    if (this.destroyed) return;
    this.waveRespawnTimer = 0;
    this.rebuildStage(Math.max(1, Math.round(waveNum)));
  }

  getTotalBodyCount(): number {
    return this.world ? this.world.listBodies().length : 0;
  }

  private rebuildStage(waveNum: number): void {
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
    this.pieces = [];
    this.strikers = [];
    this.wave = waveNum;

    const tpl = STAGE_TEMPLATES[(waveNum - 1) % STAGE_TEMPLATES.length]!;
    this.launchY = tpl.launchY;
    this.stageName = tpl.name;
    this.platforms = tpl.platforms;
    this.pullX = LAUNCHER_X;
    this.pullY = tpl.launchY;

    if (this.destroyed) {
      return;
    }

    const world = createPhysicsWorld2D({
      gravityX: 0,
      gravityY: 1,
      gravityScale: 0.001,
    });
    this.world = world;

    for (let i = 0; i < tpl.platforms.length; i += 1) {
      const plat = tpl.platforms[i]!;
      world.addRect({
        x: plat.x,
        y: plat.y,
        width: plat.width,
        height: plat.height,
        angle: plat.angle,
        label: `platform-${i}`,
        isStatic: true,
        restitution: 0.16,
        friction: 0.72,
      });
    }

    for (let i = 0; i < tpl.pieces.length; i += 1) {
      const spec = tpl.pieces[i]!;
      const id = this.nextId++;
      const bodyId = world.addRect({
        x: spec.x,
        y: spec.y,
        width: spec.w,
        height: spec.h,
        label: `${spec.kind}-${id}`,
        restitution: spec.kind === "prize" ? 0.3 : 0.25,
        friction: 0.48,
        frictionAir: 0.004,
        density: spec.kind === "prize" ? 0.0009 : 0.0012,
      });
      this.pieces.push({
        id,
        bodyId,
        kind: spec.kind,
        width: spec.w,
        height: spec.h,
        spawnX: spec.x,
        spawnY: spec.y,
        color: spec.color,
        pipsTop: (i % 6) + 1,
        pipsBottom: ((i * 2 + 2) % 6) + 1,
        x: spec.x,
        y: spec.y,
        angle: 0,
        toppled: false,
      });
    }

    world.onCollisionStart((pairs) => {
      for (const pair of pairs) {
        if (
          pair.labelA.startsWith("striker-") ||
          pair.labelB.startsWith("striker-") ||
          pair.labelA.startsWith("tile-") ||
          pair.labelB.startsWith("tile-") ||
          pair.labelA.startsWith("prize-") ||
          pair.labelB.startsWith("prize-")
        ) {
          this.collidedThisStep = true;
          break;
        }
      }
    });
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
    this.comboTimer = 0;
    this.wavesCleared = 0;
    this.elapsedSec = 0;
    this.strikeCooldown = 0;
    this.aiming = false;
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.waveRespawnTimer = 0;
    this.rebuildStage(1);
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
    this.comboTimer = 0;
    this.wavesCleared = 0;
    this.elapsedSec = 0;
    this.strikeCooldown = 0;
    this.aiming = false;
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.waveRespawnTimer = 0;
    this.rebuildStage(1);
  }

  cancelAim(): void {
    this.aiming = false;
    this.pullX = LAUNCHER_X;
    this.pullY = this.launchY;
  }

  private pointHitsPlatform(px: number, py: number, margin: number): boolean {
    for (const plat of this.platforms) {
      const cos = Math.cos(-plat.angle);
      const sin = Math.sin(-plat.angle);
      const dx = px - plat.x;
      const dy = py - plat.y;
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (
        Math.abs(lx) <= plat.width / 2 + margin &&
        Math.abs(ly) <= plat.height / 2 + margin
      ) {
        return true;
      }
    }
    return false;
  }

  private findUnobstructedVelocity(
    targetX: number,
    targetY: number,
  ): { readonly vx: number; readonly vy: number } {
    const dx = Math.max(40, targetX - LAUNCHER_X);
    const dy = targetY - this.launchY;
    const minT = clamp(Math.hypot(dx, dy) / 960, 0.16, 0.45);
    let fallback: { readonly vx: number; readonly vy: number } | null = null;

    for (let t = minT; t <= 1.55; t += 0.05) {
      const vx = dx / t;
      const vy = (dy - 0.5 * GRAVITY_PX_S2 * t * t) / t;
      if (vx < 180 || vx > 1180 || vy < -980 || vy > 280) {
        continue;
      }
      if (!fallback) {
        fallback = { vx, vy };
      }
      let blocked = false;
      for (let s = 1; s <= 22; s += 1) {
        const sampleT = (t * s) / 24;
        const sx = LAUNCHER_X + vx * sampleT;
        const sy = this.launchY + vy * sampleT + 0.5 * GRAVITY_PX_S2 * sampleT * sampleT;
        if (this.pointHitsPlatform(sx, sy, 20)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        return { vx, vy };
      }
    }

    if (fallback) {
      return fallback;
    }
    const defaultT = clamp(Math.hypot(dx, dy) / 720, 0.2, 0.65);
    return {
      vx: clamp(dx / defaultT, 180, 1180),
      vy: clamp((dy - 0.5 * GRAVITY_PX_S2 * defaultT * defaultT) / defaultT, -980, 280),
    };
  }

  beginAim(pointerX: number, pointerY: number): void {
    if (this.destroyed || this.phase !== "playing" || this.strikeCooldown > 0) return;
    this.aiming = true;
    this.aimOriginX = pointerX;
    this.aimOriginY = pointerY;
    this.updateAim(pointerX, pointerY);
  }

  updateAim(pointerX: number, pointerY: number): void {
    if (!this.aiming || this.destroyed || this.phase !== "playing") return;
    const pullDx = pointerX - this.aimOriginX;
    const pullDy = pointerY - this.aimOriginY;

    if (pullDx < -12) {
      // Slingshot pullback anywhere on canvas -> full-range velocity & elevation
      const dist = Math.hypot(pullDx, pullDy);
      const scale = dist > MAX_PULL_RADIUS ? MAX_PULL_RADIUS / dist : 1;
      const clampedDx = pullDx * scale;
      const clampedDy = clamp(pullDy * scale, -95, MAX_PULL_RADIUS);
      this.pullX = LAUNCHER_X + clampedDx;
      this.pullY = this.launchY + clampedDy;
      this.aimVx = clamp(-clampedDx * 9.5, 180, 1180);
      this.aimVy = clamp(-clampedDy * 8.5, -980, 280);
    } else {
      // Direct aim toward pointer target point ahead of launcher
      const tx = Math.max(LAUNCHER_X + 64, pointerX);
      const ty = clamp(pointerY, 120, 760);
      const shot = this.findUnobstructedVelocity(tx, ty);
      this.aimVx = shot.vx;
      this.aimVy = shot.vy;
      const visScale = 1 / 9.5;
      this.pullX = LAUNCHER_X - clamp(shot.vx * visScale, 18, MAX_PULL_RADIUS);
      this.pullY = this.launchY - clamp(shot.vy * visScale, -MAX_PULL_RADIUS, 95);
    }
  }

  releaseLaunch(): boolean {
    if (!this.aiming) return false;
    this.aiming = false;
    return this.launchStriker(this.aimVx, this.aimVy);
  }

  launchStriker(vx: number, vy: number): boolean {
    if (this.destroyed || this.phase !== "playing" || !this.world) return false;
    if (this.strikeCooldown > 0) return false;
    if (this.world.listBodies().length >= MAX_TOTAL_BODIES) {
      const oldest = this.strikers.shift();
      if (oldest) this.world.removeBody(oldest.bodyId);
    }
    while (this.strikers.length >= MAX_ACTIVE_STRIKERS) {
      const oldest = this.strikers.shift();
      if (oldest) this.world.removeBody(oldest.bodyId);
    }

    const clampedVx = clamp(vx, 180, 1180);
    const clampedVy = clamp(vy, -980, 280);
    const radius = 18;
    const id = this.nextId++;
    const bodyId = this.world.addCircle({
      x: LAUNCHER_X,
      y: this.launchY,
      radius,
      label: `striker-${id}`,
      restitution: 0.42,
      friction: 0.14,
      frictionAir: 0.002,
      density: 0.0048,
    });
    this.world.setVelocity(
      bodyId,
      clampedVx * VELOCITY_SCALE,
      clampedVy * VELOCITY_SCALE,
    );
    this.strikers.push({
      id,
      bodyId,
      radius,
      x: LAUNCHER_X,
      y: this.launchY,
      vx: clampedVx,
      vy: clampedVy,
      angle: 0,
      age: 0,
    });
    this.strikeCooldown = STRIKE_COOLDOWN_SEC;
    this.pullX = LAUNCHER_X;
    this.pullY = this.launchY;
    this.aimVx = clampedVx;
    this.aimVy = clampedVy;
    return true;
  }

  autoStrike(): boolean {
    if (this.destroyed || this.phase !== "playing") return false;
    if (this.strikeCooldown > 0) return false;

    // Target leftmost standing piece on the highest remaining row (prioritizing tiles to trigger cascades)
    const standing = this.pieces.filter((p) => !p.toppled);
    if (standing.length === 0) return false;
    standing.sort((a, b) => {
      const rowDiff = Math.round(a.spawnY / 100) - Math.round(b.spawnY / 100);
      if (rowDiff !== 0) return rowDiff;
      return a.x - b.x;
    });
    const target = standing[0]!;
    const tx = target.x;
    const ty = target.y - target.height * 0.24;
    const shot = this.findUnobstructedVelocity(tx, ty);
    return this.launchStriker(shot.vx, shot.vy);
  }

  step(dtSec: number): DominoChainStepResult {
    if (this.destroyed || this.phase !== "playing" || !this.world) {
      return {
        scoreDelta: 0,
        tilesToppled: 0,
        prizesKnocked: 0,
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
        tilesToppled: 0,
        prizesKnocked: 0,
        waveCleared: false,
        collided: false,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.strikeCooldown = Math.max(0, this.strikeCooldown - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.combo = 0;
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 42 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    if (this.waveRespawnTimer > 0) {
      this.waveRespawnTimer = Math.max(0, this.waveRespawnTimer - dt);
      if (this.waveRespawnTimer === 0) {
        this.rebuildStage(this.wave + 1);
      }
    }

    let scoreDelta = 0;
    let tilesToppled = 0;
    let prizesKnocked = 0;
    let waveCleared = false;
    let collided = false;
    const burstPoints: DominoBurstPoint[] = [];

    this.collidedThisStep = false;
    this.world.step(dt);
    if (this.collidedThisStep) {
      collided = true;
    }

    // Update striker balls and clean up off-screen ones
    for (let i = this.strikers.length - 1; i >= 0; i -= 1) {
      const ball = this.strikers[i]!;
      ball.age += dt;
      const snap = this.world.getBody(ball.bodyId);
      if (!snap) {
        this.strikers.splice(i, 1);
        continue;
      }
      ball.x = snap.x;
      ball.y = snap.y;
      ball.vx = snap.vx / VELOCITY_SCALE;
      ball.vy = snap.vy / VELOCITY_SCALE;
      ball.angle = snap.angle;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (
        ball.age > 4.0 ||
        (ball.age > 1.3 && speed < 30) ||
        ball.x > 800 ||
        ball.x < -50 ||
        ball.y > 940
      ) {
        this.world.removeBody(ball.bodyId);
        this.strikers.splice(i, 1);
      }
    }

    // Sync domino tiles & golden prize blocks and evaluate cascade topples
    for (const piece of this.pieces) {
      const snap = this.world.getBody(piece.bodyId);
      if (!snap) continue;
      piece.x = snap.x;
      piece.y = snap.y;
      piece.angle = snap.angle;

      if (!piece.toppled) {
        const displaced = Math.hypot(piece.x - piece.spawnX, piece.y - piece.spawnY);
        const knocked =
          piece.kind === "prize"
            ? displaced > 36 || Math.abs(piece.angle) > 0.42 || piece.y > piece.spawnY + 34
            : Math.abs(piece.angle) > 0.42 || displaced > 40 || piece.y > piece.spawnY + 42;

        if (knocked) {
          piece.toppled = true;
          this.combo += 1;
          this.comboTimer = COMBO_WINDOW_SEC;
          if (piece.kind === "prize") {
            prizesKnocked += 1;
            const gain = this.addScore(35 + Math.min(25, (this.combo - 1) * 3));
            scoreDelta += gain;
            burstPoints.push({
              x: clamp(piece.x, 80, 700),
              y: clamp(piece.y, 120, 780),
              color: "#FACC15",
              major: true,
            });
            this.popups.push({
              x: clamp(piece.x, 120, 630),
              y: clamp(piece.y - 22, 130, 750),
              text: `+${gain} 金砖!`,
              color: "#FDE047",
              timer: 0.85,
              maxTimer: 0.85,
            });
          } else {
            tilesToppled += 1;
            const gain = this.addScore(12 + Math.min(18, (this.combo - 1) * 2));
            scoreDelta += gain;
            burstPoints.push({
              x: clamp(piece.x, 80, 700),
              y: clamp(piece.y, 120, 780),
              color: piece.color,
              major: false,
            });
            this.popups.push({
              x: clamp(piece.x, 110, 640),
              y: clamp(piece.y - 18, 130, 750),
              text: this.combo >= 4 ? `+${gain} ×${this.combo}` : `+${gain}`,
              color: "#FDA4AF",
              timer: 0.65,
              maxTimer: 0.65,
            });
          }
        }
      }
    }

    // Check wave completion (all prizes knocked or >= 85% pieces toppled)
    if (this.waveRespawnTimer === 0 && this.pieces.length > 0) {
      const prizes = this.pieces.filter((p) => p.kind === "prize");
      const allPrizesDone =
        prizes.length > 0 && prizes.every((p) => p.toppled);
      const toppledCount = this.pieces.filter((p) => p.toppled).length;
      const mostlyCleared = toppledCount >= Math.ceil(this.pieces.length * 0.85);
      if (allPrizesDone || mostlyCleared) {
        waveCleared = true;
        this.wavesCleared += 1;
        const bonus = this.addScore(45);
        scoreDelta += bonus;
        this.bannerText = `第 ${this.wave} 关连锁清空! +${bonus}`;
        this.bannerTimer = 0.95;
        this.waveRespawnTimer = 0.65;
        burstPoints.push({ x: 430, y: 510, color: "#FACC15", major: true });
      }
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      this.aiming = false;
      return {
        scoreDelta,
        tilesToppled,
        prizesKnocked,
        waveCleared,
        collided,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      tilesToppled,
      prizesKnocked,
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
    this.pieces = [];
    this.strikers = [];
    this.popups = [];
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
  }
}
