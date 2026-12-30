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
  readonly width: number;
  readonly height: number;
  readonly targetY: number;
  readonly willLand: boolean;
  readonly isPerfect: boolean;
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
    }
  | {
      readonly kind: "missed";
      readonly penalty: number;
      readonly appliedDelta: number;
      readonly score: number;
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
}

const MAX_SCORE = 2000;
const MISS_PENALTY = 5;
const PERFECT_THRESHOLD_PX = 16;
const STREAK_BONUS = 5;
const DROP_GRAVITY = 2100;

export function createTowerStackSimulation(
  config: TowerStackConfig = {},
): TowerStackSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 30);
  const stackPoints = config.stackPoints ?? 15;
  const perfectPoints = config.perfectPoints ?? 30;
  const swingSpeed = config.swingSpeed ?? 210;

  const blockWidth = 176;
  const blockHeight = 68;
  const baseY = 856;
  const swingMinX = 140;
  const swingMaxX = logicalWidth - 140;

  let status: TowerStackStatus = "idle";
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
  let hasSwingingBlock = true;
  let falling: FallingBlock | null = null;
  let shakeSec = 0;
  let nextId = 1;

  const blocks: TowerBlock[] = [];
  const rings: GlowRing[] = [];
  const popups: StackScorePopup[] = [];

  const getTopBlock = (): TowerBlock => blocks[blocks.length - 1]!;
  const getCraneY = (): number => getTopBlock().y - 255;

  const seedBaseBlock = (): void => {
    blocks.length = 0;
    blocks.push({
      id: nextId++,
      x: logicalWidth / 2,
      y: baseY,
      width: blockWidth + 16,
      height: blockHeight,
      perfect: false,
    });
  };

  const resetInternal = (): void => {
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
    hasSwingingBlock = true;
    falling = null;
    shakeSec = 0;
    rings.length = 0;
    popups.length = 0;
    seedBaseBlock();
  };

  resetInternal();

  return {
    start(): void {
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
      resetInternal();
      status = "idle";
    },

    setCraneXForTest(x: number): void {
      craneX = x;
    },

    drop(): boolean {
      if (status !== "running" || !hasSwingingBlock || falling !== null) {
        return false;
      }
      const top = getTopBlock();
      const dx = Math.abs(craneX - top.x);
      const maxOverlapDist = (top.width + blockWidth) * 0.48;
      const willLand = dx <= maxOverlapDist;
      const isPerfect = willLand && dx <= PERFECT_THRESHOLD_PX;

      hasSwingingBlock = false;
      falling = {
        x: craneX,
        y: getCraneY() + 34,
        vy: 180,
        width: blockWidth,
        height: blockHeight,
        targetY: top.y - blockHeight,
        willLand,
        isPerfect,
      };
      return true;
    },

    step(dtMs: number): readonly TowerStackEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, Math.min(50, dtMs)) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);

      // Smooth camera follow
      cameraY += (targetCameraY - cameraY) * Math.min(1, dt * 7);

      // Swing crane
      const speedFactor = 1 + Math.min(0.45, Math.floor(blocks.length / 4) * 0.08);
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

      // Update falling block
      if (falling !== null) {
        falling.vy += DROP_GRAVITY * dt;
        falling.y += falling.vy * dt;

        if (falling.willLand && falling.y >= falling.targetY) {
          const top = getTopBlock();
          const landX = falling.isPerfect ? top.x : falling.x;
          const newBlock: TowerBlock = {
            id: nextId++,
            x: landX,
            y: falling.targetY,
            width: blockWidth,
            height: blockHeight,
            perfect: falling.isPerfect,
          };
          blocks.push(newBlock);
          stackedCount += 1;

          let pts = stackPoints;
          if (falling.isPerfect) {
            perfectCount += 1;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            pts = perfectPoints + (combo >= 2 ? STREAK_BONUS : 0);
            rings.push({
              x: landX,
              y: newBlock.y + blockHeight / 2,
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
            targetCameraY = (blocks.length - 4) * blockHeight;
          }

          events.push({
            kind: "stacked",
            perfect: falling.isPerfect,
            points: pts,
            appliedDelta,
            score,
            combo,
            floor: blocks.length - 1,
          });

          falling = null;
          hasSwingingBlock = true;
        } else if (!falling.willLand && falling.y > getTopBlock().y + 160) {
          misses += 1;
          combo = 0;
          shakeSec = 0.28;
          const prev = score;
          score = Math.max(0, score - MISS_PENALTY);
          const appliedDelta = score - prev;
          popups.push({
            x: Math.max(120, Math.min(logicalWidth - 120, falling.x)),
            y: getTopBlock().y - 80,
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
          });
          falling = null;
          hasSwingingBlock = true;
        }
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
        blockWidth,
        blockHeight,
        hasSwingingBlock,
        blocks,
        falling,
        rings,
        popups,
        shakeSec,
      };
    },
  };
}
