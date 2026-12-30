import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { BilliardsShotSkinConfig } from "./manifest.js";
import {
  BILLIARDS_POCKETS,
  TABLE_BOTTOM,
  TABLE_LEFT,
  TABLE_RIGHT,
  TABLE_TOP,
  type BilliardsBall,
  type BilliardsShotState,
} from "./simulation.js";

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: BilliardsBall,
  skin: BilliardsShotSkinConfig,
  img?: AssetImageLike,
): void {
  // Drop shadow
  ctx.beginPath();
  ctx.arc(ball.x + 4, ball.y + 5, ball.r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
  ctx.fill();

  if (ball.golden && img) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r + 3, 0, Math.PI * 2);
    ctx.strokeStyle = "#FDE047";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img as CanvasImageSource, ball.x - ball.r, ball.y - ball.r, ball.r * 2, ball.r * 2);
    ctx.restore();
    return;
  }

  ctx.save();
  const grad = ctx.createRadialGradient(
    ball.x - ball.r * 0.32,
    ball.y - ball.r * 0.35,
    ball.r * 0.12,
    ball.x,
    ball.y,
    ball.r,
  );
  if (ball.isCue) {
    grad.addColorStop(0, "#FFFFFF");
    grad.addColorStop(0.75, "#E2E8F0");
    grad.addColorStop(1, "#94A3B8");
  } else if (ball.golden) {
    grad.addColorStop(0, "#FEF9C3");
    grad.addColorStop(0.55, "#FACC15");
    grad.addColorStop(1, "#B45309");
  } else {
    grad.addColorStop(0, "#FFFFFF");
    grad.addColorStop(0.28, ball.color);
    grad.addColorStop(1, "#0F172A");
  }
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  if (ball.golden) {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
  }

  if (!ball.isCue) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fill();
    ctx.fillStyle = "#0F172A";
    ctx.font = "900 13px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ball.numberLabel, ball.x, ball.y + 0.5);
  }
  ctx.restore();
}

export function renderBilliardsShot(
  ctx: CanvasRenderingContext2D,
  state: BilliardsShotState,
  skin: BilliardsShotSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  // Outer neon-edged wooden table frame
  ctx.save();
  drawRoundedRectPath(ctx, 56, 70, 638, 760, 42);
  const frameGrad = ctx.createLinearGradient(56, 70, 694, 830);
  frameGrad.addColorStop(0, "#1E293B");
  frameGrad.addColorStop(0.5, "#0F172A");
  frameGrad.addColorStop(1, "#07151C");
  ctx.fillStyle = frameGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Felt playing surface
  const tableW = TABLE_RIGHT - TABLE_LEFT;
  const tableH = TABLE_BOTTOM - TABLE_TOP;
  drawRoundedRectPath(ctx, TABLE_LEFT, TABLE_TOP, tableW, tableH, 24);
  const feltGrad = ctx.createLinearGradient(TABLE_LEFT, TABLE_TOP, TABLE_LEFT, TABLE_BOTTOM);
  feltGrad.addColorStop(0, skin.themeBgTop);
  feltGrad.addColorStop(1, "#042F2E");
  ctx.fillStyle = feltGrad;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Table markings: baulk line, center spot, rack spot
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TABLE_LEFT + 18, 648);
  ctx.lineTo(TABLE_RIGHT - 18, 648);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(375, 450, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(375, 302, 5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fill();

  // Rail diamond sights
  ctx.fillStyle = skin.accentColor;
  const sideYs = [225, 338, 562, 675];
  for (const y of sideYs) {
    ctx.beginPath();
    ctx.arc(78, y, 4, 0, Math.PI * 2);
    ctx.arc(672, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const endXs = [238, 375, 512];
  for (const x of endXs) {
    ctx.beginPath();
    ctx.arc(x, 92, 4, 0, Math.PI * 2);
    ctx.arc(x, 808, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6 pockets
  for (const pocket of BILLIARDS_POCKETS) {
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r + 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(34, 211, 238, 0.28)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r, 0, Math.PI * 2);
    ctx.fillStyle = "#020617";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
  }

  // Aiming sightline & cue stick
  const cue = state.balls[0];
  if (cue && !cue.pocketed && !state.shotInProgress && state.phase === "playing") {
    const cos = Math.cos(state.aimAngle);
    const sin = Math.sin(state.aimAngle);
    const guideLen = state.aiming ? 210 + state.aimPower * 220 : 185;

    ctx.save();
    ctx.strokeStyle = state.aiming ? skin.accentColor : "rgba(34, 211, 238, 0.55)";
    ctx.lineWidth = state.aiming ? 4 : 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(cue.x + cos * (cue.r + 4), cue.y + sin * (cue.r + 4));
    ctx.lineTo(cue.x + cos * guideLen, cue.y + sin * guideLen);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cue stick behind cue ball
    const pullback = 28 + state.aimPower * 52;
    const stickStartX = cue.x - cos * pullback;
    const stickStartY = cue.y - sin * pullback;
    const stickEndX = cue.x - cos * (pullback + 175);
    const stickEndY = cue.y - sin * (pullback + 175);
    ctx.lineCap = "round";
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#F59E0B";
    ctx.beginPath();
    ctx.moveTo(stickStartX, stickStartY);
    ctx.lineTo(stickEndX, stickEndY);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#FEF3C7";
    ctx.beginPath();
    ctx.moveTo(stickStartX, stickStartY);
    ctx.lineTo(cue.x - cos * (pullback + 16), cue.y - sin * (pullback + 16));
    ctx.stroke();

    // Power meter bar at bottom rail
    if (state.aiming) {
      drawRoundedRectPath(ctx, 215, 842, 320, 18, 9);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fill();
      drawRoundedRectPath(ctx, 218, 845, Math.max(12, 314 * state.aimPower), 12, 6);
      const pGrad = ctx.createLinearGradient(218, 0, 532, 0);
      pGrad.addColorStop(0, skin.themePrimary);
      pGrad.addColorStop(1, skin.accentColor);
      ctx.fillStyle = pGrad;
      ctx.fill();
    }
    ctx.restore();
  }

  // Pocket rings
  for (const ring of state.rings) {
    const t = 1 - ring.timer / ring.maxTimer;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 26 + t * 44, 0, Math.PI * 2);
    ctx.lineWidth = 5 * (1 - t) + 1;
    ctx.strokeStyle = ring.color;
    ctx.stroke();
    ctx.restore();
  }

  // Balls
  for (const ball of state.balls) {
    if (ball.pocketed) continue;
    drawBall(ctx, ball, skin, img);
  }

  // Scratch flash
  if (state.cueFlashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.32, state.cueFlashTimer * 0.65);
    drawRoundedRectPath(ctx, TABLE_LEFT, TABLE_TOP, tableW, tableH, 24);
    ctx.fillStyle = "#F43F5E";
    ctx.fill();
    ctx.restore();
  }

  // Floating popups
  for (const p of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(2, 6, 23, 0.85)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 195, 412, 360, 72, 24);
    ctx.fillStyle = "rgba(7, 21, 28, 0.88)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 449);
  }

  // Subtle helper prompt while idle/ready-to-shoot
  if (state.phase === "playing" && !state.shotInProgress && !state.aiming) {
    ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
    ctx.font = "700 20px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("拖拽瞄准松手击球 · 击进黄金8号 +40", 375, 862);
  }

  ctx.restore();
}
