import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";

export type PinballDropPhase = "idle" | "requesting" | "animating" | "revealed";

export interface PinballPrizeSlot {
  readonly prizeId: string;
  readonly label: string;
  readonly isMiss: boolean;
}

export interface PinballPeg {
  readonly id: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly flashSec: number;
}

export interface PinballPocket {
  readonly index: number;
  readonly prizeId: string;
  readonly label: string;
  readonly isMiss: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PinballWaypoint {
  readonly x: number;
  readonly y: number;
  readonly pegId: number | null;
}

export interface PinballSpark {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly ageSec: number;
  readonly maxAgeSec: number;
  readonly color: string;
}

export interface PinballTrailPoint {
  readonly x: number;
  readonly y: number;
  readonly alpha: number;
}

export interface PinballDropSimConfig {
  readonly prizes: readonly PinballPrizeSlot[];
  readonly dropDurationMs?: number;
  readonly pegRows?: number;
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
}

export interface PinballDropSnapshot {
  readonly phase: PinballDropPhase;
  readonly paused: boolean;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly pegs: readonly PinballPeg[];
  readonly pockets: readonly PinballPocket[];
  readonly waypoints: readonly PinballWaypoint[];
  readonly targetPocketIndex: number;
  readonly activePrizeId: string | null;
  readonly outcome: "win" | "miss" | null;
  readonly ballX: number;
  readonly ballY: number;
  readonly ballAngle: number;
  readonly ballRadius: number;
  readonly progress: number;
  readonly trail: readonly PinballTrailPoint[];
  readonly sparks: readonly PinballSpark[];
  readonly clockSec: number;
}

export type PinballStepEvent =
  | { readonly kind: "peg_hit"; readonly x: number; readonly y: number }
  | { readonly kind: "reveal_complete"; readonly prizeId: string | null };

export interface PinballDropSimulation {
  requestLaunch(): boolean;
  beginDrop(prizeId: string | null, outcome: "win" | "miss"): boolean;
  step(dtMs: number): readonly PinballStepEvent[];
  setPaused(paused: boolean): void;
  reset(): void;
  destroy(): void;
  getSnapshot(): PinballDropSnapshot;
}

const BOARD_LEFT = 86;
const BOARD_RIGHT = 664;
const PEG_TOP_Y = 235;
const PEG_BOTTOM_Y = 715;
const POCKET_TOP_Y = 780;
const POCKET_HEIGHT = 132;
const LAUNCH_X = 375;
const LAUNCH_Y = 138;
const BALL_RADIUS = 22;
const PHYSICS_BALL_RADIUS = 17;
const FIXED_SLICE_MS = 1000 / 60;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildPockets(prizes: readonly PinballPrizeSlot[]): PinballPocket[] {
  const basePrizes: PinballPrizeSlot[] =
    prizes.length > 0
      ? [...prizes]
      : [{ prizeId: "default-miss", label: "谢谢参与", isMiss: true }];
  if (!basePrizes.some((p) => p.isMiss)) {
    basePrizes.push({
      prizeId: "__fallback-miss__",
      label: "谢谢参与",
      isMiss: true,
    });
  }
  const count = basePrizes.length;
  const totalWidth = BOARD_RIGHT - BOARD_LEFT;
  const gap =
    count > 1 && totalWidth / count > 24
      ? Math.min(8, (totalWidth * 0.15) / (count - 1))
      : 0;
  const slotWidth = (totalWidth - gap * (count - 1)) / count;
  return basePrizes.map((prize, index) => ({
    index,
    prizeId: prize.prizeId,
    label: prize.label,
    isMiss: prize.isMiss,
    x: BOARD_LEFT + index * (slotWidth + gap),
    y: POCKET_TOP_Y,
    width: slotWidth,
    height: POCKET_HEIGHT,
  }));
}

function buildPegs(pegRows: number): PinballPeg[] {
  const rows = clamp(Math.round(pegRows), 5, 8);
  const pegs: PinballPeg[] = [];
  let id = 0;
  const spanX = BOARD_RIGHT - BOARD_LEFT - 76;
  const baseLeft = BOARD_LEFT + 38;
  for (let r = 0; r < rows; r += 1) {
    const t = rows > 1 ? r / (rows - 1) : 0;
    const y = PEG_TOP_Y + t * (PEG_BOTTOM_Y - PEG_TOP_Y);
    const cols = r % 2 === 0 ? 6 : 7;
    const rowSpan = r % 2 === 0 ? spanX - 44 : spanX;
    const rowLeft = r % 2 === 0 ? baseLeft + 22 : baseLeft;
    for (let c = 0; c < cols; c += 1) {
      const u = cols > 1 ? c / (cols - 1) : 0.5;
      pegs.push({
        id: id++,
        row: r,
        x: rowLeft + u * rowSpan,
        y,
        radius: 10,
        flashSec: 0,
      });
    }
  }
  return pegs;
}

function resolveTargetPocketIndex(
  pockets: readonly PinballPocket[],
  prizeId: string | null,
  outcome: "win" | "miss",
): number {
  if (outcome === "miss") {
    if (prizeId !== null) {
      const exactMiss = pockets.findIndex(
        (p) => p.prizeId === prizeId && p.isMiss,
      );
      if (exactMiss >= 0) return exactMiss;
    }
    const missIdx = pockets.findIndex((p) => p.isMiss);
    if (missIdx >= 0) return missIdx;
    return -1;
  }
  if (prizeId !== null) {
    const exact = pockets.findIndex((p) => p.prizeId === prizeId);
    if (exact >= 0) return exact;
  }
  return -1;
}

function buildWaypoints(
  pegs: readonly PinballPeg[],
  pegRows: number,
  targetPocket: PinballPocket,
  seed: number,
): PinballWaypoint[] {
  const targetCenterX = targetPocket.x + targetPocket.width * 0.5;
  const waypoints: PinballWaypoint[] = [
    { x: LAUNCH_X, y: LAUNCH_Y, pegId: null },
  ];

  let curX = LAUNCH_X;
  for (let r = 0; r < pegRows; r += 1) {
    const rowPegs = pegs.filter((p) => p.row === r);
    const frac = (r + 1) / (pegRows + 1);
    const sway = ((seed + r * 31) % 2 === 0 ? 1 : -1) * (1 - frac * 0.65) * 42;
    const desiredX = clamp(
      LAUNCH_X + (targetCenterX - LAUNCH_X) * frac + sway,
      BOARD_LEFT + 34,
      BOARD_RIGHT - 34,
    );

    let bestPeg = rowPegs[0]!;
    let bestDist = Infinity;
    for (const peg of rowPegs) {
      const dist = Math.abs(peg.x - desiredX) + Math.abs(peg.x - curX) * 0.25;
      if (dist < bestDist) {
        bestDist = dist;
        bestPeg = peg;
      }
    }

    const side = bestPeg.x <= targetCenterX ? 1 : -1;
    const hitX = clamp(
      bestPeg.x + side * 8,
      BOARD_LEFT + BALL_RADIUS + 8,
      BOARD_RIGHT - BALL_RADIUS - 8,
    );
    const hitY = bestPeg.y - bestPeg.radius - PHYSICS_BALL_RADIUS * 0.55;
    waypoints.push({ x: hitX, y: hitY, pegId: bestPeg.id });
    curX = hitX;
  }

  waypoints.push({
    x: targetCenterX,
    y: targetPocket.y + 42,
    pegId: null,
  });
  return waypoints;
}

export function createPinballDropSimulation(
  config: PinballDropSimConfig,
): PinballDropSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const dropDurationMs = clamp(config.dropDurationMs ?? 2200, 1200, 4500);
  const pegRows = clamp(Math.round(config.pegRows ?? 6), 5, 8);
  const pockets = buildPockets(config.prizes);
  let pegs = buildPegs(pegRows);

  const world: PhysicsWorld2D = createPhysicsWorld2D({
    gravityX: 0,
    gravityY: 1.45,
    gravityScale: 0.0012,
  });

  const pegIdByBodyId = new Map<number, number>();
  const lastPegHitClock = new Map<number, number>();
  const pendingPegHitIds: number[] = [];
  let ballBodyId: number | null = null;
  let destroyed = false;

  // Static board side walls & floor
  const wallT = 36;
  world.addRect({
    x: BOARD_LEFT - wallT / 2,
    y: logicalHeight / 2,
    width: wallT,
    height: logicalHeight,
    label: "board-left",
    isStatic: true,
    restitution: 0.58,
    friction: 0.04,
  });
  world.addRect({
    x: BOARD_RIGHT + wallT / 2,
    y: logicalHeight / 2,
    width: wallT,
    height: logicalHeight,
    label: "board-right",
    isStatic: true,
    restitution: 0.58,
    friction: 0.04,
  });
  world.addRect({
    x: (BOARD_LEFT + BOARD_RIGHT) / 2,
    y: POCKET_TOP_Y + 72 + wallT / 2,
    width: BOARD_RIGHT - BOARD_LEFT + wallT * 2,
    height: wallT,
    label: "pocket-floor",
    isStatic: true,
    restitution: 0.35,
    friction: 0.25,
  });

  // Static Matter.js circular bodies for every peg on the board
  for (const peg of pegs) {
    const bodyId = world.addCircle({
      x: peg.x,
      y: peg.y,
      radius: peg.radius,
      label: `peg-${peg.id}`,
      isStatic: true,
      restitution: 0.62,
      friction: 0.03,
    });
    pegIdByBodyId.set(bodyId, peg.id);
  }

  world.onCollisionStart((pairs) => {
    for (const pair of pairs) {
      if (ballBodyId === null) continue;
      if (pair.bodyAId === ballBodyId) {
        const pegId = pegIdByBodyId.get(pair.bodyBId);
        if (pegId !== undefined) pendingPegHitIds.push(pegId);
      } else if (pair.bodyBId === ballBodyId) {
        const pegId = pegIdByBodyId.get(pair.bodyAId);
        if (pegId !== undefined) pendingPegHitIds.push(pegId);
      }
    }
  });

  let phase: PinballDropPhase = "idle";
  let paused = false;
  let waypoints: PinballWaypoint[] = [];
  let targetPocketIndex = 0;
  let activePrizeId: string | null = null;
  let outcome: "win" | "miss" | null = null;
  let elapsedMs = 0;
  let ballX = LAUNCH_X;
  let ballY = LAUNCH_Y;
  let ballAngle = 0;
  let clockSec = 0;
  let trail: PinballTrailPoint[] = [];
  let sparks: PinballSpark[] = [];
  let dropCount = 0;
  let lastTrailClock = -1;

  const removeBallBody = (): void => {
    if (ballBodyId !== null && !destroyed) {
      world.removeBody(ballBodyId);
      ballBodyId = null;
    }
  };

  const spawnSparks = (
    x: number,
    y: number,
    count: number,
    color: string,
  ): void => {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (clockSec % 1);
      const speed = 75 + (i % 3) * 45;
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        ageSec: 0,
        maxAgeSec: 0.45,
        color,
      });
    }
  };

  const stepSingleSlice = (
    sliceMs: number,
    events: PinballStepEvent[],
  ): void => {
    const dtSec = sliceMs / 1000;
    clockSec += dtSec;

    pegs = pegs.map((peg) =>
      peg.flashSec > 0
        ? { ...peg, flashSec: Math.max(0, peg.flashSec - dtSec) }
        : peg,
    );
    sparks = sparks
      .map((s) => ({
        ...s,
        x: s.x + s.vx * dtSec,
        y: s.y + s.vy * dtSec,
        vy: s.vy + 260 * dtSec,
        ageSec: s.ageSec + dtSec,
      }))
      .filter((s) => s.ageSec < s.maxAgeSec);

    if (phase !== "animating" || waypoints.length < 2 || ballBodyId === null) {
      return;
    }

    elapsedMs += sliceMs;
    const rawProgress = clamp(elapsedMs / dropDurationMs, 0, 1);
    const targetPocket =
      targetPocketIndex >= 0 ? pockets[targetPocketIndex] : undefined;
    const targetCenterX = targetPocket
      ? targetPocket.x + targetPocket.width * 0.5
      : LAUNCH_X;
    const pocketRestY = targetPocket ? targetPocket.y + 42 : POCKET_TOP_Y + 42;

    const totalFrames = Math.max(1, dropDurationMs / FIXED_SLICE_MS);
    const remainingFrames = Math.max(
      1,
      (dropDurationMs - elapsedMs) / FIXED_SLICE_MS,
    );
    const avgVertSpeed = (pocketRestY - LAUNCH_Y) / totalFrames;
    const maxVertSpeed = Math.max(8, avgVertSpeed * 1.8);

    const currentSnap = world.getBody(ballBodyId);
    if (currentSnap) {
      if (rawProgress < 0.8) {
        const pegPhaseFrac = rawProgress / 0.8;
        const segmentCount = waypoints.length - 1;
        const scaled = pegPhaseFrac * segmentCount;
        const segIdx = Math.min(segmentCount - 1, Math.floor(scaled));
        const nextWp = waypoints[Math.min(waypoints.length - 1, segIdx + 1)]!;
        const expectedY =
          LAUNCH_Y + (PEG_BOTTOM_Y + 34 - LAUNCH_Y) * pegPhaseFrac;

        const dx = nextWp.x - currentSnap.x;
        const dy = expectedY - currentSnap.y;
        const targetVx = clamp(dx * 0.11, -6.8, 6.8);
        const nextVx = currentSnap.vx * 0.82 + targetVx * 0.18;
        let nextVy = currentSnap.vy;
        if (dy > 16) {
          nextVy = Math.max(
            nextVy,
            clamp(avgVertSpeed + dy * 0.12, avgVertSpeed, maxVertSpeed),
          );
        } else if (dy < -36) {
          nextVy = Math.min(nextVy, Math.max(1.8, avgVertSpeed * 0.55));
        }
        world.setVelocity(ballBodyId, nextVx, nextVy);
      } else {
        const funnelT = clamp((rawProgress - 0.8) / 0.2, 0, 1);
        const reqVx = (targetCenterX - currentSnap.x) / remainingFrames;
        const reqVy = (pocketRestY - currentSnap.y) / remainingFrames;
        const blend = 0.28 + funnelT * 0.7;
        const maxFunnelSpeed = Math.max(18, maxVertSpeed * 1.6);
        const guidedVx = clamp(
          currentSnap.vx * (1 - blend) + reqVx * blend,
          -maxFunnelSpeed,
          maxFunnelSpeed,
        );
        const guidedVy = clamp(
          currentSnap.vy * (1 - blend) + reqVy * blend,
          -maxFunnelSpeed,
          maxFunnelSpeed,
        );
        world.setVelocity(ballBodyId, guidedVx, guidedVy);
      }
    }

    pendingPegHitIds.length = 0;
    world.step(dtSec);

    if (pendingPegHitIds.length > 0) {
      const hitNow = new Set<number>();
      for (const pegId of pendingPegHitIds) {
        const prevTime = lastPegHitClock.get(pegId) ?? -10;
        if (clockSec - prevTime < 0.16) continue;
        lastPegHitClock.set(pegId, clockSec);
        hitNow.add(pegId);
      }
      if (hitNow.size > 0) {
        pegs = pegs.map((p) =>
          hitNow.has(p.id) ? { ...p, flashSec: 0.35 } : p,
        );
        for (const pegId of hitNow) {
          const hitPeg = pegs.find((p) => p.id === pegId);
          if (hitPeg) {
            spawnSparks(hitPeg.x, hitPeg.y, 7, "#FDE047");
            events.push({ kind: "peg_hit", x: hitPeg.x, y: hitPeg.y });
          }
        }
      }
      pendingPegHitIds.length = 0;
    }

    const afterSnap = world.getBody(ballBodyId);
    if (afterSnap) {
      ballX = clamp(afterSnap.x, BOARD_LEFT + BALL_RADIUS * 0.6, BOARD_RIGHT - BALL_RADIUS * 0.6);
      ballY = clamp(afterSnap.y, LAUNCH_Y - 12, pocketRestY + 12);
      ballAngle = afterSnap.angle;
    }

    if (clockSec - lastTrailClock >= 0.025) {
      lastTrailClock = clockSec;
      trail = [
        ...trail
          .map((pt) => ({ ...pt, alpha: Math.max(0, pt.alpha - 0.1) }))
          .filter((pt) => pt.alpha > 0.05),
        { x: ballX, y: ballY, alpha: 0.92 },
      ].slice(-18);
    }

    if (rawProgress >= 1) {
      ballX = targetCenterX;
      ballY = pocketRestY;
      removeBallBody();
      phase = "revealed";
      spawnSparks(
        ballX,
        ballY,
        16,
        outcome === "win" ? "#FACC15" : "#C4B5FD",
      );
      events.push({ kind: "reveal_complete", prizeId: activePrizeId });
    }
  };

  return {
    requestLaunch(): boolean {
      if (paused || destroyed) return false;
      if (phase !== "idle" && phase !== "revealed") return false;
      removeBallBody();
      phase = "requesting";
      ballX = LAUNCH_X;
      ballY = LAUNCH_Y;
      ballAngle = 0;
      trail = [];
      return true;
    },

    beginDrop(prizeId: string | null, nextOutcome: "win" | "miss"): boolean {
      if (phase === "animating" || destroyed) return false;
      dropCount += 1;
      targetPocketIndex = resolveTargetPocketIndex(
        pockets,
        prizeId,
        nextOutcome,
      );
      const targetPocket: PinballPocket =
        targetPocketIndex >= 0
          ? pockets[targetPocketIndex]!
          : {
              index: -1,
              prizeId: prizeId ?? "__unmapped__",
              label: "",
              isMiss: nextOutcome === "miss",
              x: LAUNCH_X - 40,
              y: POCKET_TOP_Y,
              width: 80,
              height: POCKET_HEIGHT,
            };
      const seed = hashString(prizeId ?? `miss-${dropCount}`) + dropCount * 17;
      waypoints = buildWaypoints(pegs, pegRows, targetPocket, seed);
      activePrizeId = prizeId;
      outcome = nextOutcome;
      elapsedMs = 0;
      lastTrailClock = -1;
      lastPegHitClock.clear();
      pendingPegHitIds.length = 0;
      ballX = LAUNCH_X;
      ballY = LAUNCH_Y;
      ballAngle = 0;
      trail = [{ x: ballX, y: ballY, alpha: 1 }];

      removeBallBody();
      ballBodyId = world.addCircle({
        x: LAUNCH_X,
        y: LAUNCH_Y,
        radius: PHYSICS_BALL_RADIUS,
        label: "pinball",
        restitution: 0.62,
        friction: 0.02,
        frictionAir: 0.006,
        density: 0.002,
      });
      const firstWp = waypoints[1];
      const launchDir = firstWp && firstWp.x >= LAUNCH_X ? 1 : -1;
      world.setVelocity(ballBodyId, launchDir * 1.4, 2.6);

      phase = "animating";
      return true;
    },

    step(dtMs: number): readonly PinballStepEvent[] {
      const safeDtMs = Math.max(0, dtMs);
      if (paused || destroyed || safeDtMs === 0) return [];

      const events: PinballStepEvent[] = [];
      let remaining = safeDtMs;
      while (remaining > 0.001) {
        const slice = Math.min(FIXED_SLICE_MS, remaining);
        stepSingleSlice(slice, events);
        remaining -= slice;
      }
      return events;
    },

    setPaused(nextPaused: boolean): void {
      paused = nextPaused;
    },

    reset(): void {
      removeBallBody();
      phase = "idle";
      paused = false;
      waypoints = [];
      activePrizeId = null;
      outcome = null;
      elapsedMs = 0;
      ballX = LAUNCH_X;
      ballY = LAUNCH_Y;
      ballAngle = 0;
      trail = [];
      sparks = [];
      lastPegHitClock.clear();
      pendingPegHitIds.length = 0;
      pegs = pegs.map((p) => (p.flashSec > 0 ? { ...p, flashSec: 0 } : p));
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      ballBodyId = null;
      world.destroy();
    },

    getSnapshot(): PinballDropSnapshot {
      return {
        phase,
        paused,
        logicalWidth,
        logicalHeight,
        pegs,
        pockets,
        waypoints,
        targetPocketIndex,
        activePrizeId,
        outcome,
        ballX,
        ballY,
        ballAngle,
        ballRadius: BALL_RADIUS,
        progress:
          phase === "animating"
            ? clamp(elapsedMs / dropDurationMs, 0, 1)
            : phase === "revealed"
              ? 1
              : 0,
        trail,
        sparks,
        clockSec,
      };
    },
  };
}
