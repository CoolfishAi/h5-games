import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { FlappyBirdState } from "./simulation.js";
import type { FlappyBirdSkinConfig } from "./manifest.js";
function drawRoundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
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
export function renderFlappyBird(ctx: CanvasRenderingContext2D, s: FlappyBirdState, skin: FlappyBirdSkinConfig, img?: AssetImageLike): void {
  ctx.clearRect(0, 0, 750, 900);
  for (const p of s.pipes) {
    const topH = Math.max(20, p.gapY - p.gapH / 2);
    const botY = p.gapY + p.gapH / 2;
    ctx.fillStyle = skin.themePrimary;
    drawRoundedRectPath(ctx, p.x, 0, 88, topH, 14); ctx.fill();
    drawRoundedRectPath(ctx, p.x, botY, 88, 900 - botY, 14); ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(p.x - 6, topH - 22, 100, 22);
    ctx.fillRect(p.x - 6, botY, 100, 22);
  }
  ctx.save(); ctx.translate(210, s.birdY);
  if (s.hurtFlash > 0) ctx.globalAlpha = 0.65;
  ctx.rotate(Math.max(-0.45, Math.min(0.6, s.birdVy / 850)));
  if (img) { ctx.drawImage(img as CanvasImageSource, -46, -46, 92, 92); }
  else {
    ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.fillStyle = skin.accentColor; ctx.fill();
    ctx.beginPath(); ctx.arc(10, -8, 7, 0, Math.PI * 2); ctx.fillStyle = "#111827"; ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "rgba(15,23,42,0.45)";
  drawRoundedRectPath(ctx, 210, 825, 330, 44, 22); ctx.fill();
  ctx.fillStyle = "#FEF08A"; ctx.font = "bold 24px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("轻触屏幕 / 空格振翅穿越", 375, 855);
}