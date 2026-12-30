export type KnifeHitStatus = "idle" | "running" | "paused" | "finished";

export interface BouncingKnife {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  spin: number;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface KnifeSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export interface KnifePopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type KnifeHitEvent =
  | {
      readonly kind: "stick";
      readonly points: number;
      readonly appleSliced: boolean;
      readonly stageCleared: boolean;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
      readonly stage: number;
    }
  | {
      readonly kind: "bounce";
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

export interface KnifeHitConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly stickPoints?: number;
  readonly applePoints?: number;
  readonly clearBonus?: number;
  readonly spinSpeed?: number;
  readonly collisionPenalty?: number;
}

export interface KnifeHitSnapshot {
  readonly status: KnifeHitStatus;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly stage: number;
  readonly knivesLeftInStage: number;
  readonly wheelX: number;
  readonly wheelY: number;
  readonly wheelRadius: number;
  readonly wheelAngle: number;
  readonly stuckAngles: readonly number[];
  readonly appleAngles: readonly number[];
  readonly flyingKnifeY: number | null;
  readonly launchX: number;
  readonly launchY: number;
  readonly bouncingKnives: readonly BouncingKnife[];
  readonly sparks: readonly KnifeSpark[];
  readonly popups: readonly KnifePopup[];
  readonly shakeSec: number;
  readonly wheelHitPulseSec: number;
}

export interface KnifeHitSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  step(dtMs: number): readonly KnifeHitEvent[];
  throwKnife(): boolean;
  setWheelStateForTest(input: {
    readonly wheelAngle: number;
    readonly stuckAngles?: readonly number[];
    readonly appleAngles?: readonly number[];
    readonly stuckInStage?: number;
  }): void;
  getSnapshot(): KnifeHitSnapshot;
}

const MAX_SCORE = 2000;
const TWO_PI = Math.PI * 2;
const KNIVES_PER_STAGE = 6;
const KNIFE_COLLISION_RAD = 0.28;
const APPLE_SLICE_RAD = 0.36;

export function normalizeAngle(rad: number): number {
  const m = rad % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

export function shortestAngleDiff(a: number, b: number): number {
  const diff = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  return diff > Math.PI ? TWO_PI - diff : diff;
}

export function createKnifeHitSimulation(
  config: KnifeHitConfig,
): KnifeHitSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 30);
  const stickPoints = config.stickPoints ?? 15;
  const applePoints = config.applePoints ?? 30;
  const clearBonus = config.clearBonus ?? 35;
  const baseSpinSpeed = Math.max(1, Math.min(4, config.spinSpeed ?? 2.0));
  const collisionPenalty = config.collisionPenalty ?? 10;

  const wheelX = logicalWidth * 0.5;
  const wheelY = 330;
  const wheelRadius = 128;
  const launchX = wheelX;
  const launchY = 825;
  const impactY = wheelY + wheelRadius + 24;
  const flySpeed = 2400;

  let status: KnifeHitStatus = "idle";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let stage = 1;
  let playerStuckInStage = 0;
  let totalStuck = 0;
  let applesSliced = 0;
  let stagesCleared = 0;
  let bounces = 0;
  let wheelAngle = 0;
  let spinDir: -1 | 1 = 1;
  let flyingKnifeY: number | null = null;
  let shakeSec = 0;
  let wheelHitPulseSec = 0;
  let rngState = 0x13579bdf;

  const stuckAngles: number[] = [];
  const appleAngles: number[] = [];
  const bouncingKnives: BouncingKnife[] = [];
  const sparks: KnifeSpark[] = [];
  const popups: KnifePopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const spawnBurst = (x: number, y: number, color: string, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + nextRand() * 0.3;
      const spd = 110 + nextRand() * 240;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        radius: 5 + nextRand() * 5,
        color,
        ageSec: 0,
        maxAgeSec: 0.55,
      });
    }
  };

  const setupStage = (stageNum: number): void => {
    stage = stageNum;
    playerStuckInStage = 0;
    stuckAngles.length = 0;
    appleAngles.length = 0;
    spinDir = stageNum % 2 === 1 ? 1 : -1;

    // Pre-placed knives on stage 2+ (max 2, safely separated)
    const presetCount = stageNum === 1 ? 0 : Math.min(2, stageNum - 1);
    for (let i = 0; i < presetCount; i += 1) {
      stuckAngles.push(normalizeAngle((i * Math.PI) + 0.35));
    }

    // Place 1–2 apples in guaranteed open gaps
    const candidateApples = [Math.PI * 0.5, Math.PI * 1.5, 1.1, 4.3];
    for (const ang of candidateApples) {
      if (appleAngles.length >= (stageNum === 1 ? 2 : 1)) break;
      const clear = stuckAngles.every((sa) => shortestAngleDiff(ang, sa) > 0.55);
      if (clear) appleAngles.push(normalizeAngle(ang));
    }
  };

  const resetInternal = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    totalStuck = 0;
    applesSliced = 0;
    stagesCleared = 0;
    bounces = 0;
    wheelAngle = 0;
    flyingKnifeY = null;
    shakeSec = 0;
    wheelHitPulseSec = 0;
    bouncingKnives.length = 0;
    sparks.length = 0;
    popups.length = 0;
    setupStage(1);
  };

  const resolveImpact = (): KnifeHitEvent => {
    flyingKnifeY = null;
    const localAngle = normalizeAngle(Math.PI * 0.5 - wheelAngle);

    // Check collision with existing stuck knives
    const hitExisting = stuckAngles.some(
      (sa) => shortestAngleDiff(localAngle, sa) < KNIFE_COLLISION_RAD,
    );
    if (hitExisting) {
      bounces += 1;
      combo = 0;
      shakeSec = 0.32;
      const prev = score;
      score = Math.max(0, score - collisionPenalty);
      const appliedDelta = score - prev;
      bouncingKnives.push({
        x: wheelX,
        y: impactY,
        vx: (nextRand() < 0.5 ? -1 : 1) * (240 + nextRand() * 110),
        vy: 380,
        rotation: 0,
        spin: (nextRand() < 0.5 ? -1 : 1) * 12,
        ageSec: 0,
        maxAgeSec: 0.72,
      });
      spawnBurst(wheelX, impactY, "#F43F5E", 10);
      popups.push({
        x: wheelX,
        y: impactY + 24,
        text: `撞刀 -${collisionPenalty}`,
        color: "#FCA5A5",
        ageSec: 0,
        maxAgeSec: 0.78,
      });
      return {
        kind: "bounce",
        penalty: collisionPenalty,
        appliedDelta,
        score,
      };
    }

    // Clean stick!
    stuckAngles.push(localAngle);
    totalStuck += 1;
    playerStuckInStage += 1;
    combo += 1;
    if (combo > maxCombo) maxCombo = combo;
    wheelHitPulseSec = 0.14;

    let appleSliced = false;
    for (let i = appleAngles.length - 1; i >= 0; i -= 1) {
      if (shortestAngleDiff(localAngle, appleAngles[i]!) < APPLE_SLICE_RAD) {
        appleAngles.splice(i, 1);
        appleSliced = true;
        applesSliced += 1;
      }
    }

    const stageCleared = playerStuckInStage >= KNIVES_PER_STAGE;
    const rawPts =
      stickPoints + (appleSliced ? applePoints : 0) + (stageCleared ? clearBonus : 0);
    const prev = score;
    score = Math.min(MAX_SCORE, score + rawPts);
    const appliedDelta = score - prev;

    spawnBurst(
      wheelX,
      impactY - 12,
      appleSliced ? "#FACC15" : "#38BDF8",
      stageCleared ? 18 : appleSliced ? 14 : 8,
    );
    popups.push({
      x: wheelX,
      y: impactY - 40,
      text: stageCleared
        ? `清盘暴击 +${rawPts}`
        : appleSliced
          ? `削苹果 +${rawPts}`
          : `+${rawPts}`,
      color: stageCleared ? "#FDE047" : appleSliced ? "#86EFAC" : "#FFFFFF",
      ageSec: 0,
      maxAgeSec: 0.78,
    });

    const clearedStageNumber = stage;
    if (stageCleared) {
      stagesCleared += 1;
      setupStage(stage + 1);
    }

    return {
      kind: "stick",
      points: rawPts,
      appleSliced,
      stageCleared,
      appliedDelta,
      score,
      combo,
      stage: clearedStageNumber,
    };
  };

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
    throwKnife(): boolean {
      if (status !== "running" || flyingKnifeY !== null) return false;
      flyingKnifeY = launchY;
      return true;
    },
    setWheelStateForTest(input): void {
      wheelAngle = normalizeAngle(input.wheelAngle);
      if (input.stuckAngles) {
        stuckAngles.length = 0;
        for (const a of input.stuckAngles) stuckAngles.push(normalizeAngle(a));
      }
      if (input.appleAngles) {
        appleAngles.length = 0;
        for (const a of input.appleAngles) appleAngles.push(normalizeAngle(a));
      }
      if (input.stuckInStage !== undefined) {
        playerStuckInStage = input.stuckInStage;
      }
    },
    step(dtMs: number): readonly KnifeHitEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      elapsedSec += dt;
      shakeSec = Math.max(0, shakeSec - dt);
      wheelHitPulseSec = Math.max(0, wheelHitPulseSec - dt);

      const speedScale = 1 + Math.min(0.45, (stage - 1) * 0.12);
      wheelAngle = normalizeAngle(wheelAngle + spinDir * baseSpinSpeed * speedScale * dt);

      const events: KnifeHitEvent[] = [];

      if (flyingKnifeY !== null) {
        flyingKnifeY -= flySpeed * dt;
        if (flyingKnifeY <= impactY) {
          events.push(resolveImpact());
        }
      }

      for (let i = bouncingKnives.length - 1; i >= 0; i -= 1) {
        const bk = bouncingKnives[i]!;
        bk.x += bk.vx * dt;
        bk.y += bk.vy * dt;
        bk.vy += 900 * dt;
        bk.rotation += bk.spin * dt;
        bk.ageSec += dt;
        if (bk.ageSec >= bk.maxAgeSec) bouncingKnives.splice(i, 1);
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i]!;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 460 * dt;
        s.ageSec += dt;
        if (s.ageSec >= s.maxAgeSec) sparks.splice(i, 1);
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
          metrics: { totalStuck, applesSliced, stagesCleared, bounces, maxCombo },
        });
      }

      return events;
    },
    getSnapshot(): KnifeHitSnapshot {
      return {
        status,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs: Math.max(0, Math.round((durationSec - elapsedSec) * 1000)),
        score,
        combo,
        maxCombo,
        stage,
        knivesLeftInStage: Math.max(0, KNIVES_PER_STAGE - playerStuckInStage),
        wheelX,
        wheelY,
        wheelRadius,
        wheelAngle,
        stuckAngles,
        appleAngles,
        flyingKnifeY,
        launchX,
        launchY,
        bouncingKnives,
        sparks,
        popups,
        shakeSec,
        wheelHitPulseSec,
      };
    },
  };
}
