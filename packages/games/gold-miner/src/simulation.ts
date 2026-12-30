export type GoldMinerStatus = "idle" | "running" | "paused" | "finished";
export type HookState = "swinging" | "extending" | "retracting";
export type OreKind = "gold" | "diamond" | "hazard";

export interface OreItem {
  readonly id: number;
  readonly kind: OreKind;
  x: number;
  y: number;
  radius: number;
  weight: number;
  caught: boolean;
}

export interface MinerSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  ageSec: number;
  maxAgeSec: number;
}

export interface MinerPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type GoldMinerEvent =
  | {
      readonly kind: "hook_launch";
      readonly angle: number;
    }
  | {
      readonly kind: "ore_collected";
      readonly oreKind: "gold" | "diamond";
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
    }
  | {
      readonly kind: "hazard_hit";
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

export interface GoldMinerConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly goldPoints?: number;
  readonly diamondPoints?: number;
  readonly hazardPenalty?: number;
  readonly swingSpeed?: number;
}

export interface GoldMinerSnapshot {
  readonly status: GoldMinerStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly pivotX: number;
  readonly pivotY: number;
  readonly hookState: HookState;
  readonly hookAngle: number;
  readonly hookLength: number;
  readonly hookX: number;
  readonly hookY: number;
  readonly grabbedItem: OreItem | null;
  readonly shakeSec: number;
  readonly items: readonly OreItem[];
  readonly sparks: readonly MinerSpark[];
  readonly popups: readonly MinerPopup[];
}

export interface GoldMinerSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  launchHook(): readonly GoldMinerEvent[];
  step(dtMs: number): readonly GoldMinerEvent[];
  setHookAngle(angle: number): void;
  clearItems(): void;
  spawnItem(input: {
    readonly kind: OreKind;
    readonly x: number;
    readonly y: number;
    readonly radius?: number;
    readonly weight?: number;
  }): void;
  getSnapshot(): GoldMinerSnapshot;
}

const MAX_SCORE = 2000;
const PIVOT_X = 375;
const PIVOT_Y = 178;
const BASE_LENGTH = 72;
const MAX_SWING_ANGLE = 1.18;
const EXTEND_SPEED = 690;
const EMPTY_RETRACT_SPEED = 860;

function computeTip(angle: number, length: number): {
  readonly x: number;
  readonly y: number;
} {
  return {
    x: PIVOT_X + Math.sin(angle) * length,
    y: PIVOT_Y + Math.cos(angle) * length,
  };
}

export function createGoldMinerSimulation(
  config: GoldMinerConfig,
): GoldMinerSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 30);
  const goldPoints = config.goldPoints ?? 20;
  const diamondPoints = config.diamondPoints ?? 45;
  const hazardPenalty = config.hazardPenalty ?? 15;
  const swingSpeed = Math.max(1, Math.min(3, config.swingSpeed ?? 1.8));

  let status: GoldMinerStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let goldCount = 0;
  let diamondCount = 0;
  let hazardHits = 0;
  let hookState: HookState = "swinging";
  let hookAngle = 0;
  let swingDir: 1 | -1 = 1;
  let hookLength = BASE_LENGTH;
  let grabbedItem: OreItem | null = null;
  let shakeSec = 0;
  let nextId = 1;
  let rngState = 0x517cc1b7;

  const items: OreItem[] = [];
  const sparks: MinerSpark[] = [];
  const popups: MinerPopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const spawnSparks = (
    x: number,
    y: number,
    color: string,
    count: number,
  ): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.4;
      const spd = 90 + nextRand() * 190;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        color,
        ageSec: 0,
        maxAgeSec: 0.55,
      });
    }
  };

  const populateCavern = (targetCount: number): void => {
    let attempts = 0;
    while (items.length < targetCount && attempts < 140) {
      attempts += 1;
      const roll = nextRand();
      const kind: OreKind =
        roll < 0.2 ? "hazard" : roll < 0.48 ? "diamond" : "gold";
      const radius =
        kind === "gold"
          ? 34 + nextRand() * 14
          : kind === "diamond"
            ? 26
            : 30;
      const x = 90 + nextRand() * (logicalWidth - 180);
      const y = 370 + nextRand() * (logicalHeight - 480);

      let overlaps = false;
      for (const existing of items) {
        if (Math.hypot(existing.x - x, existing.y - y) < existing.radius + radius + 24) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      items.push({
        id: nextId++,
        kind,
        x,
        y,
        radius,
        weight:
          kind === "gold"
            ? 1.5 + (radius - 34) / 14
            : kind === "diamond"
              ? 0.9
              : 1.15,
        caught: false,
      });
    }
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    goldCount = 0;
    diamondCount = 0;
    hazardHits = 0;
    hookState = "swinging";
    hookAngle = 0;
    swingDir = 1;
    hookLength = BASE_LENGTH;
    grabbedItem = null;
    shakeSec = 0;
    items.length = 0;
    sparks.length = 0;
    popups.length = 0;
    rngState = 0x517cc1b7;
  };

  return {
    start(): void {
      resetInternal();
      status = "running";
      populateCavern(10);
    },

    pause(): void {
      if (status === "running") {
        status = "paused";
      }
    },

    resume(): void {
      if (status === "paused") {
        status = "running";
      }
    },

    reset(): void {
      resetInternal();
      status = "idle";
      populateCavern(10);
    },

    launchHook(): readonly GoldMinerEvent[] {
      if (status !== "running" || hookState !== "swinging") return [];
      hookState = "extending";
      return [{ kind: "hook_launch", angle: hookAngle }];
    },

    step(dtMs: number): readonly GoldMinerEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      const events: GoldMinerEvent[] = [];

      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);

      // Update sparks & popups
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i]!;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 260 * dt;
        s.ageSec += dt;
        if (s.ageSec >= s.maxAgeSec) sparks.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      if (hookState === "swinging") {
        hookAngle += swingDir * swingSpeed * dt;
        if (hookAngle >= MAX_SWING_ANGLE) {
          hookAngle = MAX_SWING_ANGLE;
          swingDir = -1;
        } else if (hookAngle <= -MAX_SWING_ANGLE) {
          hookAngle = -MAX_SWING_ANGLE;
          swingDir = 1;
        }
      } else if (hookState === "extending") {
        hookLength += EXTEND_SPEED * dt;
        const tip = computeTip(hookAngle, hookLength);

        // Check collision with ore items
        for (const item of items) {
          if (item.caught) continue;
          const dist = Math.hypot(item.x - tip.x, item.y - tip.y);
          if (dist <= item.radius + 18) {
            item.caught = true;
            grabbedItem = item;
            hookState = "retracting";
            spawnSparks(
              item.x,
              item.y,
              item.kind === "hazard"
                ? "#FB923C"
                : item.kind === "diamond"
                  ? "#38BDF8"
                  : "#FDE047",
              8,
            );
            break;
          }
        }

        // Bounds check
        if (
          hookState === "extending" &&
          (tip.x < 32 ||
            tip.x > logicalWidth - 32 ||
            tip.y > logicalHeight - 36 ||
            hookLength > 890)
        ) {
          hookState = "retracting";
        }
      } else if (hookState === "retracting") {
        const retractSpeed = grabbedItem
          ? Math.max(240, EMPTY_RETRACT_SPEED / (grabbedItem.weight * 1.15))
          : EMPTY_RETRACT_SPEED;
        hookLength -= retractSpeed * dt;

        const tip = computeTip(hookAngle, Math.max(BASE_LENGTH, hookLength));
        if (grabbedItem) {
          grabbedItem.x = tip.x;
          grabbedItem.y = tip.y;
        }

        if (hookLength <= BASE_LENGTH) {
          hookLength = BASE_LENGTH;
          hookState = "swinging";

          if (grabbedItem) {
            const collected = grabbedItem;
            grabbedItem = null;
            const idx = items.findIndex((it) => it.id === collected.id);
            if (idx >= 0) items.splice(idx, 1);

            if (collected.kind === "hazard") {
              hazardHits += 1;
              combo = 0;
              shakeSec = 0.36;
              const prev = score;
              score = Math.max(0, score - hazardPenalty);
              const appliedDelta = score - prev;
              spawnSparks(PIVOT_X, PIVOT_Y + 72, "#FB923C", 16);
              popups.push({
                x: PIVOT_X,
                y: PIVOT_Y + 95,
                text: `TNT -${hazardPenalty}`,
                color: "#FCA5A5",
                ageSec: 0,
                maxAgeSec: 0.9,
              });
              events.push({
                kind: "hazard_hit",
                penalty: hazardPenalty,
                appliedDelta,
                score,
              });
            } else {
              const pts =
                collected.kind === "diamond" ? diamondPoints : goldPoints;
              if (collected.kind === "diamond") diamondCount += 1;
              else goldCount += 1;
              combo += 1;
              if (combo > maxCombo) maxCombo = combo;
              const prev = score;
              score = Math.min(MAX_SCORE, score + pts);
              const appliedDelta = score - prev;
              spawnSparks(
                PIVOT_X,
                PIVOT_Y + 72,
                collected.kind === "diamond" ? "#38BDF8" : "#FDE047",
                14,
              );
              popups.push({
                x: PIVOT_X,
                y: PIVOT_Y + 95,
                text:
                  collected.kind === "diamond"
                    ? `蓝钻 +${pts}`
                    : `黄金 +${pts}`,
                color: collected.kind === "diamond" ? "#7DD3FC" : "#FEF08A",
                ageSec: 0,
                maxAgeSec: 0.85,
              });
              events.push({
                kind: "ore_collected",
                oreKind: collected.kind,
                points: pts,
                appliedDelta,
                score,
                combo,
              });
            }

            // Replenish cavern when valuable ores run low
            const valuableLeft = items.filter((it) => it.kind !== "hazard").length;
            if (valuableLeft < 4) {
              populateCavern(10);
            }
          }
        }
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        events.push({
          kind: "finish",
          score,
          durationMs: Math.round(elapsedSec * 1000),
          metrics: { goldCount, diamondCount, hazardHits, maxCombo },
        });
      }

      return events;
    },

    setHookAngle(angle: number): void {
      hookAngle = Math.max(-MAX_SWING_ANGLE, Math.min(MAX_SWING_ANGLE, angle));
    },

    clearItems(): void {
      items.length = 0;
      grabbedItem = null;
    },

    spawnItem(input): void {
      items.push({
        id: nextId++,
        kind: input.kind,
        x: input.x,
        y: input.y,
        radius:
          input.radius ??
          (input.kind === "diamond" ? 26 : input.kind === "hazard" ? 30 : 38),
        weight:
          input.weight ??
          (input.kind === "diamond" ? 0.9 : input.kind === "hazard" ? 1.15 : 1.6),
        caught: false,
      });
    },

    getSnapshot(): GoldMinerSnapshot {
      const tip = computeTip(hookAngle, hookLength);
      return {
        status,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs: Math.max(
          0,
          Math.round((durationSec - elapsedSec) * 1000),
        ),
        score,
        combo,
        maxCombo,
        pivotX: PIVOT_X,
        pivotY: PIVOT_Y,
        hookState,
        hookAngle,
        hookLength,
        hookX: tip.x,
        hookY: tip.y,
        grabbedItem,
        shakeSec,
        items,
        sparks,
        popups,
      };
    },
  };
}
