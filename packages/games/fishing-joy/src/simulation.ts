export type FishingJoyStatus = "idle" | "running" | "paused" | "finished";
export type FishKind = "clown" | "koi" | "puffer";

export interface SwimFish {
  readonly id: number;
  readonly kind: FishKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

export interface BubbleNet {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface CannonShot {
  x: number;
  y: number;
  readonly startX: number;
  readonly startY: number;
  readonly targetX: number;
  readonly targetY: number;
  progress: number;
}

export interface WaterBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  ageSec: number;
  maxAgeSec: number;
}

export interface FishPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type FishingJoyEvent =
  | {
      readonly kind: "shot_fired";
      readonly targetX: number;
      readonly targetY: number;
    }
  | {
      readonly kind: "net_cast";
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly kind: "fish_caught";
      readonly x: number;
      readonly y: number;
      readonly hasKoi: boolean;
      readonly count: number;
      readonly multiBonus: number;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
    }
  | {
      readonly kind: "puffer_hit";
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

export interface FishingJoyConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly fishPoints?: number;
  readonly koiPoints?: number;
  readonly pufferPenalty?: number;
}

export interface FishingJoySnapshot {
  readonly status: FishingJoyStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly cannonX: number;
  readonly cannonY: number;
  readonly cannonAngle: number;
  readonly shakeSec: number;
  readonly fishes: readonly SwimFish[];
  readonly shots: readonly CannonShot[];
  readonly nets: readonly BubbleNet[];
  readonly bubbles: readonly WaterBubble[];
  readonly popups: readonly FishPopup[];
}

export interface FishingJoySimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  fireAt(targetX: number, targetY: number): readonly FishingJoyEvent[];
  quickFire(): readonly FishingJoyEvent[];
  step(dtMs: number): readonly FishingJoyEvent[];
  clearFishes(): void;
  spawnFish(input: {
    readonly kind: FishKind;
    readonly x: number;
    readonly y: number;
    readonly vx?: number;
    readonly vy?: number;
    readonly radius?: number;
  }): void;
  getSnapshot(): FishingJoySnapshot;
}

const MAX_SCORE = 2000;
const CANNON_X = 375;
const CANNON_Y = 918;
const NET_RADIUS = 108;
const SHOT_TRAVEL_SEC = 0.16;

export function createFishingJoySimulation(
  config: FishingJoyConfig,
): FishingJoySimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 25);
  const fishPoints = config.fishPoints ?? 10;
  const koiPoints = config.koiPoints ?? 30;
  const pufferPenalty = config.pufferPenalty ?? 15;

  let status: FishingJoyStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let fishCaught = 0;
  let koiCaught = 0;
  let pufferHits = 0;
  let cannonAngle = -Math.PI * 0.5;
  let shakeSec = 0;
  let spawnAccumSec = 0;
  let nextId = 1;
  let rngState = 0x2c1b3c6d;

  const fishes: SwimFish[] = [];
  const shots: CannonShot[] = [];
  const nets: BubbleNet[] = [];
  const bubbles: WaterBubble[] = [];
  const popups: FishPopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const spawnBubbles = (x: number, y: number, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.4;
      const spd = 70 + nextRand() * 140;
      bubbles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        radius: 5 + nextRand() * 7,
        ageSec: 0,
        maxAgeSec: 0.6,
      });
    }
  };

  const spawnSchool = (): void => {
    const roll = nextRand();
    const kind: FishKind =
      roll < 0.2 ? "puffer" : roll < 0.4 ? "koi" : "clown";
    const fromLeft = nextRand() < 0.5;
    const speed =
      kind === "koi" ? 135 + nextRand() * 65 : 95 + nextRand() * 70;
    fishes.push({
      id: nextId++,
      kind,
      x: fromLeft ? -56 : logicalWidth + 56,
      y: 220 + nextRand() * 540,
      vx: fromLeft ? speed : -speed,
      vy: 0,
      radius: kind === "koi" ? 44 : kind === "puffer" ? 40 : 38,
      phase: nextRand() * Math.PI * 2,
    });
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    fishCaught = 0;
    koiCaught = 0;
    pufferHits = 0;
    cannonAngle = -Math.PI * 0.5;
    shakeSec = 0;
    spawnAccumSec = 0;
    fishes.length = 0;
    shots.length = 0;
    nets.length = 0;
    bubbles.length = 0;
    popups.length = 0;
    rngState = 0x2c1b3c6d;
  };

  const detonateNet = (nx: number, ny: number): FishingJoyEvent[] => {
    nets.push({
      x: nx,
      y: ny,
      radius: NET_RADIUS,
      ageSec: 0,
      maxAgeSec: 0.42,
    });
    spawnBubbles(nx, ny, 12);

    const goodHits: SwimFish[] = [];
    const pufferList: SwimFish[] = [];

    for (let i = fishes.length - 1; i >= 0; i -= 1) {
      const f = fishes[i]!;
      if (Math.hypot(f.x - nx, f.y - ny) <= NET_RADIUS + f.radius * 0.65) {
        fishes.splice(i, 1);
        if (f.kind === "puffer") pufferList.push(f);
        else goodHits.push(f);
      }
    }

    const events: FishingJoyEvent[] = [{ kind: "net_cast", x: nx, y: ny }];

    if (goodHits.length > 0) {
      const multiBonus = goodHits.length >= 2 ? 5 : 0;
      let rawGain = multiBonus;
      let hasKoi = false;
      for (const f of goodHits) {
        rawGain += f.kind === "koi" ? koiPoints : fishPoints;
        if (f.kind === "koi") {
          koiCaught += 1;
          hasKoi = true;
        } else {
          fishCaught += 1;
        }
        combo += 1;
        if (combo > maxCombo) maxCombo = combo;
      }
      const prev = score;
      score = Math.min(MAX_SCORE, score + rawGain);
      const appliedDelta = score - prev;
      popups.push({
        x: nx,
        y: ny - 22,
        text:
          goodHits.length >= 2
            ? `${goodHits.length}尾连捕 +${rawGain}`
            : `+${rawGain}`,
        color: goodHits.length >= 2 ? "#FDE047" : "#FFFFFF",
        ageSec: 0,
        maxAgeSec: 0.85,
      });
      events.push({
        kind: "fish_caught",
        x: nx,
        y: ny,
        hasKoi,
        count: goodHits.length,
        multiBonus,
        points: rawGain,
        appliedDelta,
        score,
        combo,
      });
    }

    for (const _p of pufferList) {
      pufferHits += 1;
      combo = 0;
      shakeSec = 0.32;
      const prev = score;
      score = Math.max(0, score - pufferPenalty);
      const appliedDelta = score - prev;
      popups.push({
        x: nx,
        y: ny + 18,
        text: `刺豚 -${pufferPenalty}`,
        color: "#FCA5A5",
        ageSec: 0,
        maxAgeSec: 0.85,
      });
      events.push({
        kind: "puffer_hit",
        x: nx,
        y: ny,
        penalty: pufferPenalty,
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
      for (let i = 0; i < 6; i += 1) {
        spawnSchool();
        const last = fishes[fishes.length - 1];
        if (last) {
          last.x = 120 + (i / 5) * (logicalWidth - 240);
        }
      }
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

    fireAt(targetX: number, targetY: number): readonly FishingJoyEvent[] {
      if (status !== "running") return [];
      const clampedX = Math.max(60, Math.min(logicalWidth - 60, targetX));
      const clampedY = Math.max(140, Math.min(logicalHeight - 160, targetY));
      cannonAngle = Math.atan2(clampedY - CANNON_Y, clampedX - CANNON_X);
      shots.push({
        x: CANNON_X,
        y: CANNON_Y,
        startX: CANNON_X,
        startY: CANNON_Y,
        targetX: clampedX,
        targetY: clampedY,
        progress: 0,
      });
      return [{ kind: "shot_fired", targetX: clampedX, targetY: clampedY }];
    },

    quickFire(): readonly FishingJoyEvent[] {
      if (status !== "running") return [];
      const targetFish = fishes.find((f) => f.kind !== "puffer");
      const tx = targetFish ? targetFish.x : logicalWidth * 0.5;
      const ty = targetFish ? targetFish.y : logicalHeight * 0.45;
      cannonAngle = Math.atan2(ty - CANNON_Y, tx - CANNON_X);
      return [
        { kind: "shot_fired", targetX: tx, targetY: ty },
        ...detonateNet(tx, ty),
      ];
    },

    step(dtMs: number): readonly FishingJoyEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      const events: FishingJoyEvent[] = [];

      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);

      spawnAccumSec += dt;
      if (spawnAccumSec >= 0.62 && fishes.length < 11) {
        spawnAccumSec = 0;
        spawnSchool();
      }

      // Move swimming fish
      for (let i = fishes.length - 1; i >= 0; i -= 1) {
        const f = fishes[i]!;
        f.x += f.vx * dt;
        f.y += Math.sin(elapsedSec * 2.4 + f.phase) * 28 * dt + f.vy * dt;
        if (f.x < -120 || f.x > logicalWidth + 120) {
          fishes.splice(i, 1);
        }
      }

      // Move cannon projectiles
      for (let i = shots.length - 1; i >= 0; i -= 1) {
        const s = shots[i]!;
        s.progress += dt / SHOT_TRAVEL_SEC;
        if (s.progress >= 1) {
          shots.splice(i, 1);
          events.push(...detonateNet(s.targetX, s.targetY));
        } else {
          s.x = s.startX + (s.targetX - s.startX) * s.progress;
          s.y = s.startY + (s.targetY - s.startY) * s.progress;
        }
      }

      // Decay nets, bubbles, popups
      for (let i = nets.length - 1; i >= 0; i -= 1) {
        nets[i]!.ageSec += dt;
        if (nets[i]!.ageSec >= nets[i]!.maxAgeSec) nets.splice(i, 1);
      }
      for (let i = bubbles.length - 1; i >= 0; i -= 1) {
        const b = bubbles[i]!;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.ageSec += dt;
        if (b.ageSec >= b.maxAgeSec) bubbles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        events.push({
          kind: "finish",
          score,
          durationMs: Math.round(elapsedSec * 1000),
          metrics: { fishCaught, koiCaught, pufferHits, maxCombo },
        });
      }

      return events;
    },

    clearFishes(): void {
      fishes.length = 0;
    },

    spawnFish(input): void {
      fishes.push({
        id: nextId++,
        kind: input.kind,
        x: input.x,
        y: input.y,
        vx: input.vx ?? 0,
        vy: input.vy ?? 0,
        radius:
          input.radius ??
          (input.kind === "koi" ? 44 : input.kind === "puffer" ? 40 : 38),
        phase: 0,
      });
    },

    getSnapshot(): FishingJoySnapshot {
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
        cannonX: CANNON_X,
        cannonY: CANNON_Y,
        cannonAngle,
        shakeSec,
        fishes,
        shots,
        nets,
        bubbles,
        popups,
      };
    },
  };
}
