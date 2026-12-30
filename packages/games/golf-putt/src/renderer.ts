import type { GolfPuttState } from "./simulation.js";
import type { GolfPuttSkinConfig } from "./manifest.js";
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
export function renderGolfPutt(ctx: CanvasRenderingContext2D, s: GolfPuttState, skin: GolfPuttSkinConfig): void {
  ctx.clearRect(0, 0, 750, 900);
  ctx.fillStyle = "rgba(21,128,61,0.72)";
  drawRoundedRectPath(ctx, 70, 60, 610, 800, 42); ctx.fill();
  ctx.strokeStyle = skin.accentColor; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.arc(s.holeX, s.holeY, 32, 0, Math.PI * 2); ctx.fillStyle = "#052E16"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#F8FAFC"; ctx.stroke();
  ctx.fillStyle = "#F8FAFC"; ctx.fillRect(s.holeX - 2, s.holeY - 96, 4, 96);
  ctx.fillStyle = "#EF4444"; ctx.beginPath(); ctx.moveTo(s.holeX + 2, s.holeY - 96); ctx.lineTo(s.holeX + 54, s.holeY - 76); ctx.lineTo(s.holeX + 2, s.holeY - 56); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(s.bumperX, s.bumperY, 30, 0, Math.PI * 2); ctx.fillStyle = "#D97706"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#FEF08A"; ctx.stroke();
  if (!s.moving) {
    ctx.strokeStyle = "rgba(254,240,138,0.65)"; ctx.lineWidth = 4; ctx.setLineDash([10, 10]);
    ctx.beginPath(); ctx.moveTo(s.ballX, s.ballY); ctx.lineTo(s.holeX, s.holeY); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.beginPath(); ctx.arc(s.ballX, s.ballY, 22, 0, Math.PI * 2); ctx.fillStyle = "#FFFFFF"; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "#CBD5E1"; ctx.stroke();
  if (s.bannerTimer > 0 && s.bannerText) {
    ctx.fillStyle = "rgba(5,46,22,0.86)"; drawRoundedRectPath(ctx, 235, 380, 280, 68, 22); ctx.fill();
    ctx.fillStyle = skin.accentColor; ctx.font = "900 32px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(s.bannerText, 375, 425);
  }
}