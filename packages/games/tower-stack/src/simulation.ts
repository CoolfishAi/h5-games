import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export type TowerStackStatus = "idle" | "running" | "paused" | "finished";

export interface TowerBlock {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly perfect: boolean;
}

export interface FallingBlock {
  x: number;
  y: number;
  vy: number;
  angle: number;
  readonly width: number;
  readonly height: number;
  readonly targetY: number;
  readonly willLand: boolean;
  readonly isPerfect: boolean;
}

export interface TowerDebris {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly angle: number;
  readonly vx: number;
  readonly vy: number;
  readonly kind: "overhang" | "missed";
  readonly alpha: number;
}

export interface GlowRing {
  readonly x: number;
  readonly y: number;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface StackScorePopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type TowerStackEvent =
  | {
      readonly kind: "stacked";
      readonly perfect: boolean;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly floor: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "missed";
      readonly penalty: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: Readonly<Record<string, number>>;
    };

export interface TowerStackConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly stackPoints?: number;
  readonly perfectPoints?: number;
  readonly swingSpeed?: number;
}

export interface TowerStackSnapshot {
  readonly status: TowerStackStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly floor: number;
  readonly cameraY: number;
  readonly craneX: number;
  readonly craneY: number;
  readonly craneDir: -1 | 1;
  readonly blockWidth: number;
  readonly blockHeight: number;
  readonly hasSwingingBlock: boolean;
  readonly blocks: readonly TowerBlock[];
  readonly falling: FallingBlock | null;
  readonly debris: readonly TowerDebris[];
  readonly rings: readonly GlowRing[];
  readonly popups: readonly StackScorePopup[];
  readonly shakeSec: number;
}

export interface TowerStackSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  drop(): boolean;
  setCraneXForTest(x: number): void;
  step(dtMs: number): readonly TowerStackEvent[];
  getSnapshot(): TowerStackSnapshot;
  destroy(): void;
}

interface InternalDebris {
  readonly id: number;
  readonly bodyId: number;
  readonly width: number;
  readonly height: number;
  readonly kind: "overhang" | "missed";
  ageSec: number;
  readonly maxAgeSec: number;
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
}

const MAX_SCORE = 2000;
const MISS_PENALTY = 5;
const PERFECT_THRESHOLD_PX = 16;
const STREAK_BONUS = 5;
const INITIAL_BLOCK_WIDTH = 176;
const MIN_BLOCK_WIDTH = 44;
const BLOCK_HEIGHT = 68;
const BASE_Y = 856;
const PEDESTAL_Y = 924;
const PEDESTAL_HEIGHT = 26;
const INITIAL_DROP_VY = 180;
const VELOCITY_SCALE = 1 / 60;
const PHYSICS_GRAVITY_Y = 2.1;
const MAX_ACTIVE_DEBRIS = 12;
const DEBRIS_MAX_AGE_SEC = 2.4;

export function createTowerStackSimulation(
  config: TowerStackConfig = {},
): TowerStackSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 30);
  const stackPoints = config.stackPoints ?? 15;
  const perfectPoints = config.perfectPoints ?? 30;
  const swingSpeed = config.swingSpeed ?? 210;

  const swingMinX = 140;
  const swingMaxX = logicalWidth - 140;

  let status: TowerStackStatus = "idle";
  let destroyed = false;
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let stackedCount = 0;
  let perfectCount = 0;
  let misses = 0;
  let cameraY = 0;
  let targetCameraY = 0;
  let craneX = logicalWidth / 2;
  let craneDir: -1 | 1 = 1;
  let currentBlockWidth = INITIAL_BLOCK_WIDTH;
  let hasSwingingBlock = true;
  let falling: FallingBlock | null = null;
  let fallingDropX = logicalWidth / 2;
  let fallingBodyId: number | null = null;
  let fallingHitTower = false;
  let fallingHitPedestal = false;
  let fallingAgeSec = 0;
  let shakeSec = 0;
  let nextId = 1;

  const blocks: TowerBlock[] = [];
  const debrisEntries: InternalDebris[] = [];
  const rings: GlowRing[] = [];
  const popups: StackScorePopup[] = [];

  let world: PhysicsWorld2D = createPhysicsWorld();

  function createPhysicsWorld(): PhysicsWorld2D {
    const nextWorld = createPhysicsWorld2D({
      gravityX: 0,
      gravityY: PHYSICS_GRAVITY_Y,
      gravityScale: 0.001,
      fixedDtMs: 1000 / 60,
    });
    nextWorld.onCollisionStart((pairs) => {
      if (fallingBodyId === null) return;
      for (const pair of pairs) {
        if (pair.bodyAId === fallingBodyId || pair.bodyBId === fallingBodyId) {
          const otherLabel =
            pair.bodyAId === fallingBodyId ? pair.labelB : pair.labelA;
          if (otherLabel.startsWith("tower-block-")) {
            fallingHitTower = true;
          } else if (otherLabel === "pedestal") {
            fallingHitPedestal = true;
          }
        }
      }
    });
    return nextWorld;
  }

  const getTopBlock = (): TowerBlock => blocks[blocks.length - 1]!;
  const getCraneY = (): number => getTopBlock().y - 255;

  const addTowerBlockCollider = (block: TowerBlock): void => {
    world.addRect({
      x: block.x,
      y: block.y + block.height / 2,
      width: block.width,
      height: block.height,
      label: `tower-block-${block.id}`,
      isStatic: true,
      restitution: 0.25,
      friction: 0.35,
    });
  };

  const seedPhysicsArena = (): void => {
    world.clear();
    // Static pedestal platform under the tower so missed/sliced blocks bounce & tumble off
    world.addRect({
      x: logicalWidth / 2,
      y: PEDESTAL_Y + PEDESTAL_HEIGHT / 2,
      width: logicalWidth - 180,
      height: PEDESTAL_HEIGHT,
      label: "pedestal",
      isStatic: true,
      restitution: 0.45,
      friction: 0.3,
    });
    for (const block of blocks) {
      addTowerBlockCollider(block);
    }
  };

  const seedBaseBlock = (): void => {
    blocks.length = 0;
    blocks.push({
      id: nextId++,
      x: logicalWidth / 2,
      y: BASE_Y,
      width: INITIAL_BLOCK_WIDTH + 16,
      height: BLOCK_HEIGHT,
      perfect: false,
    });
  };

  const trimOldestDebrisIfNeeded = (): void => {
    while (debrisEntries.length >= MAX_ACTIVE_DEBRIS) {
      const oldest = debrisEntries.shift();
      if (oldest) {
        world.removeBody(oldest.bodyId);
      }
    }
  };

  const spawnOverhangDebris = (
    centerX: number,
    topY: number,
    width: number,
    sideSign: -1 | 1,
  ): void => {
    trimOldestDebrisIfNeeded();
    const centerY = topY + BLOCK_HEIGHT / 2;
    const tiltAngle = sideSign * 0.22;
    const bodyId = world.addRect({
      x: centerX + sideSign * 2,
      y: centerY,
      width,
      height: BLOCK_HEIGHT,
      angle: tiltAngle,
      label: "debris-overhang",
      restitution: 0.36,
      friction: 0.38,
      frictionAir: 0.004,
      density: 0.0014,
    });
    const outSpeed = (115 + Math.min(140, width * 1.15)) * sideSign;
    const popVy = 36;
    world.setVelocity(bodyId, outSpeed * VELOCITY_SCALE, popVy * VELOCITY_SCALE);

    debrisEntries.push({
      id: nextId++,
      bodyId,
      width,
      height: BLOCK_HEIGHT,
      kind: "overhang",
      ageSec: 0,
      maxAgeSec: DEBRIS_MAX_AGE_SEC,
      x: centerX + sideSign * 2,
      y: centerY,
      angle: tiltAngle,
      vx: outSpeed,
      vy: popVy,
    });
  };

  const resetInternal = (): void => {
    if (destroyed) return;
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    stackedCount = 0;
    perfectCount = 0;
    misses = 0;
    cameraY = 0;
    targetCameraY = 0;
    craneX = logicalWidth / 2;
    craneDir = 1;
    currentBlockWidth = INITIAL_BLOCK_WIDTH;
    hasSwingingBlock = true;
    falling = null;
    fallingDropX = logicalWidth / 2;
    fallingBodyId = null;
    fallingHitTower = false;
    fallingHitPedestal = false;
    fallingAgeSec = 0;
    shakeSec = 0;
    debrisEntries.length = 0;
    rings.length = 0;
    popups.length = 0;
    seedBaseBlock();
    seedPhysicsArena();
  };

  resetInternal();

  const buildDebrisSnapshots = (): readonly TowerDebris[] =>
    debrisEntries.map((entry) => {
      const fadeWindow = 0.45;
      const remain = Math.max(0, entry.maxAgeSec - entry.ageSec);
      const alpha = remain < fadeWindow ? remain / fadeWindow : 1;
      return {
        id: entry.id,
        x: entry.x,
        y: entry.y,
        width: entry.width,
        height: entry.height,
        angle: entry.angle,
        vx: entry.vx,
        vy: entry.vy,
        kind: entry.kind,
        alpha,
      };
    });

  return {
    start(): void {
      if (destroyed) return;
      resetInternal();
      status = "running";
    },

    pause(): void {
      if (status === "running") status = "paused";
    },

    resume(): void {
      if (status === "paused") status = "running";
    },

    reset(): void {
      if (destroyed) return;
      resetInternal();
      status = "idle";
    },

    setCraneXForTest(x: number): void {
      craneX = x;
    },

    drop(): boolean {
      if (
        destroyed ||
        status !== "running" ||
        !hasSwingingBlock ||
        falling !== null
      ) {
        return false;
      }
      const top = getTopBlock();
      const dx = Math.abs(craneX - top.x);
      const maxOverlapDist = (top.width + currentBlockWidth) * 0.48;
      const willLand = dx <= maxOverlapDist;
      const isPerfect = willLand && dx <= PERFECT_THRESHOLD_PX;
      const startTopY = getCraneY() + 34;
      const startCenterY = startTopY + BLOCK_HEIGHT / 2;
      const missSide: -1 | 1 = craneX < top.x ? -1 : 1;
      const initialAngle = willLand ? 0 : missSide * 0.16;

      hasSwingingBlock = false;
      fallingDropX = craneX;
      fallingHitTower = false;
      fallingHitPedestal = false;
      fallingAgeSec = 0;

      const bodyId = world.addRect({
        x: craneX,
        y: startCenterY,
        width: currentBlockWidth,
        height: BLOCK_HEIGHT,
        angle: initialAngle,
        label: "falling-block",
        restitution: willLand ? 0.12 : 0.42,
        friction: 0.32,
        frictionAir: 0.002,
        density: 0.0016,
      });
      const initVx = willLand ? 0 : missSide * 84;
      world.setVelocity(
        bodyId,
        initVx * VELOCITY_SCALE,
        INITIAL_DROP_VY * VELOCITY_SCALE,
      );
      fallingBodyId = bodyId;

      falling = {
        x: craneX,
        y: startTopY,
        vy: INITIAL_DROP_VY,
        angle: initialAngle,
        width: currentBlockWidth,
        height: BLOCK_HEIGHT,
        targetY: top.y - BLOCK_HEIGHT,
        willLand,
        isPerfect,
      };
      return true;
    },

    step(dtMs: number): readonly TowerStackEvent[] {
      if (destroyed || status !== "running") return [];
      const dt = Math.max(0, Math.min(50, dtMs)) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);

      // Smooth camera follow
      cameraY += (targetCameraY - cameraY) * Math.min(1, dt * 7);

      // Swing crane
      const speedFactor =
        1 + Math.min(0.45, Math.floor(blocks.length / 4) * 0.08);
      craneX += craneDir * swingSpeed * speedFactor * dt;
      if (craneX >= swingMaxX) {
        craneX = swingMaxX;
        craneDir = -1;
      } else if (craneX <= swingMinX) {
        craneX = swingMinX;
        craneDir = 1;
      }

      const events: TowerStackEvent[] = [];

      // Update rings & popups
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i]!;
        ring.ageSec += dt;
        if (ring.ageSec >= ring.maxAgeSec) rings.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const pop = popups[i]!;
        pop.ageSec += dt;
        if (pop.ageSec >= pop.maxAgeSec) popups.splice(i, 1);
      }

      // Step Matter.js physics world in fixed <=16.67ms slices
      const substeps = dt > 1 / 60 ? 2 : 1;
      const subDt = dt / substeps;

      for (let s = 0; s < substeps; s += 1) {
        world.step(subDt);

        if (falling !== null && fallingBodyId !== null) {
          fallingAgeSec += subDt;
          const snap = world.getBody(fallingBodyId);
          if (snap) {
            falling.x = snap.x;
            falling.y = snap.y - falling.height / 2;
            falling.vy = snap.vy / VELOCITY_SCALE;
            falling.angle = snap.angle;
          }

          if (
            falling.willLand &&
            (fallingHitTower || falling.y >= falling.targetY - 1)
          ) {
            const top = getTopBlock();
            const landedTargetY = falling.targetY;
            const landedWidth = falling.width;
            const landedPerfect = falling.isPerfect;
            const dropCenterX = fallingDropX;

            world.removeBody(fallingBodyId);
            fallingBodyId = null;

            let landX = top.x;
            let finalWidth = landedWidth;

            if (!landedPerfect) {
              const topLeft = top.x - top.width / 2;
              const topRight = top.x + top.width / 2;
              const fallLeft = dropCenterX - landedWidth / 2;
              const fallRight = dropCenterX + landedWidth / 2;
              const overlapLeft = Math.max(topLeft, fallLeft);
              const overlapRight = Math.min(topRight, fallRight);
              const overlapW = Math.max(12, overlapRight - overlapLeft);
              landX = (overlapLeft + overlapRight) / 2;
              finalWidth = overlapW;

              if (fallRight > topRight + 2) {
                const overhangW = fallRight - topRight;
                spawnOverhangDebris(
                  topRight + overhangW / 2,
                  landedTargetY,
                  overhangW,
                  1,
                );
              }
              if (fallLeft < topLeft - 2) {
                const overhangW = topLeft - fallLeft;
                spawnOverhangDebris(
                  fallLeft + overhangW / 2,
                  landedTargetY,
                  overhangW,
                  -1,
                );
              }

              currentBlockWidth = Math.max(
                MIN_BLOCK_WIDTH,
                Math.round(finalWidth),
              );
            }

            const newBlock: TowerBlock = {
              id: nextId++,
              x: landX,
              y: landedTargetY,
              width: finalWidth,
              height: BLOCK_HEIGHT,
              perfect: landedPerfect,
            };
            blocks.push(newBlock);
            addTowerBlockCollider(newBlock);
            stackedCount += 1;

            let pts = stackPoints;
            if (landedPerfect) {
              perfectCount += 1;
              combo += 1;
              if (combo > maxCombo) maxCombo = combo;
              pts = perfectPoints + (combo >= 2 ? STREAK_BONUS : 0);
              rings.push({
                x: landX,
                y: newBlock.y + BLOCK_HEIGHT / 2,
                ageSec: 0,
                maxAgeSec: 0.65,
              });
              popups.push({
                x: landX,
                y: newBlock.y - 16,
                text: combo >= 2 ? `完美连击 +${pts}` : `完美 +${pts}`,
                color: "#FDE047",
                ageSec: 0,
                maxAgeSec: 0.85,
              });
            } else {
              combo = 0;
              popups.push({
                x: landX,
                y: newBlock.y - 16,
                text: `+${pts}`,
                color: "#FFFFFF",
                ageSec: 0,
                maxAgeSec: 0.65,
              });
            }

            const prev = score;
            score = Math.min(MAX_SCORE, score + pts);
            const appliedDelta = score - prev;

            if (blocks.length > 4) {
              targetCameraY = (blocks.length - 4) * BLOCK_HEIGHT;
            }

            events.push({
              kind: "stacked",
              perfect: landedPerfect,
              points: pts,
              appliedDelta,
              score,
              combo,
              floor: blocks.length - 1,
              x: landX,
              y: newBlock.y,
            });

            falling = null;
            hasSwingingBlock = true;
          } else if (
            !falling.willLand &&
            (falling.y > getTopBlock().y + 160 ||
              fallingHitPedestal ||
              fallingAgeSec >= 0.85)
          ) {
            const top = getTopBlock();
            const missX = Math.max(
              120,
              Math.min(logicalWidth - 120, falling.x),
            );
            const missY = top.y - 80;

            // Transfer the live Matter.js falling body into tumbling debris
            trimOldestDebrisIfNeeded();
            const bodySnap = world.getBody(fallingBodyId);
            debrisEntries.push({
              id: nextId++,
              bodyId: fallingBodyId,
              width: falling.width,
              height: falling.height,
              kind: "missed",
              ageSec: 0,
              maxAgeSec: DEBRIS_MAX_AGE_SEC,
              x: bodySnap?.x ?? falling.x,
              y: bodySnap?.y ?? falling.y + falling.height / 2,
              angle: bodySnap?.angle ?? falling.angle,
              vx: (bodySnap?.vx ?? 0) / VELOCITY_SCALE,
              vy: (bodySnap?.vy ?? 0) / VELOCITY_SCALE,
            });
            fallingBodyId = null;

            misses += 1;
            combo = 0;
            shakeSec = 0.28;
            const prev = score;
            score = Math.max(0, score - MISS_PENALTY);
            const appliedDelta = score - prev;
            popups.push({
              x: missX,
              y: missY,
              text: `偏离 -${MISS_PENALTY}`,
              color: "#FCA5A5",
              ageSec: 0,
              maxAgeSec: 0.72,
            });
            events.push({
              kind: "missed",
              penalty: MISS_PENALTY,
              appliedDelta,
              score,
              x: missX,
              y: falling.y,
            });
            falling = null;
            hasSwingingBlock = true;
          }
        }
      }

      // Sync & prune tumbling Matter.js debris bodies
      for (let i = debrisEntries.length - 1; i >= 0; i -= 1) {
        const entry = debrisEntries[i]!;
        entry.ageSec += dt;
        const snap = world.getBody(entry.bodyId);
        if (
          !snap ||
          entry.ageSec >= entry.maxAgeSec ||
          snap.y > BASE_Y + 460
        ) {
          world.removeBody(entry.bodyId);
          debrisEntries.splice(i, 1);
          continue;
        }
        entry.x = snap.x;
        entry.y = snap.y;
        entry.angle = snap.angle;
        entry.vx = snap.vx / VELOCITY_SCALE;
        entry.vy = snap.vy / VELOCITY_SCALE;
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        events.push({
          kind: "finish",
          score,
          durationMs,
          metrics: {
            floor: blocks.length - 1,
            stackedCount,
            perfectCount,
            misses,
            maxCombo,
          },
        });
      }

      return events;
    },

    getSnapshot(): TowerStackSnapshot {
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
        floor: Math.max(0, blocks.length - 1),
        cameraY,
        craneX,
        craneY: getCraneY(),
        craneDir,
        blockWidth: currentBlockWidth,
        blockHeight: BLOCK_HEIGHT,
        hasSwingingBlock,
        blocks,
        falling,
        debris: buildDebrisSnapshots(),
        rings,
        popups,
        shakeSec,
      };
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      falling = null;
      fallingBodyId = null;
      debrisEntries.length = 0;
      world.destroy();
    },
  };
}
