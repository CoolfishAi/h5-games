export type ArcheryTargetStatus = "idle" | "running" | "paused" | "finished";
export type ArrowPhase = "nocked" | "flying" | "stuck" | "reloading";
export type HitRing = "bullseye" | "inner" | "outer";

export interface StuckArrow {
  readonly offsetX: number;
  readonly offsetY: number;
  ageSec: number;
}

export interface ArcheryTrailPoint {
  readonly x: number;
  readonly y: number;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface ArcheryPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type ArcheryTargetEvent =
  | {
      readonly kind: "hit";
      readonly ring: HitRing;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly x: number;
      readonly y: number;
    }
  | { readonly kind: "miss"; readonly x: number; readonly y: number }
  | {
      readonly kind: "finish";
      readonly score: number;
      readonly durationMs: number;
      readonly metrics: Readonly<Record<string, number>>;
    };

export interface ArcheryTargetConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly bullseyePoints?: number;
  readonly innerPoints?: number;
  readonly outerPoints?: number;
  readonly targetSpeed?: number;
}

export interface ArcheryTargetSnapshot {
  readonly status: ArcheryTargetStatus;
  readonly arrowPhase: ArrowPhase;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetRadius: number;
  readonly arrowX: number;
  readonly arrowY: number;
  readonly arrowTrail: readonly ArcheryTrailPoint[];
  readonly shakeSec: number;
  readonly hitRippleSec: number;
  readonly hitRippleMaxSec: number;
  readonly hitRippleX: number;
  readonly hitRippleY: number;
  readonly hitRippleColor: string;
  readonly stuckArrows: readonly StuckArrow[];
  readonly popups: readonly ArcheryPopup[];
}

export interface ArcheryTargetSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  fireArrow(): boolean;
  setTargetPositionForTest(x: number): void;
  step(dtMs: number): readonly ArcheryTargetEvent[];
  getSnapshot(): ArcheryTargetSnapshot;
}

const MAX_SCORE = 2000;
const BOW_X = 375;
const BOW_Y = 820;
const TARGET_Y = 330;
const TARGET_RADIUS = 104;
const FLIGHT_SEC = 0.16;
const RELOAD_SEC = 0.18;
const TRAIL_MAX_AGE_SEC = 0.24;

export function createArcheryTargetSimulation(
  config: ArcheryTargetConfig,
): ArcheryTargetSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const bullseyePoints = config.bullseyePoints ?? 30;
  const innerPoints = config.innerPoints ?? 20;
  const outerPoints = config.outerPoints ?? 10;
  const baseSpeed = config.targetSpeed ?? 180;

  let status: ArcheryTargetStatus = "idle";
  let arrowPhase: ArrowPhase = "nocked";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let bullseyeHits = 0;
  let totalHits = 0;
  let misses = 0;

  let targetX = BOW_X;
  let targetDir = 1;
  let arrowY = BOW_Y;
  let flightSec = 0;
  let reloadSec = 0;
  let shakeSec = 0;
  let hitRippleSec = 0;
  let hitRippleMaxSec = 0.42;
  let hitRippleOffsetX = 0;
  let hitRippleOffsetY = 0;
  let hitRippleColor = "#FACC15";

  const arrowTrail: ArcheryTrailPoint[] = [];
  const stuckArrows: StuckArrow[] = [];
  const popups: ArcheryPopup[] = [];

  const pushTrailSample = (x: number, y: number): void => {
    arrowTrail.push({ x, y, ageSec: 0, maxAgeSec: TRAIL_MAX_AGE_SEC });
    if (arrowTrail.length > 14) {
      arrowTrail.shift();
    }
  };

  const resetAll = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    bullseyeHits = 0;
    totalHits = 0;
    misses = 0;
    targetX = BOW_X;
    targetDir = 1;
    arrowPhase = "nocked";
    arrowY = BOW_Y;
    flightSec = 0;
    reloadSec = 0;
    shakeSec = 0;
    hitRippleSec = 0;
    hitRippleMaxSec = 0.42;
    hitRippleOffsetX = 0;
    hitRippleOffsetY = 0;
    hitRippleColor = "#FACC15";
    arrowTrail.length = 0;
    stuckArrows.length = 0;
    popups.length = 0;
  };

  return {
    start(): void {
      resetAll();
      status = "running";
    },
    pause(): void {
      if (status === "running") status = "paused";
    },
    resume(): void {
      if (status === "paused") status = "running";
    },
    reset(): void {
      resetAll();
      status = "idle";
    },
    fireArrow(): boolean {
      if (status !== "running" || arrowPhase !== "nocked") return false;
      arrowPhase = "flying";
      arrowY = BOW_Y;
      flightSec = 0;
      arrowTrail.length = 0;
      pushTrailSample(BOW_X, BOW_Y);
      return true;
    },
    setTargetPositionForTest(x: number): void {
      targetX = x;
      targetDir = 1;
    },
    step(dtMs: number): readonly ArcheryTargetEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);
      hitRippleSec = Math.max(0, hitRippleSec - dt);

      const speedBoost = 1 + Math.min(0.45, combo * 0.05);
      const speed = baseSpeed * speedBoost;

      const minX = 152;
      const maxX = logicalWidth - 152;
      const moveTarget = (stepSec: number): void => {
        targetX += targetDir * speed * stepSec;
        if (targetX >= maxX) {
          targetX = maxX;
          targetDir = -1;
        } else if (targetX <= minX) {
          targetX = minX;
          targetDir = 1;
        }
      };

      for (let i = arrowTrail.length - 1; i >= 0; i -= 1) {
        const pt = arrowTrail[i]!;
        pt.ageSec += dt;
        if (pt.ageSec >= pt.maxAgeSec) arrowTrail.splice(i, 1);
      }

      for (let i = stuckArrows.length - 1; i >= 0; i -= 1) {
        const s = stuckArrows[i]!;
        s.ageSec += dt;
        if (s.ageSec >= 2.2) stuckArrows.splice(i, 1);
      }

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      const events: ArcheryTargetEvent[] = [];

      if (arrowPhase === "flying") {
        const remainToImpact = Math.max(0, FLIGHT_SEC - flightSec);
        if (dt >= remainToImpact) {
          const midY = (arrowY + TARGET_Y) * 0.5;
          pushTrailSample(BOW_X, midY);
          pushTrailSample(BOW_X, TARGET_Y);
          moveTarget(remainToImpact);
          const overflow = dt - remainToImpact;
          arrowY = TARGET_Y;
          const offsetX = BOW_X - targetX;
          const absDx = Math.abs(offsetX);

          if (absDx <= 30) {
            bullseyeHits += 1;
            totalHits += 1;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            const bonus = combo >= 2 ? 5 : 0;
            const rawGain = bullseyePoints + bonus;
            const prev = score;
            score = Math.min(MAX_SCORE, score + rawGain);
            const appliedDelta = score - prev;
            shakeSec = combo >= 3 ? 0.24 : 0.16;
            hitRippleSec = 0.42;
            hitRippleMaxSec = 0.42;
            hitRippleOffsetX = offsetX;
            hitRippleOffsetY = 0;
            hitRippleColor = "#FACC15";
            stuckArrows.push({ offsetX, offsetY: 0, ageSec: 0 });
            popups.push({
              x: BOW_X,
              y: TARGET_Y - 68,
              text: `+${rawGain} 靶心!`,
              color: "#FDE047",
              ageSec: 0,
              maxAgeSec: 0.9,
            });
            if (combo >= 2) {
              popups.push({
                x: BOW_X + 20,
                y: TARGET_Y - 114,
                text: `x${combo} 连击`,
                color: "#FB923C",
                ageSec: 0,
                maxAgeSec: 0.85,
              });
            }
            events.push({
              kind: "hit",
              ring: "bullseye",
              points: rawGain,
              appliedDelta,
              score,
              combo,
              x: BOW_X,
              y: TARGET_Y,
            });
          } else if (absDx <= 64) {
            totalHits += 1;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            const prev = score;
            score = Math.min(MAX_SCORE, score + innerPoints);
            const appliedDelta = score - prev;
            if (combo >= 3) {
              shakeSec = Math.max(shakeSec, 0.12);
            }
            hitRippleSec = 0.34;
            hitRippleMaxSec = 0.34;
            hitRippleOffsetX = offsetX;
            hitRippleOffsetY = 4;
            hitRippleColor = "#FFFFFF";
            stuckArrows.push({ offsetX, offsetY: 4, ageSec: 0 });
            popups.push({
              x: BOW_X,
              y: TARGET_Y - 60,
              text: `+${innerPoints} 8环`,
              color: "#FFFFFF",
              ageSec: 0,
              maxAgeSec: 0.82,
            });
            if (combo >= 3) {
              popups.push({
                x: BOW_X + 20,
                y: TARGET_Y - 104,
                text: `x${combo} 连击`,
                color: "#FDE047",
                ageSec: 0,
                maxAgeSec: 0.8,
              });
            }
            events.push({
              kind: "hit",
              ring: "inner",
              points: innerPoints,
              appliedDelta,
              score,
              combo,
              x: BOW_X,
              y: TARGET_Y + 4,
            });
          } else if (absDx <= TARGET_RADIUS) {
            totalHits += 1;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            const prev = score;
            score = Math.min(MAX_SCORE, score + outerPoints);
            const appliedDelta = score - prev;
            if (combo >= 3) {
              shakeSec = Math.max(shakeSec, 0.1);
            }
            hitRippleSec = 0.28;
            hitRippleMaxSec = 0.28;
            hitRippleOffsetX = offsetX;
            hitRippleOffsetY = 8;
            hitRippleColor = "#38BDF8";
            stuckArrows.push({ offsetX, offsetY: 8, ageSec: 0 });
            popups.push({
              x: BOW_X,
              y: TARGET_Y - 54,
              text: `+${outerPoints} 5环`,
              color: "#BAE6FD",
              ageSec: 0,
              maxAgeSec: 0.78,
            });
            if (combo >= 3) {
              popups.push({
                x: BOW_X + 20,
                y: TARGET_Y - 98,
                text: `x${combo} 连击`,
                color: "#FDE047",
                ageSec: 0,
                maxAgeSec: 0.78,
              });
            }
            events.push({
              kind: "hit",
              ring: "outer",
              points: outerPoints,
              appliedDelta,
              score,
              combo,
              x: BOW_X,
              y: TARGET_Y + 8,
            });
          } else {
            misses += 1;
            combo = 0;
            popups.push({
              x: BOW_X,
              y: TARGET_Y - 40,
              text: "脱靶啦!",
              color: "#FCA5A5",
              ageSec: 0,
              maxAgeSec: 0.7,
            });
            events.push({ kind: "miss", x: BOW_X, y: TARGET_Y });
          }

          arrowPhase = "reloading";
          reloadSec = overflow;
          moveTarget(overflow);
          if (reloadSec >= RELOAD_SEC) {
            arrowPhase = "nocked";
            arrowY = BOW_Y;
            reloadSec = 0;
          }
        } else {
          moveTarget(dt);
          flightSec += dt;
          const u = Math.min(1, flightSec / FLIGHT_SEC);
          arrowY = BOW_Y + (TARGET_Y - BOW_Y) * u;
          pushTrailSample(BOW_X, arrowY);
        }
      } else {
        moveTarget(dt);
        if (arrowPhase === "reloading") {
          reloadSec += dt;
          if (reloadSec >= RELOAD_SEC) {
            arrowPhase = "nocked";
            arrowY = BOW_Y;
            reloadSec = 0;
          }
        }
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        events.push({
          kind: "finish",
          score,
          durationMs,
          metrics: { bullseyeHits, totalHits, misses, maxCombo },
        });
      }

      return events;
    },
    getSnapshot(): ArcheryTargetSnapshot {
      return {
        status,
        arrowPhase,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs: Math.max(0, Math.round((durationSec - elapsedSec) * 1000)),
        score,
        combo,
        maxCombo,
        targetX,
        targetY: TARGET_Y,
        targetRadius: TARGET_RADIUS,
        arrowX: BOW_X,
        arrowY,
        arrowTrail,
        shakeSec,
        hitRippleSec,
        hitRippleMaxSec,
        hitRippleX: targetX + hitRippleOffsetX,
        hitRippleY: TARGET_Y + hitRippleOffsetY,
        hitRippleColor,
        stuckArrows,
        popups,
      };
    },
  };
}
