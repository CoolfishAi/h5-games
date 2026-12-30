export type FruitSliceStatus = "idle" | "running" | "paused" | "finished";
export type FruitTargetKind = "fruit" | "bonus" | "bomb";

export interface FruitTarget {
  readonly id: number;
  readonly kind: FruitTargetKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  spin: number;
}

export interface SlicedHalf {
  readonly kind: "fruit" | "bonus";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  spin: number;
  side: -1 | 1;
  ageSec: number;
  maxAgeSec: number;
}

export interface JuiceDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  ageSec: number;
  maxAgeSec: number;
}

export interface BladePoint {
  readonly x: number;
  readonly y: number;
  ageSec: number;
}

export interface FruitScorePopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type FruitSliceEvent =
  | {
      readonly kind: "sliced";
      readonly x: number;
      readonly y: number;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly multiCount: number;
    }
  | {
      readonly kind: "bomb_hit";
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

export interface FruitSliceConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly fruitPoints?: number;
  readonly bonusPoints?: number;
  readonly bombPenalty?: number;
  readonly spawnIntervalMs?: number;
}

export interface FruitSliceSnapshot {
  readonly status: FruitSliceStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly shakeSec: number;
  readonly targets: readonly FruitTarget[];
  readonly halves: readonly SlicedHalf[];
  readonly droplets: readonly JuiceDroplet[];
  readonly blade: readonly BladePoint[];
  readonly popups: readonly FruitScorePopup[];
}

export interface FruitSliceSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  step(dtMs: number): readonly FruitSliceEvent[];
  sliceSegment(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): readonly FruitSliceEvent[];
  quickSlash(): readonly FruitSliceEvent[];
  spawnTarget(input: {
    readonly kind: FruitTargetKind;
    readonly x: number;
    readonly y: number;
    readonly vx: number;
    readonly vy: number;
    readonly radius: number;
  }): void;
  getSnapshot(): FruitSliceSnapshot;
}

const MAX_SCORE = 2000;
const GRAVITY = 1080;

export function segmentIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number,
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    return (cx - x1) * (cx - x1) + (cy - y1) * (cy - y1) <= r * r;
  }
  const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / lenSq));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  const distSq = (cx - px) * (cx - px) + (cy - py) * (cy - py);
  return distSq <= r * r;
}

export function createFruitSliceSimulation(
  config: FruitSliceConfig,
): FruitSliceSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const fruitPoints = config.fruitPoints ?? 10;
  const bonusPoints = config.bonusPoints ?? 25;
  const bombPenalty = config.bombPenalty ?? 20;
  const spawnIntervalSec = (config.spawnIntervalMs ?? 650) / 1000;

  let status: FruitSliceStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let slicedCount = 0;
  let bonusCount = 0;
  let bombHits = 0;
  let shakeSec = 0;
  let spawnAccumSec = 0;
  let nextId = 1;
  let rngState = 0x9e3779b9;

  const targets: FruitTarget[] = [];
  const halves: SlicedHalf[] = [];
  const droplets: JuiceDroplet[] = [];
  const blade: BladePoint[] = [];
  const popups: FruitScorePopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const spawnSplash = (x: number, y: number, color: string, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.4;
      const spd = 120 + nextRand() * 240;
      droplets.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        radius: 5 + nextRand() * 6,
        color,
        ageSec: 0,
        maxAgeSec: 0.55,
      });
    }
  };

  const spawnWave = (): void => {
    const count = nextRand() < 0.45 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const roll = nextRand();
      const kind: FruitTargetKind =
        roll < 0.17 ? "bomb" : roll < 0.37 ? "bonus" : "fruit";
      const x = 120 + nextRand() * (logicalWidth - 240);
      const centerBias = (logicalWidth * 0.5 - x) * 0.55;
      const vx = centerBias + (nextRand() - 0.5) * 140;
      const vy = -(920 + nextRand() * 210);
      targets.push({
        id: nextId++,
        kind,
        x,
        y: logicalHeight + 48,
        vx,
        vy,
        radius: kind === "bonus" ? 50 : kind === "bomb" ? 44 : 48,
        rotation: nextRand() * Math.PI * 2,
        spin: (nextRand() - 0.5) * 4.2,
      });
    }
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    slicedCount = 0;
    bonusCount = 0;
    bombHits = 0;
    shakeSec = 0;
    spawnAccumSec = 0;
    targets.length = 0;
    halves.length = 0;
    droplets.length = 0;
    blade.length = 0;
    popups.length = 0;
  };

  const sliceSegment = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): readonly FruitSliceEvent[] => {
    if (status !== "running") return [];
    blade.push({ x: x1, y: y1, ageSec: 0 }, { x: x2, y: y2, ageSec: 0 });
    if (blade.length > 26) {
      blade.splice(0, blade.length - 26);
    }

    const hitTargets: FruitTarget[] = [];
    for (let i = targets.length - 1; i >= 0; i -= 1) {
      const target = targets[i]!;
      if (
        segmentIntersectsCircle(x1, y1, x2, y2, target.x, target.y, target.radius + 10)
      ) {
        hitTargets.push(target);
        targets.splice(i, 1);
      }
    }

    if (hitTargets.length === 0) return [];

    const events: FruitSliceEvent[] = [];
    const fruitHits = hitTargets.filter((t) => t.kind !== "bomb");
    const bombTargets = hitTargets.filter((t) => t.kind === "bomb");

    if (fruitHits.length > 0) {
      const multiBonus = fruitHits.length >= 2 ? (fruitHits.length - 1) * 5 : 0;
      let rawGain = multiBonus;
      let sumX = 0;
      let sumY = 0;
      for (const f of fruitHits) {
        const pts = f.kind === "bonus" ? bonusPoints : fruitPoints;
        rawGain += pts;
        sumX += f.x;
        sumY += f.y;
        slicedCount += 1;
        if (f.kind === "bonus") bonusCount += 1;
        combo += 1;
        if (combo > maxCombo) maxCombo = combo;

        const halfKind = f.kind === "bonus" ? "bonus" : "fruit";
        halves.push(
          {
            kind: halfKind,
            x: f.x - 10,
            y: f.y,
            vx: f.vx - 140,
            vy: f.vy - 60,
            radius: f.radius,
            rotation: f.rotation,
            spin: -4.5,
            side: -1,
            ageSec: 0,
            maxAgeSec: 0.72,
          },
          {
            kind: halfKind,
            x: f.x + 10,
            y: f.y,
            vx: f.vx + 140,
            vy: f.vy - 60,
            radius: f.radius,
            rotation: f.rotation,
            spin: 4.5,
            side: 1,
            ageSec: 0,
            maxAgeSec: 0.72,
          },
        );
        spawnSplash(
          f.x,
          f.y,
          halfKind === "bonus" ? "#FDE047" : "#F43F5E",
          9,
        );
      }
      const prevScore = score;
      score = Math.min(MAX_SCORE, score + rawGain);
      const appliedDelta = score - prevScore;
      const cx = sumX / fruitHits.length;
      const cy = sumY / fruitHits.length;
      popups.push({
        x: cx,
        y: cy - 18,
        text:
          fruitHits.length >= 2
            ? `${fruitHits.length}连切 +${rawGain}`
            : `+${rawGain}`,
        color: fruitHits.length >= 2 ? "#FDE047" : "#FFFFFF",
        ageSec: 0,
        maxAgeSec: 0.78,
      });
      events.push({
        kind: "sliced",
        x: cx,
        y: cy,
        points: rawGain,
        appliedDelta,
        score,
        combo,
        multiCount: fruitHits.length,
      });
    }

    for (const bomb of bombTargets) {
      bombHits += 1;
      combo = 0;
      shakeSec = 0.35;
      const prevScore = score;
      score = Math.max(0, score - bombPenalty);
      const appliedDelta = score - prevScore;
      spawnSplash(bomb.x, bomb.y, "#FB923C", 14);
      popups.push({
        x: bomb.x,
        y: bomb.y - 16,
        text: `炸弹 -${bombPenalty}`,
        color: "#FCA5A5",
        ageSec: 0,
        maxAgeSec: 0.85,
      });
      events.push({
        kind: "bomb_hit",
        x: bomb.x,
        y: bomb.y,
        penalty: bombPenalty,
        appliedDelta,
        score,
      });
    }

    return events;
  };

  return {
    start(): void {
      resetInternal();
      status = "running";
      spawnWave();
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
    },

    step(dtMs: number): readonly FruitSliceEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);

      spawnAccumSec += dt;
      if (spawnAccumSec >= spawnIntervalSec) {
        spawnAccumSec -= spawnIntervalSec;
        spawnWave();
      }

      for (let i = targets.length - 1; i >= 0; i -= 1) {
        const t = targets[i]!;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        t.vy += GRAVITY * dt;
        t.rotation += t.spin * dt;
        if (t.y > logicalHeight + 130 && t.vy > 0) {
          targets.splice(i, 1);
        }
      }

      for (let i = halves.length - 1; i >= 0; i -= 1) {
        const h = halves[i]!;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.vy += GRAVITY * dt;
        h.rotation += h.spin * dt;
        h.ageSec += dt;
        if (h.ageSec >= h.maxAgeSec) halves.splice(i, 1);
      }

      for (let i = droplets.length - 1; i >= 0; i -= 1) {
        const d = droplets[i]!;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += GRAVITY * 0.7 * dt;
        d.ageSec += dt;
        if (d.ageSec >= d.maxAgeSec) droplets.splice(i, 1);
      }

      for (let i = blade.length - 1; i >= 0; i -= 1) {
        const b = blade[i]!;
        b.ageSec += dt;
        if (b.ageSec >= 0.22) blade.splice(i, 1);
      }

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        return [
          {
            kind: "finish",
            score,
            durationMs,
            metrics: { slicedCount, bonusCount, bombHits, maxCombo },
          },
        ];
      }

      return [];
    },

    sliceSegment,

    quickSlash(): readonly FruitSliceEvent[] {
      if (status !== "running") return [];
      const activeFruit = targets.find((t) => t.kind !== "bomb");
      const slashY = activeFruit ? activeFruit.y : logicalHeight * 0.5;
      return sliceSegment(40, slashY, logicalWidth - 40, slashY);
    },

    spawnTarget(input): void {
      targets.push({
        id: nextId++,
        kind: input.kind,
        x: input.x,
        y: input.y,
        vx: input.vx,
        vy: input.vy,
        radius: input.radius,
        rotation: 0,
        spin: 1.2,
      });
    },

    getSnapshot(): FruitSliceSnapshot {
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
        shakeSec,
        targets,
        halves,
        droplets,
        blade,
        popups,
      };
    },
  };
}
