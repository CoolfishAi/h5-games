import {
  clamp,
  drawImageCover,
  drawRoundedRectPath,
  isDrawableImage,
  lerp,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { PrizeConfig } from "@h5-games/contract";
import { createPhysicsWorld2D, type PhysicsWorld2D } from "@h5-games/physics-2d";
import type { RingTossState } from "./controller.js";
import type { RingTossSkinConfig } from "./manifest.js";

export const RING_TOSS_LOGICAL_WIDTH = 750;
export const RING_TOSS_LOGICAL_HEIGHT = 1000;
export const RING_LAUNCH_X = 375;
export const RING_LAUNCH_Y = 838;

const SUBSTEP_SEC = 1 / 120;
const VELOCITY_SCALE = 1 / 60;
const GRAVITY_SCALE = 0.001;
const RING_BODY_RADIUS = 18;
const WIN_RIM_POST_OFFSET_X = 34;
const WIN_RIM_POST_RADIUS = 8;
const MISS_PEG_RADIUS = 14;
const MAX_TRAIL_POINTS = 16;

export interface RingTossPedestal {
  readonly index: number;
  readonly row: number;
  readonly col: number;
  readonly prize: PrizeConfig;
  readonly x: number;
  readonly y: number;
  readonly pegX: number;
  readonly pegY: number;
  readonly pegRadius: number;
  readonly cardX: number;
  readonly cardY: number;
  readonly cardWidth: number;
  readonly cardHeight: number;
}

export interface RingTossTrailPoint {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export type RingTossPhysicsEvent =
  | {
      readonly kind: "pegHit";
      readonly x: number;
      readonly y: number;
      readonly outcomeKind: "win" | "miss";
      readonly targetIndex: number;
    }
  | {
      readonly kind: "settledWin";
      readonly x: number;
      readonly y: number;
      readonly targetIndex: number;
    }
  | {
      readonly kind: "settledMiss";
      readonly x: number;
      readonly y: number;
      readonly targetIndex: number;
    };

export interface RingTossStageSnapshot {
  readonly phase: RingTossState["kind"];
  readonly outcomeKind: "win" | "miss" | null;
  readonly aimIndex: number;
  readonly targetIndex: number;
  readonly pedestals: readonly RingTossPedestal[];
  readonly ringX: number;
  readonly ringY: number;
  readonly ringVx: number;
  readonly ringVy: number;
  readonly ringAngle: number;
  readonly ringScale: number;
  readonly ringTilt: number;
  readonly ringAlpha: number;
  readonly ringLoopBehindPeg: boolean;
  readonly pegHitCount: number;
  readonly settled: boolean;
  readonly tossElapsedSec: number;
  readonly tossDurationSec: number;
  readonly clockSec: number;
  readonly ringTrail: readonly RingTossTrailPoint[];
}

export interface RingTossPhysicsStageOptions {
  readonly prizes: readonly PrizeConfig[];
  readonly tossDurationMs?: number;
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
}

export interface RingTossPhysicsStage {
  getPedestals(): readonly RingTossPedestal[];
  setAimIndex(index: number): void;
  syncControllerState(state: RingTossState): void;
  step(dtSec: number): readonly RingTossPhysicsEvent[];
  getSnapshot(): RingTossStageSnapshot;
  isAnimating(): boolean;
  destroy(): void;
}

export function shortRingTossPrizeName(name: string): string {
  const clean = name.replace(/^[一二三四五六七八九十]+等奖\s*/, "").trim();
  return clean.length > 5 ? `${clean.slice(0, 5)}…` : clean;
}

export function computeRingTossPedestals(
  prizes: readonly PrizeConfig[],
  logicalWidth = RING_TOSS_LOGICAL_WIDTH,
  logicalHeight = RING_TOSS_LOGICAL_HEIGHT,
): readonly RingTossPedestal[] {
  const count = prizes.length;
  if (count === 0) return [];

  const maxCols = count <= 3 ? count : count <= 6 ? Math.ceil(count / 2) : 4;
  const rows = Math.ceil(count / maxCols);

  const boothLeft = 48;
  const boothRight = logicalWidth - 48;
  const boothTop = 104;
  const boothBottom = Math.min(688, logicalHeight - 310);
  const boothW = boothRight - boothLeft;
  const boothH = boothBottom - boothTop;

  const rowGap = rows > 2 ? 14 : 22;
  const colGap = maxCols >= 4 ? 14 : 20;
  const cardHeight = Math.min(240, Math.floor((boothH - rowGap * (rows - 1)) / rows));
  const pedestals: RingTossPedestal[] = [];

  for (let i = 0; i < count; i += 1) {
    const row = Math.floor(i / maxCols);
    const rowStart = row * maxCols;
    const itemsInRow = Math.min(maxCols, count - rowStart);
    const col = i - rowStart;

    const cardWidth = Math.min(
      196,
      Math.floor((boothW - colGap * (maxCols - 1)) / maxCols),
    );
    const totalRowW = itemsInRow * cardWidth + (itemsInRow - 1) * colGap;
    const startX = boothLeft + (boothW - totalRowW) / 2;

    const totalGridH = rows * cardHeight + (rows - 1) * rowGap;
    const startY = boothTop + (boothH - totalGridH) / 2;

    const cardX = startX + col * (cardWidth + colGap);
    const cardY = startY + row * (cardHeight + rowGap);
    const centerX = cardX + cardWidth / 2;
    const centerY = cardY + cardHeight / 2;
    const pegX = centerX;
    const pegY = cardY + cardHeight * 0.66;

    pedestals.push({
      index: i,
      row,
      col,
      prize: prizes[i]!,
      x: centerX,
      y: centerY,
      pegX,
      pegY,
      pegRadius: maxCols >= 4 ? 12 : 14,
      cardX,
      cardY,
      cardWidth,
      cardHeight,
    });
  }

  return pedestals;
}

export function hitTestRingTossPedestal(
  pedestals: readonly RingTossPedestal[],
  x: number,
  y: number,
): number | null {
  for (const p of pedestals) {
    if (
      x >= p.cardX &&
      x <= p.cardX + p.cardWidth &&
      y >= p.cardY &&
      y <= p.cardY + p.cardHeight
    ) {
      return p.index;
    }
  }
  return null;
}

export function isInsideLaunchRing(x: number, y: number): boolean {
  return Math.hypot(x - RING_LAUNCH_X, y - RING_LAUNCH_Y) <= 104;
}

export function createRingTossPhysicsStage(
  options: RingTossPhysicsStageOptions,
): RingTossPhysicsStage {
  const logicalWidth = options.logicalWidth ?? RING_TOSS_LOGICAL_WIDTH;
  const logicalHeight = options.logicalHeight ?? RING_TOSS_LOGICAL_HEIGHT;
  const tossDurationSec = clamp((options.tossDurationMs ?? 1300) / 1000, 0.7, 3.0);
  const impactSec = clamp(tossDurationSec * 0.58, 0.42, 1.45);
  // Keep vertical apex height consistent across 700ms..3000ms tossDurationMs
  const gravityPxPerSec2 = 2500 / (impactSec * impactSec);
  const gravityY = gravityPxPerSec2 / 1000;

  const pedestals = computeRingTossPedestals(
    options.prizes,
    logicalWidth,
    logicalHeight,
  );

  const world: PhysicsWorld2D = createPhysicsWorld2D({
    gravityX: 0,
    gravityY,
    gravityScale: GRAVITY_SCALE,
    fixedDtMs: SUBSTEP_SEC * 1000,
  });

  let destroyed = false;
  let phase: RingTossState["kind"] = "idle";
  let outcomeKind: "win" | "miss" | null = null;
  let aimIndex = Math.min(1, Math.max(0, pedestals.length - 1));
  let targetIndex = aimIndex;

  let ringX = RING_LAUNCH_X;
  let ringY = RING_LAUNCH_Y;
  let ringVx = 0;
  let ringVy = 0;
  let ringAngle = 0;
  let ringScale = 1.02;
  let ringTilt = 0.58;
  let ringAlpha = 1;
  let ringLoopBehindPeg = false;

  let pegHitCount = 0;
  let settled = false;
  let tossElapsedSec = 0;
  let clockSec = 0;
  let accumSec = 0;
  let trailAccumSec = 0;
  const ringTrail: RingTossTrailPoint[] = [];

  let ringBodyId: number | null = null;
  let activeColliderIds: number[] = [];
  let collidersActivated = false;
  let homingActive = false;
  let missDir: -1 | 1 = 1;
  let pendingEvents: RingTossPhysicsEvent[] = [];

  world.onCollisionStart((pairs) => {
    if (destroyed || ringBodyId === null || phase !== "tossing") return;
    for (const pair of pairs) {
      if (pair.bodyAId !== ringBodyId && pair.bodyBId !== ringBodyId) continue;
      const otherLabel =
        pair.bodyAId === ringBodyId ? pair.labelB : pair.labelA;
      if (otherLabel.startsWith("peg-rim-")) {
        pegHitCount += 1;
        const snap = world.getBody(ringBodyId);
        pendingEvents.push({
          kind: "pegHit",
          x: snap?.x ?? ringX,
          y: snap?.y ?? ringY,
          outcomeKind: outcomeKind === "win" ? "win" : "miss",
          targetIndex,
        });
      }
    }
  });

  const clearColliders = (): void => {
    for (const id of activeColliderIds) {
      world.removeBody(id);
    }
    activeColliderIds = [];
    collidersActivated = false;
  };

  const clearRingAndColliders = (): void => {
    if (ringBodyId !== null) {
      world.removeBody(ringBodyId);
      ringBodyId = null;
    }
    clearColliders();
  };

  const getTargetPedestal = (idx: number): RingTossPedestal | null => {
    if (pedestals.length === 0) return null;
    return pedestals[clamp(idx, 0, pedestals.length - 1)] ?? pedestals[0]!;
  };

  const activateTargetColliders = (target: RingTossPedestal): void => {
    if (collidersActivated || destroyed) return;
    collidersActivated = true;

    if (outcomeKind === "win") {
      // Two rim posts framing the peg so a slightly offset throw brushes the inner edge and clinks in
      activeColliderIds.push(
        world.addCircle({
          x: target.pegX - WIN_RIM_POST_OFFSET_X,
          y: target.pegY - 8,
          radius: WIN_RIM_POST_RADIUS,
          label: "peg-rim-win-left",
          isStatic: true,
          restitution: 0.34,
          friction: 0.2,
        }),
      );
      activeColliderIds.push(
        world.addCircle({
          x: target.pegX + WIN_RIM_POST_OFFSET_X,
          y: target.pegY - 8,
          radius: WIN_RIM_POST_RADIUS,
          label: "peg-rim-win-right",
          isStatic: true,
          restitution: 0.34,
          friction: 0.2,
        }),
      );
    } else {
      // Solid peg cap collider so a rim-glance throw physically ricochets outward
      activeColliderIds.push(
        world.addCircle({
          x: target.pegX,
          y: target.pegY - 8,
          radius: MISS_PEG_RADIUS,
          label: "peg-rim-miss",
          isStatic: true,
          restitution: 0.78,
          friction: 0.14,
        }),
      );
      // Soft side walls so bounced ring stays visible within booth
      activeColliderIds.push(
        world.addRect({
          x: 24,
          y: logicalHeight / 2,
          width: 40,
          height: logicalHeight,
          label: "booth-wall-left",
          isStatic: true,
          restitution: 0.45,
          friction: 0.2,
        }),
      );
      activeColliderIds.push(
        world.addRect({
          x: logicalWidth - 24,
          y: logicalHeight / 2,
          width: 40,
          height: logicalHeight,
          label: "booth-wall-right",
          isStatic: true,
          restitution: 0.45,
          friction: 0.2,
        }),
      );
    }
  };

  const resetToLaunch = (nextAim: number): void => {
    clearRingAndColliders();
    aimIndex = clamp(nextAim, 0, Math.max(0, pedestals.length - 1));
    ringX = RING_LAUNCH_X;
    ringY = RING_LAUNCH_Y;
    ringVx = 0;
    ringVy = 0;
    ringAngle = 0;
    ringScale = 1.02;
    ringTilt = 0.58;
    ringAlpha = 1;
    ringLoopBehindPeg = false;
    pegHitCount = 0;
    settled = false;
    tossElapsedSec = 0;
    homingActive = false;
    ringTrail.length = 0;
    pendingEvents = [];
  };

  const launchToss = (idx: number, kind: "win" | "miss"): void => {
    clearRingAndColliders();
    targetIndex = clamp(idx, 0, Math.max(0, pedestals.length - 1));
    aimIndex = targetIndex;
    outcomeKind = kind;
    pegHitCount = 0;
    settled = false;
    tossElapsedSec = 0;
    accumSec = 0;
    trailAccumSec = 0;
    homingActive = false;
    ringLoopBehindPeg = false;
    ringAlpha = 1;
    ringAngle = 0;
    ringScale = 1.02;
    ringTilt = 0.58;
    ringTrail.length = 0;
    pendingEvents = [];

    const target = getTargetPedestal(targetIndex);
    const pegX = target ? target.pegX : RING_LAUNCH_X;
    const pegY = target ? target.pegY : 320;

    missDir = pegX >= logicalWidth / 2 ? -1 : 1;

    // Slight offset on win brushes the right/left inner rim post for a realistic clink;
    // rim-glance offset on miss strikes the solid peg edge and bounces off!
    const aimOffsetX =
      kind === "win" ? 13 : missDir * 17;
    const aimX = pegX + aimOffsetX;
    const aimY = pegY - 10;

    const vx0 = (aimX - RING_LAUNCH_X) / impactSec;
    const vy0 =
      (aimY -
        RING_LAUNCH_Y -
        0.5 * gravityPxPerSec2 * impactSec * (impactSec + SUBSTEP_SEC)) /
      impactSec;

    ringBodyId = world.addCircle({
      x: RING_LAUNCH_X,
      y: RING_LAUNCH_Y,
      radius: RING_BODY_RADIUS,
      label: "toss-ring",
      restitution: kind === "win" ? 0.35 : 0.78,
      friction: 0.14,
      frictionAir: 0,
      density: 0.002,
    });
    world.setVelocity(ringBodyId, vx0 * VELOCITY_SCALE, vy0 * VELOCITY_SCALE);

    ringX = RING_LAUNCH_X;
    ringY = RING_LAUNCH_Y;
    ringVx = vx0;
    ringVy = vy0;
    ringTrail.push({ x: ringX, y: ringY, scale: ringScale });
  };

  const snapRevealedPose = (idx: number, kind: "win" | "miss"): void => {
    clearRingAndColliders();
    targetIndex = clamp(idx, 0, Math.max(0, pedestals.length - 1));
    outcomeKind = kind;
    const target = getTargetPedestal(targetIndex);
    const pegX = target ? target.pegX : RING_LAUNCH_X;
    const pegY = target ? target.pegY : 320;
    const targetScale = target && target.row === 0 ? 0.62 : 0.68;

    settled = true;
    ringVx = 0;
    ringVy = 0;
    if (kind === "win") {
      ringX = pegX;
      ringY = pegY + 6;
      ringAngle = 0;
      ringScale = targetScale;
      ringTilt = 0.42;
      ringAlpha = 1;
      ringLoopBehindPeg = true;
    } else {
      ringX = clamp(ringX === RING_LAUNCH_X ? pegX + missDir * 56 : ringX, 68, logicalWidth - 68);
      ringY = clamp(ringY === RING_LAUNCH_Y ? pegY + 72 : ringY, 120, logicalHeight - 160);
      ringScale = targetScale * 0.92;
      ringTilt = 0.5;
      ringAlpha = 0.62;
      ringLoopBehindPeg = false;
    }
  };

  return {
    getPedestals(): readonly RingTossPedestal[] {
      return pedestals;
    },
    setAimIndex(index: number): void {
      if (destroyed || phase !== "idle") return;
      aimIndex = clamp(index, 0, Math.max(0, pedestals.length - 1));
    },
    syncControllerState(state: RingTossState): void {
      if (destroyed) return;
      phase = state.kind;
      if (state.kind === "idle") {
        outcomeKind = null;
        resetToLaunch(state.aimIndex);
        return;
      }
      if (state.kind === "requesting") {
        outcomeKind = null;
        aimIndex = clamp(state.aimIndex, 0, Math.max(0, pedestals.length - 1));
        return;
      }
      if (state.kind === "tossing") {
        launchToss(state.targetIndex, state.outcome.kind);
        return;
      }
      // revealed
      snapRevealedPose(state.targetIndex, state.outcome.kind);
    },
    step(dtSec: number): readonly RingTossPhysicsEvent[] {
      if (destroyed) return [];
      const dt = clamp(dtSec, 0, 0.1);
      if (dt <= 0) return [];

      clockSec += dt;
      const emitted: RingTossPhysicsEvent[] = [];

      if (phase !== "tossing" || ringBodyId === null || settled) {
        return emitted;
      }

      const target = getTargetPedestal(targetIndex);
      const pegX = target ? target.pegX : RING_LAUNCH_X;
      const pegY = target ? target.pegY : 320;
      const targetScale = target && target.row === 0 ? 0.62 : 0.68;

      accumSec += dt;
      while (accumSec >= SUBSTEP_SEC - 1e-9) {
        accumSec = Math.max(0, accumSec - SUBSTEP_SEC);
        if (settled || ringBodyId === null) break;

        const progress = clamp(tossElapsedSec / tossDurationSec, 0, 1);

        // Activate peg rim colliders once ring crests apex and descends toward target plane
        if (!collidersActivated && target && tossElapsedSec >= impactSec * 0.72) {
          activateTargetColliders(target);
        }

        // For wins: after passing/grazing the rim, release rim posts and guide smoothly onto the peg
        if (
          outcomeKind === "win" &&
          !homingActive &&
          (tossElapsedSec >= impactSec + 0.045 ||
            (pegHitCount > 0 && tossElapsedSec >= impactSec * 0.88))
        ) {
          homingActive = true;
          clearColliders();
        }

        if (homingActive && ringBodyId !== null) {
          const snapBefore = world.getBody(ringBodyId);
          if (snapBefore) {
            const settleX = pegX;
            const settleY = pegY + 6;
            const dx = settleX - snapBefore.x;
            const dy = settleY - snapBefore.y;
            const desiredVx = dx * 8.5;
            const desiredVy = dy * 8.5;
            const blendedVx = lerp(snapBefore.vx / VELOCITY_SCALE, desiredVx, 0.24);
            const blendedVy = lerp(snapBefore.vy / VELOCITY_SCALE, desiredVy, 0.24);
            world.setVelocity(
              ringBodyId,
              blendedVx * VELOCITY_SCALE,
              blendedVy * VELOCITY_SCALE,
            );
          }
        }

        world.step(SUBSTEP_SEC);
        tossElapsedSec += SUBSTEP_SEC;

        if (pendingEvents.length > 0) {
          emitted.push(...pendingEvents);
          pendingEvents = [];
        }

        const snap = world.getBody(ringBodyId);
        if (snap) {
          ringX = snap.x;
          ringY = snap.y;
          ringVx = snap.vx / VELOCITY_SCALE;
          ringVy = snap.vy / VELOCITY_SCALE;
          ringAngle = homingActive
            ? ringAngle * 0.86
            : snap.angle + (outcomeKind === "miss" && pegHitCount > 0 ? 0.14 : 0);
        }

        const scaleU = clamp(tossElapsedSec / impactSec, 0, 1);
        ringScale = lerp(1.02, targetScale, scaleU);
        ringTilt =
          outcomeKind === "win"
            ? lerp(0.58, 0.42, clamp(progress * 1.15, 0, 1))
            : lerp(0.58, 0.48, scaleU);

        if (outcomeKind === "win" && homingActive) {
          ringLoopBehindPeg = true;
        }

        trailAccumSec += SUBSTEP_SEC;
        if (trailAccumSec >= 0.022 && !homingActive) {
          trailAccumSec = 0;
          ringTrail.push({ x: ringX, y: ringY, scale: ringScale });
          if (ringTrail.length > MAX_TRAIL_POINTS) {
            ringTrail.shift();
          }
        }

        if (outcomeKind === "win") {
          const distToPeg = Math.hypot(ringX - pegX, ringY - (pegY + 6));
          if (
            homingActive &&
            (distToPeg < 7 || tossElapsedSec >= tossDurationSec * 0.86)
          ) {
            ringX = pegX;
            ringY = pegY + 6;
            ringVx = 0;
            ringVy = 0;
            ringAngle = 0;
            ringScale = targetScale;
            ringTilt = 0.42;
            ringLoopBehindPeg = true;
            settled = true;
            clearRingAndColliders();
            emitted.push({
              kind: "settledWin",
              x: pegX,
              y: pegY,
              targetIndex,
            });
            break;
          }
        } else {
          // Miss outcome: let the Matter.js bounce play out and fade softly before tossDurationSec ends
          if (tossElapsedSec >= tossDurationSec * 0.72) {
            const fadeU = clamp(
              (tossElapsedSec - tossDurationSec * 0.72) / (tossDurationSec * 0.24),
              0,
              1,
            );
            ringAlpha = lerp(1, 0.58, fadeU);
          }
          if (
            tossElapsedSec >= tossDurationSec * 0.9 ||
            ringY >= logicalHeight - 120
          ) {
            settled = true;
            clearRingAndColliders();
            emitted.push({
              kind: "settledMiss",
              x: ringX,
              y: ringY,
              targetIndex,
            });
            break;
          }
        }
      }

      return emitted;
    },
    getSnapshot(): RingTossStageSnapshot {
      return {
        phase,
        outcomeKind,
        aimIndex,
        targetIndex,
        pedestals,
        ringX,
        ringY,
        ringVx,
        ringVy,
        ringAngle,
        ringScale,
        ringTilt,
        ringAlpha,
        ringLoopBehindPeg,
        pegHitCount,
        settled,
        tossElapsedSec,
        tossDurationSec,
        clockSec,
        ringTrail,
      };
    },
    isAnimating(): boolean {
      return !destroyed && phase === "tossing" && !settled;
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      ringBodyId = null;
      activeColliderIds = [];
      pendingEvents = [];
      world.destroy();
    },
  };
}

export interface RingTossRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: RingTossStageSnapshot;
  readonly skin: RingTossSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
  readonly particles?: ParticleSystem;
}

function drawRingGraphic(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  tilt: number,
  angle: number,
  alpha: number,
  skin: RingTossSkinConfig,
  ringImg: AssetImageLike | undefined,
): void {
  const rx = 64 * scale;
  const ry = rx * tilt;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft shadow beneath ring
  ctx.beginPath();
  ctx.ellipse(0, 10 * scale, rx * 0.94, ry * 0.86, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(18, 4, 4, 0.42)";
  ctx.lineWidth = Math.max(6, 13 * scale);
  ctx.stroke();

  if (isDrawableImage(ringImg)) {
    const drawW = rx * 2.25;
    const drawH = ry * 2.55;
    ctx.drawImage(ringImg, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    // Festive 3D-shaded ring torus
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(9, 17 * scale);
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -1.5 * scale, rx * 0.98, ry * 0.98, 0, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(3, 5.5 * scale);
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();

    // Specular rim shine
    ctx.beginPath();
    ctx.ellipse(0, -2 * scale, rx * 0.92, ry * 0.92, 0, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = Math.max(2, 3 * scale);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.stroke();
  }

  ctx.restore();
}

function drawGoldenPegTip(
  ctx: CanvasRenderingContext2D,
  pegX: number,
  pegY: number,
  pegRadius: number,
  accentColor: string,
): void {
  // Golden wooden peg shaft & finial cap
  const pegGrad = ctx.createLinearGradient(
    pegX - pegRadius * 0.6,
    pegY,
    pegX + pegRadius * 0.6,
    pegY,
  );
  pegGrad.addColorStop(0, "#92400E");
  pegGrad.addColorStop(0.45, accentColor);
  pegGrad.addColorStop(1, "#78350F");

  drawRoundedRectPath(
    ctx,
    pegX - pegRadius * 0.48,
    pegY - 26,
    pegRadius * 0.96,
    30,
    pegRadius * 0.45,
  );
  ctx.fillStyle = pegGrad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#FEF08A";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pegX, pegY - 25, pegRadius * 0.56, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function renderRingTossCanvas(args: RingTossRenderArgs): void {
  const { ctx, snapshot, skin, images, particles } = args;
  const w = RING_TOSS_LOGICAL_WIDTH;
  const h = RING_TOSS_LOGICAL_HEIGHT;

  ctx.clearRect(0, 0, w, h);

  // Stage backdrop (transparent when page bgImage is active, gradient otherwise)
  if (skin.bgImage.trim().length === 0) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();

  // Main carnival prize booth cabinet
  const boothX = 28;
  const boothY = 26;
  const boothW = w - 56;
  const boothH = 684;

  drawRoundedRectPath(ctx, boothX, boothY, boothW, boothH, 34);
  const boothGrad = ctx.createLinearGradient(0, boothY, 0, boothY + boothH);
  boothGrad.addColorStop(0, skin.themeBgTop);
  boothGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = boothGrad;
  ctx.globalAlpha = 0.92;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.boothAccent;
  ctx.stroke();

  // Festive scalloped temple-fair awning bar across top
  drawRoundedRectPath(ctx, boothX + 8, boothY + 8, boothW - 16, 54, 24);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Warm fairy-light lantern bulbs along awning
  const bulbCount = 11;
  for (let i = 0; i < bulbCount; i += 1) {
    const bx = boothX + 46 + (i / (bulbCount - 1)) * (boothW - 92);
    const by = boothY + 35;
    const twinkle = 0.65 + 0.35 * Math.sin(snapshot.clockSec * 5 + i * 0.9);
    ctx.beginPath();
    ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.globalAlpha = twinkle;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Draw prize pedestals
  const winHighlightIdx =
    (snapshot.phase === "revealed" || snapshot.settled) &&
    snapshot.outcomeKind === "win"
      ? snapshot.targetIndex
      : -1;

  for (const p of snapshot.pedestals) {
    const isHit = p.index === winHighlightIdx;
    const isAimed = snapshot.phase === "idle" && p.index === snapshot.aimIndex;

    ctx.save();
    // Pedestal card body
    drawRoundedRectPath(ctx, p.cardX, p.cardY, p.cardWidth, p.cardHeight, 22);
    ctx.fillStyle = isHit
      ? "rgba(250, 204, 21, 0.24)"
      : "rgba(42, 10, 10, 0.56)";
    ctx.fill();
    ctx.lineWidth = isHit ? 4.5 : isAimed ? 3.5 : 2;
    ctx.strokeStyle = isHit
      ? "#FEF08A"
      : isAimed
        ? skin.accentColor
        : "rgba(250, 204, 21, 0.38)";
    ctx.stroke();

    // Prize thumbnail frame
    const thumbSize = Math.min(p.cardWidth - 36, p.cardHeight * 0.48, 96);
    const thumbX = p.x - thumbSize / 2;
    const thumbY = p.cardY + 14;

    ctx.save();
    drawRoundedRectPath(ctx, thumbX, thumbY, thumbSize, thumbSize, 18);
    ctx.fillStyle = "rgba(255, 251, 235, 0.14)";
    ctx.fill();
    ctx.clip();

    const prizeImg = images.get(`prize-${p.index}`);
    if (isDrawableImage(prizeImg)) {
      drawImageCover(ctx, prizeImg, {
        x: thumbX,
        y: thumbY,
        width: thumbSize,
        height: thumbSize,
      });
    } else {
      // Crisp vector gift / lantern fallback (zero tofu!)
      const cx = thumbX + thumbSize / 2;
      const cy = thumbY + thumbSize / 2;
      ctx.fillStyle = p.prize.kind === "none" ? skin.boothAccent : skin.themePrimary;
      drawRoundedRectPath(ctx, cx - 24, cy - 20, 48, 42, 10);
      ctx.fill();
      ctx.fillStyle = skin.accentColor;
      ctx.fillRect(cx - 5, cy - 20, 10, 42);
      ctx.fillRect(cx - 24, cy - 5, 48, 10);
    }
    ctx.restore();

    drawRoundedRectPath(ctx, thumbX, thumbY, thumbSize, thumbSize, 18);
    ctx.lineWidth = 2;
    ctx.strokeStyle = isHit ? "#FEF08A" : "rgba(254, 240, 138, 0.45)";
    ctx.stroke();

    // Wooden pedestal platform bar
    const barW = p.cardWidth * 0.78;
    const barY = p.pegY + 2;
    drawRoundedRectPath(ctx, p.x - barW / 2, barY, barW, 14, 7);
    const baseGrad = ctx.createLinearGradient(p.x - barW / 2, barY, p.x + barW / 2, barY);
    baseGrad.addColorStop(0, "#92400E");
    baseGrad.addColorStop(0.5, skin.accentColor);
    baseGrad.addColorStop(1, "#92400E");
    ctx.fillStyle = baseGrad;
    ctx.fill();

    // Golden peg base
    drawGoldenPegTip(ctx, p.pegX, p.pegY, p.pegRadius, skin.accentColor);

    // Winning halo pulse
    if (isHit) {
      const pulse = 0.5 + 0.5 * Math.sin(snapshot.clockSec * 7);
      ctx.beginPath();
      ctx.ellipse(p.pegX, p.pegY + 6, 48 + pulse * 8, 18 + pulse * 3, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#FEF08A";
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.55 + pulse * 0.35;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Prize label pill
    const labelText = shortRingTossPrizeName(p.prize.name);
    ctx.font = "800 20px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = isHit ? "#FEF08A" : "#FEF3C7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(labelText, p.x, p.cardY + p.cardHeight - 22);

    ctx.restore();
  }

  // Launch deck zone
  drawRoundedRectPath(ctx, 56, 734, w - 112, 232, 30);
  ctx.fillStyle = "rgba(42, 10, 10, 0.72)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.boothAccent;
  ctx.stroke();

  // Launch pad ellipse
  ctx.beginPath();
  ctx.ellipse(RING_LAUNCH_X, RING_LAUNCH_Y + 26, 98, 28, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(250, 204, 21, 0.16)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(250, 204, 21, 0.4)";
  ctx.stroke();

  // Dotted aim arc when idle
  const aimedPedestal = snapshot.pedestals[snapshot.aimIndex];
  if (snapshot.phase === "idle" && aimedPedestal) {
    ctx.fillStyle = skin.accentColor;
    const ctrlX = (RING_LAUNCH_X + aimedPedestal.pegX) / 2;
    const ctrlY = Math.min(RING_LAUNCH_Y, aimedPedestal.pegY) - 160;
    for (let i = 1; i <= 7; i += 1) {
      const u = i / 8;
      const px =
        (1 - u) * (1 - u) * RING_LAUNCH_X +
        2 * (1 - u) * u * ctrlX +
        u * u * aimedPedestal.pegX;
      const py =
        (1 - u) * (1 - u) * RING_LAUNCH_Y +
        2 * (1 - u) * u * ctrlY +
        u * u * aimedPedestal.pegY;
      ctx.globalAlpha = 0.72 - u * 0.36;
      ctx.beginPath();
      ctx.arc(px, py, 6.5 - u * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Ring motion trail during toss
  if (snapshot.phase === "tossing" && snapshot.ringTrail.length > 1) {
    for (let i = 0; i < snapshot.ringTrail.length; i += 1) {
      const pt = snapshot.ringTrail[i]!;
      const ratio = (i + 1) / snapshot.ringTrail.length;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 12 * pt.scale * ratio, 0, Math.PI * 2);
      ctx.fillStyle = skin.accentColor;
      ctx.globalAlpha = ratio * 0.32;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Active ring graphic (ready, flying, or settled)
  const ringImg = images.get("ringImage");
  const idleHoverY =
    snapshot.phase === "idle"
      ? Math.sin(snapshot.clockSec * 3.8) * 5
      : snapshot.phase === "requesting"
        ? 10
        : 0;
  drawRingGraphic(
    ctx,
    snapshot.ringX,
    snapshot.ringY + idleHoverY,
    snapshot.ringScale,
    snapshot.ringTilt,
    snapshot.ringAngle,
    snapshot.ringAlpha,
    skin,
    ringImg,
  );

  // When a winning ring loops onto the target peg, re-draw the golden peg tip in front for authentic 2.5D depth
  if (snapshot.ringLoopBehindPeg && snapshot.outcomeKind === "win") {
    const winPed = snapshot.pedestals[snapshot.targetIndex];
    if (winPed) {
      drawGoldenPegTip(
        ctx,
        winPed.pegX,
        winPed.pegY,
        winPed.pegRadius,
        skin.accentColor,
      );
    }
  }

  // Particle bursts (rim clink sparks + golden win celebration)
  particles?.render(ctx);

  // Status tip ribbon at bottom of launch deck
  const statusText =
    snapshot.phase === "idle"
      ? "点击任意奖品或彩环即可抛圈"
      : snapshot.phase === "requesting"
        ? "蓄力瞄准中..."
        : snapshot.phase === "tossing"
          ? "彩环划弧飞出中..."
          : snapshot.outcomeKind === "win"
            ? "精准套中好礼！再次点击可继续抛环"
            : "差一点点，点击彩环再来一圈！";

  drawRoundedRectPath(ctx, 135, 910, 480, 42, 21);
  ctx.fillStyle = "rgba(69, 10, 10, 0.86)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
  ctx.stroke();

  ctx.font = "700 22px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillStyle = "#FDE68A";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(statusText, w / 2, 931);

  ctx.restore();
}
