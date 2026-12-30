import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { BowlingStrikeState } from "./simulation.js";
import type { BowlingStrikeSkinConfig } from "./manifest.js";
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
export function renderBowlingStrike(ctx: CanvasRenderingContext2D, s: BowlingStrikeState, skin: BowlingStrikeSkinConfig, img?: AssetImageLike): void {
  ctx.clearRect(0, 0, 750, 900);
  ctx.fillStyle = "rgba(15,23,42,0.78)";
  drawRoundedRectPath(ctx, 175, 80, 400, 760, 28); ctx.fill();
  ctx.strokeStyle = skin.accentColor; ctx.lineWidth = 4; ctx.stroke();
  for (let x = 235; x < 540; x += 65) {
    ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, 100); ctx.lineTo(x, 820); ctx.stroke();
  }
  if (!s.rolling && s.resetTimer <= 0) {
    ctx.strokeStyle = skin.themePrimary; ctx.lineWidth = 4; ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.moveTo(s.ballX, s.ballY); ctx.lineTo(s.ballX, 140); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const p of s.pins) {
    if (p.down) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, 20, 0, Math.PI * 2); ctx.fillStyle = "#F8FAFC"; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = skin.themePrimary; ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fillStyle = skin.accentColor; ctx.fill();
  }
  ctx.save(); ctx.translate(s.ballX, s.ballY);
  if (img) { ctx.drawImage(img as CanvasImageSource, -46, -46, 92, 92); }
  else {
    ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fillStyle = skin.themePrimary; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = skin.accentColor; ctx.stroke();
  }
  ctx.restore();
  if (s.bannerTimer > 0 && s.bannerText) {
    ctx.fillStyle = "rgba(15,23,42,0.82)"; drawRoundedRectPath(ctx, 215, 420, 320, 72, 24); ctx.fill();
    ctx.fillStyle = skin.accentColor; ctx.font = "900 34px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(s.bannerText, 375, 468);
  }
}