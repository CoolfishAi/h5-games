export type LaneRacerStatus = "idle" | "running" | "paused" | "finished";
export type RoadEntityKind = "coin" | "nitro" | "cone";
export type LaneIndex = 0 | 1 | 2;

const LANES = [0, 1, 2] as const;

function clampLane(value: number): LaneIndex {
  const idx = Math.floor(value);
  if (idx <= 0) return 0;
  if (idx >= 2) return 2;
  return 1;
}

export interface RoadEntity {
  readonly id: number;
  readonly kind: RoadEntityKind;
  readonly lane: LaneIndex;
  y: number;
  readonly radius: number;
}

export interface LaneScorePopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type LaneRacerEvent =
  | {
      readonly kind: "collected";
      readonly item: "coin" | "nitro";
      readonly x: number;
      readonly y: number;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
    }
  | {
      readonly kind: "crashed";
      readonly x: number;
      readonly y: number;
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

export interface LaneRacerConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly coinPoints?: number;
  readonly nitroPoints?: number;
  readonly crashPenalty?: number;
  readonly roadSpeed?: number;
}

export interface LaneRacerSnapshot {
  readonly status: LaneRacerStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly lane: 0 | 1 | 2;
  readonly carX: number;
  readonly carY: number;
  readonly roadOffset: number;
  readonly invincibleSec: number;
  readonly shakeSec: number;
  readonly entities: readonly RoadEntity[];
  readonly popups: readonly LaneScorePopup[];
}

export interface LaneRacerSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  setLane(lane: number): void;
  shiftLane(delta: -1 | 1): void;
  getLaneCenterX(lane: number): number;
  spawnEntityForTest(kind: RoadEntityKind, lane: 0 | 1 | 2, y: number): void;
  step(dtMs: number): readonly LaneRacerEvent[];
  getSnapshot(): LaneRacerSnapshot;
}

const MAX_SCORE = 2000;
const INVINCIBLE_SEC = 0.8;

export function createLaneRacerSimulation(
  config: LaneRacerConfig = {},
): LaneRacerSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const coinPoints = config.coinPoints ?? 15;
  const nitroPoints = config.nitroPoints ?? 30;
  const crashPenalty = config.crashPenalty ?? 15;
  const roadSpeed = config.roadSpeed ?? 420;

  const roadLeft = 95;
  const roadWidth = logicalWidth - roadLeft * 2;
  const laneWidth = roadWidth / 3;
  const carY = 810;

  const getLaneCenterX = (lane: number): number => {
    const clamped = Math.max(0, Math.min(2, Math.round(lane)));
    return roadLeft + laneWidth * (clamped + 0.5);
  };

  let status: LaneRacerStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let coinsCollected = 0;
  let nitrosCollected = 0;
  let crashes = 0;
  let lane: 0 | 1 | 2 = 1;
  let carX = getLaneCenterX(1);
  let roadOffset = 0;
  let invincibleSec = 0;
  let shakeSec = 0;
  let spawnAccumSec = 0;
  let nextId = 1;
  let rngState = 0x7a2f19d3;

  const entities: RoadEntity[] = [];
  const popups: LaneScorePopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const spawnRow = (): void => {
    const safeLane = clampLane(nextRand() * LANES.length);
    const rewardRoll = nextRand();
    entities.push({
      id: nextId++,
      kind: rewardRoll < 0.28 ? "nitro" : "coin",
      lane: safeLane,
      y: -60,
      radius: rewardRoll < 0.28 ? 36 : 32,
    });

    if (nextRand() < 0.78) {
      const otherLanes = LANES.filter((l) => l !== safeLane);
      const coneLane = otherLanes[Math.floor(nextRand() * otherLanes.length)] ?? otherLanes[0] ?? 0;
      entities.push({
        id: nextId++,
        kind: "cone",
        lane: coneLane,
        y: -60,
        radius: 34,
      });
    }
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    coinsCollected = 0;
    nitrosCollected = 0;
    crashes = 0;
    lane = 1;
    carX = getLaneCenterX(1);
    roadOffset = 0;
    invincibleSec = 0;
    shakeSec = 0;
    spawnAccumSec = 0;
    entities.length = 0;
    popups.length = 0;
  };

  return {
    start(): void {
      resetInternal();
      status = "running";
      spawnRow();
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

    setLane(nextLane: number): void {
      if (status !== "running") return;
      lane = clampLane(nextLane);
    },

    shiftLane(delta: -1 | 1): void {
      if (status !== "running") return;
      lane = clampLane(lane + delta);
    },

    getLaneCenterX,

    spawnEntityForTest(kind, targetLane, y): void {
      entities.push({
        id: nextId++,
        kind,
        lane: targetLane,
        y,
        radius: kind === "nitro" ? 36 : kind === "coin" ? 32 : 34,
      });
    },

    step(dtMs: number): readonly LaneRacerEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, Math.min(50, dtMs)) / 1000;
      elapsedSec += dt;
      invincibleSec = Math.max(0, invincibleSec - dt);
      shakeSec = Math.max(0, shakeSec - dt);

      const speedBoost = 1 + Math.min(0.45, (elapsedSec / durationSec) * 0.45);
      const currentSpeed = roadSpeed * speedBoost;
      roadOffset = (roadOffset + currentSpeed * dt) % 120;

      // Smooth lane interpolation
      const targetX = getLaneCenterX(lane);
      carX += (targetX - carX) * Math.min(1, dt * 16);

      spawnAccumSec += dt;
      const intervalSec = Math.max(0.55, 0.92 - (elapsedSec / durationSec) * 0.25);
      if (spawnAccumSec >= intervalSec) {
        spawnAccumSec -= intervalSec;
        spawnRow();
      }

      const events: LaneRacerEvent[] = [];

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const pop = popups[i]!;
        pop.ageSec += dt;
        if (pop.ageSec >= pop.maxAgeSec) popups.splice(i, 1);
      }

      for (let i = entities.length - 1; i >= 0; i -= 1) {
        const ent = entities[i]!;
        ent.y += currentSpeed * dt;

        const ex = getLaneCenterX(ent.lane);
        const dx = Math.abs(carX - ex);
        const dy = Math.abs(carY - ent.y);
        const hitX = laneWidth * 0.42;
        const hitY = 58;

        if (dx <= hitX && dy <= hitY) {
          if (ent.kind === "cone") {
            entities.splice(i, 1);
            if (invincibleSec <= 0) {
              crashes += 1;
              combo = 0;
              invincibleSec = INVINCIBLE_SEC;
              shakeSec = 0.34;
              const prev = score;
              score = Math.max(0, score - crashPenalty);
              const appliedDelta = score - prev;
              popups.push({
                x: carX,
                y: carY - 76,
                text: `路障 -${crashPenalty}`,
                color: "#FCA5A5",
                ageSec: 0,
                maxAgeSec: 0.78,
              });
              events.push({
                kind: "crashed",
                x: carX,
                y: carY - 24,
                penalty: crashPenalty,
                appliedDelta,
                score,
              });
            }
          } else {
            entities.splice(i, 1);
            const pts = ent.kind === "nitro" ? nitroPoints : coinPoints;
            const prev = score;
            score = Math.min(MAX_SCORE, score + pts);
            const appliedDelta = score - prev;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            if (ent.kind === "nitro") nitrosCollected += 1;
            else coinsCollected += 1;
            popups.push({
              x: ex,
              y: ent.y - 24,
              text: ent.kind === "nitro" ? `氮气 +${pts}` : `+${pts}`,
              color: ent.kind === "nitro" ? "#38BDF8" : "#FDE047",
              ageSec: 0,
              maxAgeSec: 0.65,
            });
            events.push({
              kind: "collected",
              item: ent.kind,
              x: ex,
              y: ent.y,
              points: pts,
              appliedDelta,
              score,
              combo,
            });
          }
          continue;
        }

        if (ent.y > logicalHeight + 100) {
          entities.splice(i, 1);
        }
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        events.push({
          kind: "finish",
          score,
          durationMs,
          metrics: { coinsCollected, nitrosCollected, crashes, maxCombo },
        });
      }

      return events;
    },

    getSnapshot(): LaneRacerSnapshot {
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
        lane,
        carX,
        carY,
        roadOffset,
        invincibleSec,
        shakeSec,
        entities,
        popups,
      };
    },
  };
}
