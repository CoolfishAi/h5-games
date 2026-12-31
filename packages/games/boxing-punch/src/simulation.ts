import { clamp } from "@h5-games/canvas-kit";

export type BoxingPhase = "idle" | "playing" | "paused" | "ended";
export type PunchSide = "left" | "right" | "center";
export type PunchGrade = "perfect" | "good" | "miss";

export interface PunchTargetCue {
  readonly id: number;
  readonly side: PunchSide;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly durationSec: number;
  elapsed: number;
  resolved: boolean;
}

export interface GloveStrikeAnim {
  readonly side: PunchSide;
  readonly targetX: number;
  readonly targetY: number;
  readonly grade: PunchGrade;
  timer: number;
  maxTimer: number;
}

export interface BoxingRingWave {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  timer: number;
  maxTimer: number;
}

export interface BoxingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  maxTimer: number;
}

export interface BoxingBurstPoint {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly major: boolean;
}

export interface PunchActionResult {
  readonly grade: PunchGrade;
  readonly scoreDelta: number;
  readonly hitX: number;
  readonly hitY: number;
  readonly feverMultiplier: number;
}

export interface BoxingStepResult {
  readonly missedCues: number;
  readonly ended: boolean;
}

export const BAG_PIVOT_X = 375;
export const BAG_PIVOT_Y = 92;
export const BAG_CENTER_OFFSET_Y = 335;
export const SWEET_SPOT_PROGRESS = 0.78;
export const PERFECT_WINDOW = 0.12;
export const GOOD_WINDOW = 0.25;
export const MAX_ACTIVE_CUES = 4;
export const MAX_SCORE = 2000;

export class BoxingPunchSimulation {
  phase: BoxingPhase = "idle";
  score = 0;
  combo = 0;
  maxCombo = 0;
  elapsedSec = 0;
  durationSec: number;
  bagAngle = 0;
  bagAngularVel = 0;
  bagSquash = 0;
  bagFlashTimer = 0;
  shakeTimer = 0;
  cues: PunchTargetCue[] = [];
  strikes: GloveStrikeAnim[] = [];
  rings: BoxingRingWave[] = [];
  popups: BoxingPopup[] = [];
  bannerText = "";
  bannerTimer = 0;

  private nextCueId = 1;
  private spawnTimer = 0;
  private destroyed = false;
  private readonly rng: () => number;

  constructor(durationSec = 30, rng: () => number = Math.random) {
    this.durationSec = Math.max(5, durationSec);
    this.rng = rng;
  }

  getFeverMultiplier(): number {
    if (this.combo >= 10) return 2;
    if (this.combo >= 5) return 1.5;
    return 1;
  }

  getBagWorldPoint(localOffsetX: number, localOffsetY: number): {
    readonly x: number;
    readonly y: number;
  } {
    const cos = Math.cos(this.bagAngle);
    const sin = Math.sin(this.bagAngle);
    const dy = BAG_CENTER_OFFSET_Y + localOffsetY;
    return {
      x: BAG_PIVOT_X + localOffsetX * cos - dy * sin,
      y: BAG_PIVOT_Y + localOffsetX * sin + dy * cos,
    };
  }

  private addScore(points: number): number {
    const gain = Math.max(0, Math.min(MAX_SCORE - this.score, Math.round(points)));
    this.score = clamp(this.score + gain, 0, MAX_SCORE);
    return gain;
  }

  private spawnCue(sideOverride?: PunchSide): void {
    if (this.cues.length >= MAX_ACTIVE_CUES) return;
    const roll = this.rng();
    const side: PunchSide =
      sideOverride ?? (roll < 0.42 ? "left" : roll < 0.84 ? "right" : "center");
    const offsetX = side === "left" ? -68 : side === "right" ? 68 : 0;
    const offsetY =
      side === "center" ? -12 : -55 + Math.floor(this.rng() * 3) * 52;
    const speedFactor = Math.min(0.28, this.combo * 0.018);
    const durationSec = Math.max(0.76, 1.06 - speedFactor);

    this.cues.push({
      id: this.nextCueId++,
      side,
      offsetX,
      offsetY,
      durationSec,
      elapsed: 0,
      resolved: false,
    });
  }

  start(): void {
    if (this.destroyed) return;
    this.phase = "playing";
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.elapsedSec = 0;
    this.bagAngle = 0;
    this.bagAngularVel = 0;
    this.bagSquash = 0;
    this.bagFlashTimer = 0;
    this.shakeTimer = 0;
    this.cues = [];
    this.strikes = [];
    this.rings = [];
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.spawnTimer = 0.25;
    // Immediately present an inviting opening cue
    this.spawnCue("left");
  }

  pause(): void {
    if (this.phase === "playing") {
      this.phase = "paused";
    }
  }

  resume(): void {
    if (this.phase === "paused" && !this.destroyed) {
      this.phase = "playing";
    }
  }

  reset(): void {
    if (this.destroyed) return;
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.elapsedSec = 0;
    this.bagAngle = 0;
    this.bagAngularVel = 0;
    this.bagSquash = 0;
    this.bagFlashTimer = 0;
    this.shakeTimer = 0;
    this.cues = [];
    this.strikes = [];
    this.rings = [];
    this.popups = [];
    this.bannerText = "";
    this.bannerTimer = 0;
    this.spawnTimer = 0;
  }

  punch(side: PunchSide): PunchActionResult {
    const defaultTarget = this.getBagWorldPoint(
      side === "left" ? -62 : side === "right" ? 62 : 0,
      0,
    );
    if (this.destroyed || this.phase !== "playing") {
      return {
        grade: "miss",
        scoreDelta: 0,
        hitX: defaultTarget.x,
        hitY: defaultTarget.y,
        feverMultiplier: 1,
      };
    }

    // Find best matching active cue closest to sweet spot
    let bestIndex = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.cues.length; i += 1) {
      const cue = this.cues[i]!;
      if (cue.resolved) continue;
      const sideMatches =
        cue.side === side ||
        cue.side === "center" ||
        (side === "center" && this.cues.every((c) => c.side !== "center"));
      if (!sideMatches) continue;
      const progress = cue.elapsed / cue.durationSec;
      const dist = Math.abs(progress - SWEET_SPOT_PROGRESS);
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
      }
    }

    if (bestIndex === -1 || bestDist > GOOD_WINDOW) {
      this.combo = 0;
      this.shakeTimer = 0.16;
      this.strikes.push({
        side,
        targetX: defaultTarget.x,
        targetY: defaultTarget.y,
        grade: "miss",
        timer: 0.18,
        maxTimer: 0.18,
      });
      this.popups.push({
        x: defaultTarget.x,
        y: defaultTarget.y - 24,
        text: "MISS",
        color: "#94A3B8",
        timer: 0.45,
        maxTimer: 0.45,
      });
      return {
        grade: "miss",
        scoreDelta: 0,
        hitX: defaultTarget.x,
        hitY: defaultTarget.y,
        feverMultiplier: 1,
      };
    }

    const cue = this.cues[bestIndex]!;
    cue.resolved = true;
    this.cues.splice(bestIndex, 1);

    const grade: PunchGrade = bestDist <= PERFECT_WINDOW ? "perfect" : "good";
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    const feverMultiplier = this.getFeverMultiplier();
    const basePoints =
      cue.side === "center"
        ? grade === "perfect"
          ? 28
          : 15
        : grade === "perfect"
          ? 20
          : 10;
    const scoreDelta = this.addScore(basePoints * feverMultiplier);

    const hitPt = this.getBagWorldPoint(cue.offsetX, cue.offsetY);
    const recoilDir = side === "left" ? 1 : side === "right" ? -1 : this.bagAngle >= 0 ? -1 : 1;
    this.bagAngularVel += recoilDir * (grade === "perfect" ? 2.4 : 1.5);
    this.bagSquash = grade === "perfect" ? 0.18 : 0.11;
    this.bagFlashTimer = 0.14;
    if (grade === "perfect") {
      this.shakeTimer = 0.12;
    }

    const visualSide: PunchSide = side === "center" ? cue.side : side;
    this.strikes.push({
      side: visualSide,
      targetX: hitPt.x,
      targetY: hitPt.y,
      grade,
      timer: 0.22,
      maxTimer: 0.22,
    });
    this.rings.push({
      x: hitPt.x,
      y: hitPt.y,
      color: grade === "perfect" ? "#FACC15" : "#38BDF8",
      timer: 0.32,
      maxTimer: 0.32,
    });
    this.popups.push({
      x: clamp(hitPt.x, 140, 610),
      y: clamp(hitPt.y - 26, 160, 650),
      text:
        grade === "perfect"
          ? `PERFECT +${scoreDelta}`
          : `GOOD +${scoreDelta}`,
      color: grade === "perfect" ? "#FDE047" : "#7DD3FC",
      timer: 0.65,
      maxTimer: 0.65,
    });

    if (this.combo === 5) {
      this.bannerText = "燃拳狂潮 ×1.5!";
      this.bannerTimer = 0.85;
    } else if (this.combo === 10) {
      this.bannerText = "极限暴击 ×2.0!";
      this.bannerTimer = 0.95;
    }

    return {
      grade,
      scoreDelta,
      hitX: hitPt.x,
      hitY: hitPt.y,
      feverMultiplier,
    };
  }

  step(dtSec: number): BoxingStepResult {
    if (this.destroyed || this.phase !== "playing") {
      return { missedCues: 0, ended: false };
    }

    const dt = clamp(dtSec, 0, 0.05);
    if (dt <= 0) {
      return { missedCues: 0, ended: false };
    }

    this.elapsedSec += dt;
    this.bagFlashTimer = Math.max(0, this.bagFlashTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.bagSquash = Math.max(0, this.bagSquash - dt * 1.15);

    // Damped pendulum physics for heavy bag recoil
    const springK = 22;
    const damping = 5.4;
    const angularAcc = -springK * this.bagAngle - damping * this.bagAngularVel;
    this.bagAngularVel += angularAcc * dt;
    this.bagAngle = clamp(this.bagAngle + this.bagAngularVel * dt, -0.34, 0.34);

    // Spawn pacing accelerates smoothly with combo & time
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnCue();
      const pacing = Math.max(0.46, 0.72 - this.elapsedSec * 0.006);
      this.spawnTimer = pacing;
    }

    let missedCues = 0;
    for (let i = this.cues.length - 1; i >= 0; i -= 1) {
      const cue = this.cues[i]!;
      cue.elapsed += dt;
      if (cue.elapsed / cue.durationSec > SWEET_SPOT_PROGRESS + GOOD_WINDOW) {
        this.cues.splice(i, 1);
        missedCues += 1;
        this.combo = 0;
      }
    }

    for (let i = this.strikes.length - 1; i >= 0; i -= 1) {
      const s = this.strikes[i]!;
      s.timer -= dt;
      if (s.timer <= 0) this.strikes.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.timer -= dt;
      if (r.timer <= 0) this.rings.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i]!;
      p.timer -= dt;
      p.y -= 52 * dt;
      if (p.timer <= 0) this.popups.splice(i, 1);
    }

    if (this.elapsedSec >= this.durationSec) {
      this.phase = "ended";
      return { missedCues, ended: true };
    }

    return { missedCues, ended: false };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.phase = "ended";
    this.cues = [];
    this.strikes = [];
    this.rings = [];
    this.popups = [];
  }
}
