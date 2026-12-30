export type JumpHopStatus = "idle" | "running" | "paused" | "finished";
export type JumperPhase = "standing" | "charging" | "jumping" | "respawning";

export interface JumpPlatform {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly colorVariant: 0 | 1 | 2;
}

export interface JumpPopup {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly color: string;
  ageSec: number;
  readonly maxAgeSec: number;
}

export type JumpHopEvent =
  | {
      readonly kind: "landed";
      readonly center: boolean;
      readonly points: number;
      readonly appliedDelta: number;
      readonly score: number;
      readonly combo: number;
    }
  | {
      readonly kind: "fell";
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

export interface JumpHopConfig {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly durationSec?: number;
  readonly landPoints?: number;
  readonly centerPoints?: number;
  readonly chargeSpeed?: number;
}

export interface JumpHopSnapshot {
  readonly status: JumpHopStatus;
  readonly jumperPhase: JumperPhase;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly durationSec: number;
  readonly elapsedSec: number;
  readonly remainingMs: number;
  readonly score: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly platforms: readonly JumpPlatform[];
  readonly currentPlatformIndex: number;
  readonly cameraX: number;
  readonly cameraY: number;
  readonly mascotX: number;
  readonly mascotY: number;
  readonly mascotArcHeight: number;
  readonly squish: number;
  readonly chargeRatio: number;
  readonly popups: readonly JumpPopup[];
}

export interface JumpHopSimulation {
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  beginCharge(): boolean;
  releaseJump(): boolean;
  step(dtMs: number): readonly JumpHopEvent[];
  getSnapshot(): JumpHopSnapshot;
}

const MAX_SCORE = 2000;
const JUMP_DURATION_SEC = 0.44;
const RESPAWN_DURATION_SEC = 0.34;
const FALL_PENALTY = 5;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function createJumpHopSimulation(
  config: JumpHopConfig,
): JumpHopSimulation {
  const logicalWidth = config.logicalWidth ?? 750;
  const logicalHeight = config.logicalHeight ?? 1000;
  const durationSec = Math.max(5, config.durationSec ?? 30);
  const landPoints = config.landPoints ?? 15;
  const centerPoints = config.centerPoints ?? 30;
  const chargeSpeed = config.chargeSpeed ?? 420;

  let status: JumpHopStatus = "idle";
  let jumperPhase: JumperPhase = "standing";
  let elapsedSec = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let jumpsLanded = 0;
  let centerHits = 0;
  let falls = 0;

  let platforms: JumpPlatform[] = [];
  let currentPlatformIndex = 0;
  let nextPlatformId = 1;
  let rngState = 0x517cc1b7;

  let cameraX = 0;
  let cameraY = 0;
  let mascotX = 0;
  let mascotY = 0;
  let mascotArcHeight = 0;
  let squish = 0;
  let chargeSec = 0;

  let jumpFromX = 0;
  let jumpFromY = 0;
  let jumpToX = 0;
  let jumpToY = 0;
  let jumpTimeSec = 0;
  let respawnTimeSec = 0;
  const popups: JumpPopup[] = [];

  const nextRand = (): number => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const spawnNextPlatform = (): void => {
    const prev = platforms[platforms.length - 1]!;
    const dir = platforms.length % 2 === 1 ? 1 : -1;
    const dist = 165 + nextRand() * 115;
    const angle = dir > 0 ? -Math.PI * 0.22 : -Math.PI * 0.78;
    const radius = 64 + nextRand() * 14;
    platforms.push({
      id: nextPlatformId++,
      x: prev.x + Math.cos(angle) * dist,
      y: prev.y + Math.sin(angle) * dist,
      radius,
      colorVariant: (nextPlatformId % 3) as 0 | 1 | 2,
    });
  };

  const desiredCameraForCurrent = (): { x: number; y: number } => {
    const cur = platforms[currentPlatformIndex]!;
    const next = platforms[currentPlatformIndex + 1]!;
    const midX = (cur.x + next.x) * 0.5;
    const midY = (cur.y + next.y) * 0.5;
    return {
      x: midX - logicalWidth * 0.5,
      y: midY - logicalHeight * 0.58,
    };
  };

  const resetAll = (): void => {
    elapsedSec = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    jumpsLanded = 0;
    centerHits = 0;
    falls = 0;
    nextPlatformId = 1;
    rngState = 0x517cc1b7;
    platforms = [{ id: nextPlatformId++, x: 0, y: 0, radius: 74, colorVariant: 0 }];
    spawnNextPlatform();
    spawnNextPlatform();
    currentPlatformIndex = 0;
    mascotX = 0;
    mascotY = 0;
    mascotArcHeight = 0;
    squish = 0;
    chargeSec = 0;
    jumperPhase = "standing";
    popups.length = 0;
    const cam = desiredCameraForCurrent();
    cameraX = cam.x;
    cameraY = cam.y;
  };

  resetAll();

  return {
    start(): void {
      resetAll();
      status = "running";
    },
    pause(): void {
      if (status === "running") {
        status = "paused";
        if (jumperPhase === "charging") {
          jumperPhase = "standing";
          chargeSec = 0;
          squish = 0;
        }
      }
    },
    resume(): void {
      if (status === "paused") status = "running";
    },
    reset(): void {
      resetAll();
      status = "idle";
    },
    beginCharge(): boolean {
      if (status !== "running" || jumperPhase !== "standing") return false;
      jumperPhase = "charging";
      chargeSec = 0;
      squish = 0;
      return true;
    },
    releaseJump(): boolean {
      if (status !== "running" || jumperPhase !== "charging") return false;
      const cur = platforms[currentPlatformIndex]!;
      const next = platforms[currentPlatformIndex + 1]!;
      const dx = next.x - cur.x;
      const dy = next.y - cur.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      const travelDist = clamp(chargeSec * chargeSpeed, 30, 440);

      jumpFromX = mascotX;
      jumpFromY = mascotY;
      jumpToX = mascotX + ux * travelDist;
      jumpToY = mascotY + uy * travelDist;
      jumpTimeSec = 0;
      squish = 0;
      chargeSec = 0;
      jumperPhase = "jumping";
      return true;
    },
    step(dtMs: number): readonly JumpHopEvent[] {
      if (status !== "running") return [];
      const dt = Math.max(0, dtMs) / 1000;
      elapsedSec += dt;

      // Smooth camera follow
      const targetCam = desiredCameraForCurrent();
      const lerp = Math.min(1, dt * 6);
      cameraX += (targetCam.x - cameraX) * lerp;
      cameraY += (targetCam.y - cameraY) * lerp;

      for (let i = popups.length - 1; i >= 0; i -= 1) {
        const p = popups[i]!;
        p.ageSec += dt;
        if (p.ageSec >= p.maxAgeSec) popups.splice(i, 1);
      }

      const events: JumpHopEvent[] = [];

      if (jumperPhase === "charging") {
        chargeSec = Math.min(1.2, chargeSec + dt);
        squish = clamp(chargeSec / 0.85, 0, 1);
      } else if (jumperPhase === "jumping") {
        jumpTimeSec += dt;
        const u = clamp(jumpTimeSec / JUMP_DURATION_SEC, 0, 1);
        mascotX = jumpFromX + (jumpToX - jumpFromX) * u;
        mascotY = jumpFromY + (jumpToY - jumpFromY) * u;
        mascotArcHeight = Math.sin(u * Math.PI) * 145;

        if (u >= 1) {
          mascotX = jumpToX;
          mascotY = jumpToY;
          mascotArcHeight = 0;
          const cur = platforms[currentPlatformIndex]!;
          const next = platforms[currentPlatformIndex + 1]!;
          const distToNext = Math.hypot(mascotX - next.x, mascotY - next.y);
          const distToCur = Math.hypot(mascotX - cur.x, mascotY - cur.y);

          if (distToNext <= next.radius + 14) {
            const isCenter = distToNext <= 22;
            jumpsLanded += 1;
            if (isCenter) centerHits += 1;
            combo += 1;
            if (combo > maxCombo) maxCombo = combo;
            const streakBonus = isCenter && combo >= 2 ? 5 : 0;
            const rawGain = (isCenter ? centerPoints : landPoints) + streakBonus;
            const prev = score;
            score = Math.min(MAX_SCORE, score + rawGain);
            const appliedDelta = score - prev;
            currentPlatformIndex += 1;
            spawnNextPlatform();
            // Keep platform history compact
            if (currentPlatformIndex > 4) {
              platforms.shift();
              currentPlatformIndex -= 1;
            }
            jumperPhase = "standing";
            popups.push({
              x: mascotX,
              y: mascotY - 72,
              text: isCenter ? `完美落心 +${rawGain}` : `稳稳着陆 +${rawGain}`,
              color: isCenter ? "#FDE047" : "#FFFFFF",
              ageSec: 0,
              maxAgeSec: 0.85,
            });
            events.push({
              kind: "landed",
              center: isCenter,
              points: rawGain,
              appliedDelta,
              score,
              combo,
            });
          } else if (distToCur <= cur.radius * 0.92 && distToNext > next.radius + 14) {
            // Stayed on current block — gentle hop, no fall penalty
            jumperPhase = "standing";
          } else {
            // Fell off — deduct -5 (floored at 0), reset combo, safe respawn on current block
            falls += 1;
            combo = 0;
            const prev = score;
            score = Math.max(0, score - FALL_PENALTY);
            const appliedDelta = score - prev;
            jumperPhase = "respawning";
            respawnTimeSec = 0;
            popups.push({
              x: mascotX,
              y: mascotY - 40,
              text: `踩空 -${FALL_PENALTY}`,
              color: "#FCA5A5",
              ageSec: 0,
              maxAgeSec: 0.78,
            });
            events.push({
              kind: "fell",
              penalty: FALL_PENALTY,
              appliedDelta,
              score,
            });
          }
        }
      } else if (jumperPhase === "respawning") {
        respawnTimeSec += dt;
        if (respawnTimeSec >= RESPAWN_DURATION_SEC) {
          const cur = platforms[currentPlatformIndex]!;
          mascotX = cur.x;
          mascotY = cur.y;
          mascotArcHeight = 0;
          jumperPhase = "standing";
        }
      }

      if (elapsedSec >= durationSec) {
        status = "finished";
        const durationMs = Math.round(elapsedSec * 1000);
        events.push({
          kind: "finish",
          score,
          durationMs,
          metrics: { jumpsLanded, centerHits, falls, maxCombo },
        });
      }

      return events;
    },
    getSnapshot(): JumpHopSnapshot {
      return {
        status,
        jumperPhase,
        logicalWidth,
        logicalHeight,
        durationSec,
        elapsedSec,
        remainingMs: Math.max(0, Math.round((durationSec - elapsedSec) * 1000)),
        score,
        combo,
        maxCombo,
        platforms,
        currentPlatformIndex,
        cameraX,
        cameraY,
        mascotX,
        mascotY,
        mascotArcHeight,
        squish,
        chargeRatio: clamp(chargeSec / 1.0, 0, 1),
        popups,
      };
    },
  };
}
