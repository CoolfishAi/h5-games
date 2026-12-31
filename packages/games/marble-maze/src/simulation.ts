import { clamp } from "@h5-games/canvas-kit";
import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export type MarbleMazePhase = "idle" | "playing" | "paused" | "ended";

export interface MazeWall {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
}

export interface MazeBumper {
  readonly id: number;
  readonly bodyId: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  flashTimer: number;
  cooldown: number;
}

export interface MazeStar {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  collected: boolean;
  pulsePhase: number;
}

export interface MazePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface MazeBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface MarbleMazeStepResult {
  readonly scoreDelta: number;
  readonly starsCollected: number;
  readonly bumperHits: number;
  readonly boardCleared: boolean;
  readonly collided: boolean;
  readonly ended: boolean;
  readonly burstPoints: readonly MazeBurstPoint[];
}

export const BOARD_LEFT = 72;
export const BOARD_RIGHT = 678;
export const BOARD_TOP = 104;
export const BOARD_BOTTOM = 796;
export const MARBLE_RADIUS = 20;
export const GOAL_RADIUS = 32;
export const STAR_RADIUS = 20;
export const MAX_MARBLE_SPEED = 620;
export const MAX_SCORE = 2000;

const VELOCITY_SCALE = 1 / 60;
const TILT_ACCEL = 980;
const WALL_THICKNESS = 36;
const COMBO_WINDOW_SEC = 4.2;

interface BoardLayoutSpec {
  readonly name: string;
  readonly start: { readonly x: number; readonly y: number };
  readonly goal: { readonly x: number; readonly y: number };
  readonly walls: readonly MazeWall[];
  readonly bumpers: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  readonly stars: readonly { readonly x: number; readonly y: number }[];
}

const BOARD_LAYOUTS: readonly BoardLayoutSpec[] = [
  // Board 1: Brass S-Corridor (all navigable passages >= 74px for 40px marble)
  {
    name: "双曲黄铜道",
    start: { x: 162, y: 716 },
    goal: { x: 586, y: 186 },
    walls: [
      { x: 282, y: 586, width: 396, height: 22, angle: 0 },
      { x: 468, y: 428, width: 396, height: 22, angle: 0 },
      { x: 282, y: 274, width: 396, height: 22, angle: 0 },
    ],
    bumpers: [
      { x: 572, y: 668, r: 20 },
      { x: 178, y: 506, r: 20 },
      { x: 572, y: 350, r: 20 },
    ],
    stars: [
      { x: 382, y: 696 },
      { x: 576, y: 512 },
      { x: 346, y: 350 },
      { x: 240, y: 188 },
    ],
  },
  // Board 2: Diamond Pinball Vault (all gaps >= 70px, main gates >= 88px)
  {
    name: "菱形弹针阵",
    start: { x: 375, y: 732 },
    goal: { x: 375, y: 174 },
    walls: [
      { x: 228, y: 586, width: 136, height: 20, angle: 0.28 },
      { x: 522, y: 586, width: 136, height: 20, angle: -0.28 },
      { x: 375, y: 446, width: 160, height: 20, angle: 0 },
      { x: 228, y: 306, width: 136, height: 20, angle: -0.28 },
      { x: 522, y: 306, width: 136, height: 20, angle: 0.28 },
    ],
    bumpers: [
      { x: 256, y: 706, r: 20 },
      { x: 494, y: 706, r: 20 },
      { x: 184, y: 446, r: 20 },
      { x: 566, y: 446, r: 20 },
    ],
    stars: [
      { x: 124, y: 650 },
      { x: 626, y: 650 },
      { x: 124, y: 236 },
      { x: 626, y: 236 },
    ],
  },
  // Board 3: Twin Gate Spiral (all corridors >= 74px, gates >= 89px)
  {
    name: "双门回旋阵",
    start: { x: 584, y: 720 },
    goal: { x: 168, y: 178 },
    walls: [
      { x: 498, y: 602, width: 360, height: 22, angle: 0 },
      { x: 375, y: 438, width: 22, height: 148, angle: 0 },
      { x: 168, y: 374, width: 192, height: 22, angle: 0 },
      { x: 542, y: 264, width: 272, height: 22, angle: 0 },
    ],
    bumpers: [
      { x: 196, y: 686, r: 20 },
      { x: 540, y: 442, r: 20 },
      { x: 220, y: 496, r: 20 },
      { x: 316, y: 198, r: 20 },
    ],
    stars: [
      { x: 348, y: 706 },
      { x: 154, y: 488 },
      { x: 540, y: 356 },
      { x: 520, y: 178 },
    ],
  },
];

export class MarbleMazeSimulation {
  phase: MarbleMazePhase = "idle";
  score = 0;
  combo = 0;
  comboTimer = 0;
  boardIndex = 0;
  boardsCleared = 0;
  elapsedSec = 0;
  durationSec: number;

  marbleX = 162;
  marbleY = 716;
  marbleVx = 0;
  marbleVy = 0;
  marbleAngle = 0;

  tiltX = 0;
  tiltY = 0;
  goalX = 586;
  goalY = 186;
  boardName = BOARD_LAYOUTS[0]!.name;

  walls: readonly MazeWall[] = [];
  bumpers: MazeBumper[] = [];
  stars: MazeStar[] = [];
  popups: MazePopup[] = [];
  bannerText = "";
  bannerTimer = 0;
  goalPulsePhase = 0;

  private world: PhysicsWorld2D | null = null;
  private marbleBodyId = -1;
  private bumperBodyMap = new Map<number, MazeBumper>();
  private hitBumperIdsThisStep = new Set<number>();
  private collidedThisStep = false;
  private nextId = 1;
  private destroyed = false;

  constructor(durationSec = 35) {
    this.durationSec = Math.max(5, durationSec);
    this.buildBoard(0);
  }

  loadBoard(layoutIdx: number): void {
    if (this.destroyed) return;
    this.buildBoard(layoutIdx);
  }

  getTotalBodyCount(): number {
    return this.world ? this.world.listBodies().length : 0;
  }

  private buildBoard(layoutIdx: number): void {
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
    this.bumpers = [];
    this.stars = [];
    this.bumperBodyMap.clear();
    this.hitBumperIdsThisStep.clear();
    this.boardIndex = layoutIdx;

    const layout = BOARD_LAYOUTS[layoutIdx % BOARD_LAYOUTS.length]!;
    this.boardName = layout.name;
    this.walls = layout.walls;
    this.goalX = layout.goal.x;
    this.goalY = layout.goal.y;
    this.marbleX = layout.start.x;
    this.marbleY = layout.start.y;
    this.marbleVx = 0;
    this.marbleVy = 0;
    this.marbleAngle = 0;

    if (this.destroyed) {
      return;
    }

    const world = createPhysicsWorld2D({
      gravityX: 0,
      gravityY: 0,
    });
    this.world = world;

    const boardW = BOARD_RIGHT - BOARD_LEFT;
    const boardH = BOARD_BOTTOM - BOARD_TOP;
    const half = WALL_THICKNESS / 2;
    const wallOpts = {
      isStatic: true,
      restitution: 0.56,
      friction: 0.04,
    };

    // Outer wooden cabinet perimeter walls
    world.addRect({
      ...wallOpts,
      label: "maze-wall-top",
      x: (BOARD_LEFT + BOARD_RIGHT) / 2,
      y: BOARD_TOP - half,
      width: boardW + WALL_THICKNESS * 2,
      height: WALL_THICKNESS,
    });
    world.addRect({
      ...wallOpts,
      label: "maze-wall-bottom",
      x: (BOARD_LEFT + BOARD_RIGHT) / 2,
      y: BOARD_BOTTOM + half,
      width: boardW + WALL_THICKNESS * 2,
      height: WALL_THICKNESS,
    });
    world.addRect({
      ...wallOpts,
      label: "maze-wall-left",
      x: BOARD_LEFT - half,
      y: (BOARD_TOP + BOARD_BOTTOM) / 2,
      width: WALL_THICKNESS,
      height: boardH + WALL_THICKNESS * 2,
    });
    world.addRect({
      ...wallOpts,
      label: "maze-wall-right",
      x: BOARD_RIGHT + half,
      y: (BOARD_TOP + BOARD_BOTTOM) / 2,
      width: WALL_THICKNESS,
      height: boardH + WALL_THICKNESS * 2,
    });

    // Interior labyrinth brass-trimmed walls
    for (let i = 0; i < layout.walls.length; i += 1) {
      const wall = layout.walls[i]!;
      world.addRect({
        ...wallOpts,
        label: `maze-interior-${i}`,
        x: wall.x,
        y: wall.y,
        width: wall.width,
        height: wall.height,
        angle: wall.angle,
      });
    }

    // Elastic brass bumper pins
    for (const spec of layout.bumpers) {
      const id = this.nextId++;
      const bodyId = world.addCircle({
        x: spec.x,
        y: spec.y,
        radius: spec.r,
        label: `bumper-${id}`,
        isStatic: true,
        restitution: 1.05,
        friction: 0.02,
      });
      const bumper: MazeBumper = {
        id,
        bodyId,
        x: spec.x,
        y: spec.y,
        radius: spec.r,
        flashTimer: 0,
        cooldown: 0,
      };
      this.bumpers.push(bumper);
      this.bumperBodyMap.set(bodyId, bumper);
    }

    // Collectable golden stars
    for (let i = 0; i < layout.stars.length; i += 1) {
      const s = layout.stars[i]!;
      this.stars.push({
        id: this.nextId++,
        x: s.x,
        y: s.y,
        radius: STAR_RADIUS,
        collected: false,
        pulsePhase: i * 1.1,
      });
    }

    // Dynamic glass marble rigid body
    this.marbleBodyId = world.addCircle({
      x: layout.start.x,
      y: layout.start.y,
      radius: MARBLE_RADIUS,
      label: "marble",
      restitution: 0.56,
      friction: 0.03,
      frictionAir: 0.024,
      density: 0.0024,
    });

    world.onCollisionStart((pairs) => {
      for (const pair of pairs) {
        if (pair.labelA === "marble" || pair.labelB === "marble") {
          this.collidedThisStep = true;
          const otherId =
            pair.labelA === "marble" ? pair.bodyBId : pair.bodyAId;
          if (this.bumperBodyMap.has(otherId)) {
            this.hitBumperIdsThisStep.add(otherId);
          }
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
    this.boardsCleared = 0;
    this.elapsedSec = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.buildBoard(0);
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
      this.tiltX = 0;
      this.tiltY = 0;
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
    this.boardsCleared = 0;
    this.elapsedSec = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.buildBoard(0);
  }

  setTilt(gx: number, gy: number): void {
    if (this.destroyed) return;
    const safeX = Number.isFinite(gx) ? gx : 0;
    const safeY = Number.isFinite(gy) ? gy : 0;
    const len = Math.hypot(safeX, safeY);
    if (len > 1) {
      this.tiltX = safeX / len;
      this.tiltY = safeY / len;
    } else {
      this.tiltX = safeX;
      this.tiltY = safeY;
    }
  }

  tiltTowardPoint(targetX: number, targetY: number): void {
    if (this.destroyed || this.phase !== "playing") return;
    const dx = targetX - this.marbleX;
    const dy = targetY - this.marbleY;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) {
      this.setTilt(0, 0);
      return;
    }
    const strength = clamp(dist / 150, 0.35, 1);
    this.setTilt((dx / dist) * strength, (dy / dist) * strength);
  }

  step(dtSec: number): MarbleMazeStepResult {
    if (this.destroyed || this.phase !== "playing" || !this.world) {
      return {
        scoreDelta: 0,
        starsCollected: 0,
        bumperHits: 0,
        boardCleared: false,
        collided: false,
        ended: false,
        burstPoints: [],
      };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return {
        scoreDelta: 0,
        starsCollected: 0,
        bumperHits: 0,
        boardCleared: false,
        collided: false,
        ended: false,
        burstPoints: [],
      };
    }

    this.elapsedSec += dt;
    this.goalPulsePhase += dt * 4.2;
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.combo = 0;
      }
    }

    for (const bumper of this.bumpers) {
      bumper.flashTimer = Math.max(0, bumper.flashTimer - dt);
      bumper.cooldown = Math.max(0, bumper.cooldown - dt);
    }
    for (const star of this.stars) {
      star.pulsePhase += dt * 3.8;
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 42 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    let scoreDelta = 0;
    let starsCollected = 0;
    let bumperHits = 0;
    let boardCleared = false;
    let collided = false;
    const burstPoints: MazeBurstPoint[] = [];

    const substeps = 2;
    const subDt = dt / substeps;

    for (let s = 0; s < substeps; s += 1) {
      const preSnap = this.world.getBody(this.marbleBodyId);
      if (preSnap) {
        // Apply board gravity tilt vector to the Matter.js marble rigid body
        let vx = preSnap.vx / VELOCITY_SCALE + this.tiltX * TILT_ACCEL * subDt;
        let vy = preSnap.vy / VELOCITY_SCALE + this.tiltY * TILT_ACCEL * subDt;

        // Subtle goal vortex pull when rolling gently over rim
        const dxGoal = this.goalX - preSnap.x;
        const dyGoal = this.goalY - preSnap.y;
        const distGoal = Math.hypot(dxGoal, dyGoal);
        if (distGoal > 1 && distGoal < GOAL_RADIUS + 20) {
          const pull = 360 * subDt;
          vx += (dxGoal / distGoal) * pull;
          vy += (dyGoal / distGoal) * pull;
        }

        const speed = Math.hypot(vx, vy);
        if (speed > MAX_MARBLE_SPEED) {
          const scale = MAX_MARBLE_SPEED / speed;
          vx *= scale;
          vy *= scale;
        }
        this.world.setVelocity(
          this.marbleBodyId,
          vx * VELOCITY_SCALE,
          vy * VELOCITY_SCALE,
        );
      }

      this.collidedThisStep = false;
      this.hitBumperIdsThisStep.clear();
      this.world.step(subDt);

      if (this.collidedThisStep) {
        collided = true;
      }

      // Score bumper pin rebounds
      for (const bodyId of this.hitBumperIdsThisStep) {
        const bumper = this.bumperBodyMap.get(bodyId);
        if (!bumper || bumper.cooldown > 0) continue;
        bumper.cooldown = 0.35;
        bumper.flashTimer = 0.28;
        bumperHits += 1;
        const gain = this.addScore(5);
        scoreDelta += gain;
        burstPoints.push({
          x: bumper.x,
          y: bumper.y,
          color: "#FBBF24",
          major: false,
        });
        this.popups.push({
          x: clamp(bumper.x, 120, 630),
          y: clamp(bumper.y - 22, 130, 740),
          text: `+${gain}`,
          color: "#FDE68A",
          timer: 0.55,
          maxTimer: 0.55,
        });
      }

      const snap = this.world.getBody(this.marbleBodyId);
      if (snap) {
        this.marbleX = clamp(
          snap.x,
          BOARD_LEFT + MARBLE_RADIUS,
          BOARD_RIGHT - MARBLE_RADIUS,
        );
        this.marbleY = clamp(
          snap.y,
          BOARD_TOP + MARBLE_RADIUS,
          BOARD_BOTTOM - MARBLE_RADIUS,
        );
        this.marbleVx = snap.vx / VELOCITY_SCALE;
        this.marbleVy = snap.vy / VELOCITY_SCALE;
        const moveSpeed = Math.hypot(this.marbleVx, this.marbleVy);
        this.marbleAngle += (moveSpeed * subDt) / MARBLE_RADIUS;
      }

      // Check star pickups
      for (const star of this.stars) {
        if (star.collected) continue;
        const d = Math.hypot(this.marbleX - star.x, this.marbleY - star.y);
        if (d <= MARBLE_RADIUS + star.radius) {
          star.collected = true;
          starsCollected += 1;
          this.combo += 1;
          this.comboTimer = COMBO_WINDOW_SEC;
          const gain = this.addScore(15 + Math.min(15, (this.combo - 1) * 3));
          scoreDelta += gain;
          burstPoints.push({
            x: star.x,
            y: star.y,
            color: "#FACC15",
            major: false,
          });
          this.popups.push({
            x: clamp(star.x, 120, 630),
            y: clamp(star.y - 18, 130, 740),
            text: this.combo >= 3 ? `+${gain} ×${this.combo}` : `+${gain} ★`,
            color: "#FDE047",
            timer: 0.72,
            maxTimer: 0.72,
          });
        }
      }

      // Check goal hole sink
      const goalDist = Math.hypot(
        this.marbleX - this.goalX,
        this.marbleY - this.goalY,
      );
      if (goalDist <= GOAL_RADIUS + 4) {
        boardCleared = true;
        this.boardsCleared += 1;
        this.combo += 1;
        this.comboTimer = COMBO_WINDOW_SEC;
        const allStars = this.stars.every((st) => st.collected);
        const clearPoints =
          40 + (allStars ? 25 : 0) + Math.min(25, (this.combo - 1) * 5);
        const gain = this.addScore(clearPoints);
        scoreDelta += gain;
        burstPoints.push({
          x: this.goalX,
          y: this.goalY,
          color: "#34D399",
          major: true,
        });
        this.popups.push({
          x: clamp(this.goalX, 150, 600),
          y: clamp(this.goalY - 26, 130, 720),
          text: allStars ? `全星进洞 +${gain}!` : `进洞通关 +${gain}!`,
          color: "#34D399",
          timer: 0.9,
          maxTimer: 0.9,
        });
        this.bannerText = allStars
          ? `第 ${this.boardsCleared} 盘全星通关!`
          : `第 ${this.boardsCleared} 盘进洞 +${gain}!`;
        this.bannerTimer = 0.95;
        this.buildBoard(this.boardIndex + 1);
        break;
      }
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      this.tiltX = 0;
      this.tiltY = 0;
      return {
        scoreDelta,
        starsCollected,
        bumperHits,
        boardCleared,
        collided,
        ended: true,
        burstPoints,
      };
    }

    return {
      scoreDelta,
      starsCollected,
      bumperHits,
      boardCleared,
      collided,
      ended: false,
      burstPoints,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.phase = "ended";
    this.bumpers = [];
    this.stars = [];
    this.popups = [];
    this.bumperBodyMap.clear();
    if (this.world) {
      this.world.destroy();
      this.world = null;
    }
  }
}
