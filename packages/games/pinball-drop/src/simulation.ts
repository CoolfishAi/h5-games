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
  const safePrizes: readonly PinballPrizeSlot[] =
    prizes.length > 0
      ? prizes.slice(0, 6)
      : [{ prizeId: "default-miss", label: "谢谢参与", isMiss: true }];
  const count = safePrizes.length;
  const totalWidth = BOARD_RIGHT - BOARD_LEFT;
  const gap = 8;
  const slotWidth = (totalWidth - gap * (count - 1)) / count;
  return safePrizes.map((prize, index) => ({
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
  if (prizeId !== null) {
    const exact = pockets.findIndex((p) => p.prizeId === prizeId);
    if (exact >= 0) return exact;
  }
  if (outcome === "miss") {
    const missIdx = pockets.findIndex((p) => p.isMiss);
    if (missIdx >= 0) return missIdx;
  }
  return 0;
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
      bestPeg.x + side * 16,
      BOARD_LEFT + BALL_RADIUS + 8,
      BOARD_RIGHT - BALL_RADIUS - 8,
    );
    const hitY = bestPeg.y - bestPeg.radius - BALL_RADIUS * 0.55;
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

  let phase: PinballDropPhase = "idle";
  let paused = false;
  let waypoints: PinballWaypoint[] = [];
  let targetPocketIndex = 0;
  let activePrizeId: string | null = null;
  let outcome: "win" | "miss" | null = null;
  let elapsedMs = 0;
  let lastSegmentIndex = -1;
  let ballX = LAUNCH_X;
  let ballY = LAUNCH_Y;
  let clockSec = 0;
  let trail: PinballTrailPoint[] = [];
  let sparks: PinballSpark[] = [];
  let dropCount = 0;

  const spawnSparks = (x: number, y: number, count: number, color: string): void => {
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

  return {
    requestLaunch(): boolean {
      if (paused) return false;
      if (phase !== "idle" && phase !== "revealed") return false;
      phase = "requesting";
      ballX = LAUNCH_X;
      ballY = LAUNCH_Y;
      trail = [];
      return true;
    },

    beginDrop(prizeId: string | null, nextOutcome: "win" | "miss"): boolean {
      if (phase === "animating") return false;
      dropCount += 1;
      targetPocketIndex = resolveTargetPocketIndex(pockets, prizeId, nextOutcome);
      const targetPocket = pockets[targetPocketIndex]!;
      waypoints = buildWaypoints(
        pegs,
        pegRows,
        targetPocket,
        hashString(prizeId ?? `miss-${dropCount}`) + dropCount * 17,
      );
      activePrizeId = prizeId;
      outcome = nextOutcome;
      elapsedMs = 0;
      lastSegmentIndex = 0;
      ballX = LAUNCH_X;
      ballY = LAUNCH_Y;
      trail = [{ x: ballX, y: ballY, alpha: 1 }];
      phase = "animating";
      return true;
    },

    step(dtMs: number): readonly PinballStepEvent[] {
      const safeDtMs = Math.max(0, dtMs);
      const dtSec = safeDtMs / 1000;
      if (paused) return [];

      clockSec += dtSec;

      // Decay peg flash timers and sparks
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

      if (phase !== "animating" || waypoints.length < 2) {
        return [];
      }

      const events: PinballStepEvent[] = [];
      elapsedMs += safeDtMs;
      const rawProgress = clamp(elapsedMs / dropDurationMs, 0, 1);
      const segmentCount = waypoints.length - 1;
      const scaled = rawProgress * segmentCount;
      const segIdx = Math.min(segmentCount - 1, Math.floor(scaled));
      const localT = clamp(scaled - segIdx, 0, 1);

      if (segIdx > lastSegmentIndex) {
        for (let i = lastSegmentIndex + 1; i <= segIdx; i += 1) {
          const hitWp = waypoints[i];
          if (hitWp && hitWp.pegId !== null) {
            const hitPegId = hitWp.pegId;
            pegs = pegs.map((p) =>
              p.id === hitPegId ? { ...p, flashSec: 0.35 } : p,
            );
            spawnSparks(hitWp.x, hitWp.y, 7, "#FDE047");
            events.push({ kind: "peg_hit", x: hitWp.x, y: hitWp.y });
          }
        }
        lastSegmentIndex = segIdx;
      }

      const from = waypoints[segIdx]!;
      const to = waypoints[segIdx + 1]!;
      const arcLift = Math.sin(localT * Math.PI) * (segIdx === segmentCount - 1 ? 18 : 34);
      const easedY = localT * localT * 0.45 + localT * 0.55;
      ballX = from.x + (to.x - from.x) * localT;
      ballY = from.y + (to.y - from.y) * easedY - arcLift;

      trail = [
        ...trail
          .map((pt) => ({ ...pt, alpha: Math.max(0, pt.alpha - dtSec * 3.2) }))
          .filter((pt) => pt.alpha > 0.05),
        { x: ballX, y: ballY, alpha: 0.92 },
      ].slice(-18);

      if (rawProgress >= 1) {
        const finalWp = waypoints[waypoints.length - 1]!;
        ballX = finalWp.x;
        ballY = finalWp.y;
        phase = "revealed";
        spawnSparks(ballX, ballY, 16, outcome === "win" ? "#FACC15" : "#C4B5FD");
        events.push({ kind: "reveal_complete", prizeId: activePrizeId });
      }

      return events;
    },

    setPaused(nextPaused: boolean): void {
      paused = nextPaused;
    },

    reset(): void {
      phase = "idle";
      paused = false;
      waypoints = [];
      activePrizeId = null;
      outcome = null;
      elapsedMs = 0;
      lastSegmentIndex = -1;
      ballX = LAUNCH_X;
      ballY = LAUNCH_Y;
      trail = [];
      sparks = [];
      pegs = pegs.map((p) => (p.flashSec > 0 ? { ...p, flashSec: 0 } : p));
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
