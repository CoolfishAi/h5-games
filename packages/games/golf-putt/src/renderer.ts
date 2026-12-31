import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { GolfPuttSkinConfig } from "./manifest.js";
import {
  BALL_RADIUS,
  BUMPER_RADIUS,
  COURSE_BOTTOM,
  COURSE_LEFT,
  COURSE_RIGHT,
  COURSE_TOP,
  HOLE_RADIUS,
  type GolfPuttState,
} from "./simulation.js";

export type GolfPuttBackdropMode = "transparent" | "gradient";

export function resolveGolfPuttBackdropMode(
  skin: GolfPuttSkinConfig,
): GolfPuttBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

export function renderGolfPutt(
  ctx: CanvasRenderingContext2D,
  state: GolfPuttState,
  skin: GolfPuttSkinConfig,
  images?: ReadonlyMap<string, AssetImageLike>,
  particles?: ParticleSystem,
): void {
  const w = 750;
  const h = 900;
  ctx.clearRect(0, 0, w, h);

  const bgImg = images?.get("bgImage");
  if (resolveGolfPuttBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  } else if (isDrawableImage(bgImg)) {
    // Host shell paints bgImage behind transparent canvas; keep outer canvas clear
  }

  ctx.save();

  // Outer timber/gold rail frame
  const courseW = COURSE_RIGHT - COURSE_LEFT;
  const courseH = COURSE_BOTTOM - COURSE_TOP;
  drawRoundedRectPath(
    ctx,
    COURSE_LEFT - 14,
    COURSE_TOP - 14,
    courseW + 28,
    courseH + 28,
    46,
  );
  const frameGrad = ctx.createLinearGradient(
    COURSE_LEFT,
    COURSE_TOP,
    COURSE_RIGHT,
    COURSE_BOTTOM,
  );
  frameGrad.addColorStop(0, skin.themeBgTop);
  frameGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = frameGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Putting green turf
  ctx.save();
  drawRoundedRectPath(ctx, COURSE_LEFT, COURSE_TOP, courseW, courseH, 34);
  const turfGrad = ctx.createLinearGradient(0, COURSE_TOP, 0, COURSE_BOTTOM);
  turfGrad.addColorStop(0, skin.themePrimary);
  turfGrad.addColorStop(1, skin.themeBgTop);
  ctx.fillStyle = turfGrad;
  ctx.fill();
  ctx.clip();

  // Mowed fairway stripes
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  const stripeH = 66;
  for (let y = COURSE_TOP; y < COURSE_BOTTOM; y += stripeH * 2) {
    ctx.fillRect(COURSE_LEFT, y, courseW, stripeH);
  }

  // 45-degree corner bevel blocks
  ctx.fillStyle = skin.accentColor;
  const corners: readonly {
    readonly x: number;
    readonly y: number;
    readonly angle: number;
  }[] = [
    { x: COURSE_LEFT + 14, y: COURSE_TOP + 14, angle: -Math.PI / 4 },
    { x: COURSE_RIGHT - 14, y: COURSE_TOP + 14, angle: Math.PI / 4 },
    { x: COURSE_LEFT + 14, y: COURSE_BOTTOM - 14, angle: Math.PI / 4 },
    { x: COURSE_RIGHT - 14, y: COURSE_BOTTOM - 14, angle: -Math.PI / 4 },
  ];
  for (const c of corners) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    drawRoundedRectPath(ctx, -34, -8, 68, 16, 6);
    ctx.fill();
    ctx.restore();
  }

  // Tee pad marking
  drawRoundedRectPath(ctx, 325, 742, 100, 36, 12);
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
  ctx.stroke();

  // Sand bunker hazard zone
  const sand = state.sandZone;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sand.x, sand.y, sand.radius + 5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(120, 53, 15, 0.35)";
  ctx.fill();
  const sandGrad = ctx.createRadialGradient(
    sand.x - 12,
    sand.y - 12,
    6,
    sand.x,
    sand.y,
    sand.radius,
  );
  sandGrad.addColorStop(0, "#FEF3C7");
  sandGrad.addColorStop(0.65, "#F59E0B");
  sandGrad.addColorStop(1, "#B45309");
  ctx.beginPath();
  ctx.arc(sand.x, sand.y, sand.radius, 0, Math.PI * 2);
  ctx.fillStyle = sandGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(254, 243, 199, 0.75)";
  ctx.stroke();
  ctx.fillStyle = "rgba(120, 53, 15, 0.25)";
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3 + 0.4;
    ctx.beginPath();
    ctx.arc(
      sand.x + Math.cos(a) * (sand.radius * 0.52),
      sand.y + Math.sin(a) * (sand.radius * 0.45),
      3,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();

  ctx.restore(); // end turf clip

  // Inner rail stroke
  drawRoundedRectPath(ctx, COURSE_LEFT, COURSE_TOP, courseW, courseH, 34);
  ctx.lineWidth = 5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Angled deflector wall
  const wall = state.angledWall;
  ctx.save();
  ctx.translate(wall.x, wall.y);
  ctx.rotate(wall.angle);
  drawRoundedRectPath(
    ctx,
    -wall.width / 2 + 3,
    -wall.height / 2 + 5,
    wall.width,
    wall.height,
    8,
  );
  ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
  ctx.fill();
  drawRoundedRectPath(
    ctx,
    -wall.width / 2,
    -wall.height / 2,
    wall.width,
    wall.height,
    8,
  );
  const wallGrad = ctx.createLinearGradient(0, -wall.height / 2, 0, wall.height / 2);
  wallGrad.addColorStop(0, "#FEF08A");
  wallGrad.addColorStop(0.5, skin.accentColor);
  wallGrad.addColorStop(1, "#B45309");
  ctx.fillStyle = wallGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.restore();

  // Center circular bumper
  ctx.save();
  ctx.beginPath();
  ctx.arc(state.bumperX + 4, state.bumperY + 6, BUMPER_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
  ctx.fill();
  const bumpGrad = ctx.createRadialGradient(
    state.bumperX - 8,
    state.bumperY - 8,
    4,
    state.bumperX,
    state.bumperY,
    BUMPER_RADIUS,
  );
  bumpGrad.addColorStop(0, "#FEF08A");
  bumpGrad.addColorStop(0.55, "#EA580C");
  bumpGrad.addColorStop(1, "#9A3412");
  ctx.beginPath();
  ctx.arc(state.bumperX, state.bumperY, BUMPER_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = bumpGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#FEF9C3";
  ctx.stroke();
  ctx.restore();

  // Hole cup & flag
  ctx.save();
  ctx.beginPath();
  ctx.arc(state.holeX, state.holeY, HOLE_RADIUS + 5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(state.holeX, state.holeY, HOLE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "#022C22";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#F8FAFC";
  ctx.stroke();

  const waveOffset = Math.sin(state.elapsedSec * 5) * 4;
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(state.holeX - 2, state.holeY - 94, 4, 94);
  ctx.fillStyle = "#EF4444";
  ctx.beginPath();
  ctx.moveTo(state.holeX + 2, state.holeY - 94);
  ctx.lineTo(state.holeX + 54, state.holeY - 76 + waveOffset);
  ctx.lineTo(state.holeX + 2, state.holeY - 56);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Aiming guide line
  if (!state.moving && state.phase === "playing") {
    const guideTargetX = state.aiming ? state.aimX : state.holeX;
    const guideTargetY = state.aiming ? state.aimY : state.holeY;
    ctx.save();
    ctx.strokeStyle = state.aiming
      ? skin.accentColor
      : "rgba(254, 240, 138, 0.52)";
    ctx.lineWidth = state.aiming ? 4.5 : 3.5;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(state.ballX, state.ballY);
    ctx.lineTo(guideTargetX, guideTargetY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (state.aiming) {
      drawRoundedRectPath(ctx, 215, 864, 320, 16, 8);
      ctx.fillStyle = "rgba(5, 46, 22, 0.85)";
      ctx.fill();
      drawRoundedRectPath(
        ctx,
        218,
        867,
        Math.max(12, 314 * state.aimPower),
        10,
        5,
      );
      const pGrad = ctx.createLinearGradient(218, 0, 532, 0);
      pGrad.addColorStop(0, skin.themePrimary);
      pGrad.addColorStop(1, skin.accentColor);
      ctx.fillStyle = pGrad;
      ctx.fill();
    }
    ctx.restore();
  }

  // Impact rings
  for (const ring of state.rings) {
    const t = 1 - ring.timer / ring.maxTimer;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 20 + t * 38, 0, Math.PI * 2);
    ctx.lineWidth = 4.5 * (1 - t) + 1;
    ctx.strokeStyle = ring.color;
    ctx.stroke();
    ctx.restore();
  }

  // Golf ball with dimple rotation
  ctx.save();
  ctx.beginPath();
  ctx.arc(state.ballX + 4, state.ballY + 5, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
  ctx.fill();

  const ballGrad = ctx.createRadialGradient(
    state.ballX - 5,
    state.ballY - 6,
    2,
    state.ballX,
    state.ballY,
    BALL_RADIUS,
  );
  ballGrad.addColorStop(0, "#FFFFFF");
  ballGrad.addColorStop(0.72, "#F1F5F9");
  ballGrad.addColorStop(1, "#94A3B8");
  ctx.beginPath();
  ctx.arc(state.ballX, state.ballY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = ballGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = state.inSand ? "#F59E0B" : "#CBD5E1";
  ctx.stroke();

  ctx.translate(state.ballX, state.ballY);
  ctx.rotate(state.ballAngle);
  ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
  const dimples: readonly [number, number][] = [
    [-6, -4],
    [5, -6],
    [7, 4],
    [-4, 7],
    [0, 0],
  ];
  for (const [dx, dy] of dimples) {
    ctx.beginPath();
    ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Particles
  particles?.render(ctx);

  // Popups
  for (const p of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(2, 44, 34, 0.85)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 205, 388, 340, 68, 22);
    ctx.fillStyle = "rgba(5, 46, 22, 0.88)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 423);
  }

  ctx.restore();
}
