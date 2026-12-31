import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { CannonBlastSkinConfig } from "./manifest.js";
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BALL_RADIUS,
  CANNON_X,
  CANNON_Y,
  type CannonBall,
  type CannonBlastState,
  type CannonBlock,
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

function drawBlock(
  ctx: CanvasRenderingContext2D,
  blk: CannonBlock,
  skin: CannonBlastSkinConfig,
): void {
  if (blk.destroyed) return;
  ctx.save();
  drawRoundedRectPath(ctx, blk.x, blk.y, blk.w, blk.h, 11);

  if (blk.kind === "chest") {
    const grad = ctx.createLinearGradient(blk.x, blk.y, blk.x, blk.y + blk.h);
    grad.addColorStop(0, "#FEF08A");
    grad.addColorStop(0.55, skin.accentColor);
    grad.addColorStop(1, "#D97706");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    // Chest clasp band & gem lock
    ctx.fillStyle = "rgba(120, 53, 15, 0.52)";
    ctx.fillRect(blk.x + 4, blk.y + blk.h * 0.45, blk.w - 8, 6);
    drawRoundedRectPath(ctx, blk.x + blk.w / 2 - 8, blk.y + blk.h * 0.34, 16, 16, 4);
    ctx.fillStyle = "#FFFBEB";
    ctx.fill();
    ctx.strokeStyle = "#B45309";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    const grad = ctx.createLinearGradient(blk.x, blk.y, blk.x + blk.w, blk.y + blk.h);
    grad.addColorStop(0, blk.color);
    grad.addColorStop(1, skin.themePrimary);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.stroke();

    // Crystal facet gleam
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.moveTo(blk.x + 8, blk.y + 6);
    ctx.lineTo(blk.x + blk.w - 14, blk.y + 6);
    ctx.lineTo(blk.x + 22, blk.y + blk.h - 10);
    ctx.lineTo(blk.x + 8, blk.y + blk.h - 10);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawAimTrajectory(
  ctx: CanvasRenderingContext2D,
  state: CannonBlastState,
  skin: CannonBlastSkinConfig,
): void {
  let x = CANNON_X + Math.cos(state.aimAngle) * 56;
  let y = CANNON_Y + Math.sin(state.aimAngle) * 56;
  let dx = Math.cos(state.aimAngle);
  let dy = Math.sin(state.aimAngle);

  ctx.save();
  for (let i = 0; i < 16; i += 1) {
    const step = 28;
    x += dx * step;
    y += dy * step;
    if (x - BALL_RADIUS < ARENA_LEFT) {
      x = ARENA_LEFT + BALL_RADIUS + (ARENA_LEFT + BALL_RADIUS - x);
      dx = Math.abs(dx);
    } else if (x + BALL_RADIUS > ARENA_RIGHT) {
      x = ARENA_RIGHT - BALL_RADIUS - (x - (ARENA_RIGHT - BALL_RADIUS));
      dx = -Math.abs(dx);
    }
    if (y < ARENA_TOP + BALL_RADIUS) break;

    const alpha = Math.max(0.14, 0.85 - i * 0.045);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i % 2 === 0 ? skin.accentColor : "#E0E7FF";
    ctx.beginPath();
    ctx.arc(x, y, 5.5 - i * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, ball: CannonBall): void {
  // Rainbow energy comet tail
  for (let i = 1; i < ball.trail.length; i += 1) {
    const p = ball.trail[i]!;
    const ratio = i / ball.trail.length;
    ctx.save();
    ctx.globalAlpha = ratio * 0.55;
    ctx.fillStyle = `hsl(${(ball.hue + i * 18) % 360}, 95%, 65%)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ball.radius * ratio * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  const grad = ctx.createRadialGradient(
    ball.x - 5,
    ball.y - 5,
    3,
    ball.x,
    ball.y,
    ball.radius,
  );
  grad.addColorStop(0, "#FFFFFF");
  grad.addColorStop(0.45, `hsl(${ball.hue}, 96%, 64%)`);
  grad.addColorStop(1, `hsl(${(ball.hue + 60) % 360}, 90%, 48%)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.restore();
}

function drawCannon(
  ctx: CanvasRenderingContext2D,
  state: CannonBlastState,
  skin: CannonBlastSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.save();
  ctx.translate(CANNON_X, CANNON_Y);

  // Turret glow pad
  const padGlow = ctx.createRadialGradient(0, 8, 10, 0, 8, 72);
  padGlow.addColorStop(0, "rgba(99, 102, 241, 0.55)");
  padGlow.addColorStop(1, "rgba(99, 102, 241, 0)");
  ctx.fillStyle = padGlow;
  ctx.beginPath();
  ctx.arc(0, 8, 72, 0, Math.PI * 2);
  ctx.fill();

  // Rotating barrel with recoil
  ctx.save();
  ctx.rotate(state.aimAngle + Math.PI / 2);
  const kick = state.recoil * 12;

  if (img) {
    ctx.drawImage(img as CanvasImageSource, -52, -62 + kick, 104, 104);
  } else {
    drawRoundedRectPath(ctx, -20, -64 + kick, 40, 68, 12);
    const barrelGrad = ctx.createLinearGradient(-20, 0, 20, 0);
    barrelGrad.addColorStop(0, skin.themePrimary);
    barrelGrad.addColorStop(0.5, "#A5B4FC");
    barrelGrad.addColorStop(1, skin.themeBgTop);
    ctx.fillStyle = barrelGrad;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    // Glowing muzzle collar
    drawRoundedRectPath(ctx, -24, -68 + kick, 48, 14, 6);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();

  // Arcade pedestal dome
  ctx.beginPath();
  ctx.arc(0, 12, 34, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  ctx.restore();
}

export function renderCannonBlast(
  ctx: CanvasRenderingContext2D,
  state: CannonBlastState,
  skin: CannonBlastSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = 9 * (state.shakeTimer / 0.22);
    ctx.translate(
      Math.sin(state.elapsedSec * 98) * mag,
      Math.cos(state.elapsedSec * 84) * mag * 0.65,
    );
  }

  // Carnival night backdrop tinted by active skin
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 900);
  bgGrad.addColorStop(0, skin.themeBgTop);
  bgGrad.addColorStop(0.65, "rgba(17, 16, 52, 0.88)");
  bgGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 750, 900);

  // Subtle carnival star bokeh
  ctx.fillStyle = "rgba(250, 204, 21, 0.24)";
  for (let i = 0; i < 16; i += 1) {
    const sx = 64 + ((i * 123) % 622);
    const sy = 152 + ((i * 97) % 580);
    const r = 2 + (i % 3);
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glowing neon arena bounce walls
  drawRoundedRectPath(ctx, ARENA_LEFT, ARENA_TOP, ARENA_RIGHT - ARENA_LEFT, 718, 22);
  ctx.fillStyle = "rgba(11, 10, 36, 0.42)";
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Dotted aim trajectory
  drawAimTrajectory(ctx, state, skin);

  // Crystal crates & golden chests
  for (const blk of state.blocks) drawBlock(ctx, blk, skin);

  // Active rainbow balls
  for (const ball of state.balls) drawBall(ctx, ball);

  // Swivel cannon
  drawCannon(ctx, state, skin, img);

  // Sparks
  for (const sp of state.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.timer / sp.maxTimer);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Popups
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.timer / (pop.maxTimer * 0.45)));
    ctx.font = "900 25px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(11, 10, 36, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 155, 480, 440, 68, 22);
    ctx.fillStyle = "rgba(11, 10, 36, 0.88)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 27px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 515);
  }

  // Bottom hint
  ctx.fillStyle = "rgba(224, 231, 255, 0.88)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("滑动瞄准点击发射 / 方向键+空格开炮 · 弹射连爆宝箱", 375, 868);

  ctx.restore();
}
