import type { IceHockeyState } from "./simulation.js";
import type { IceHockeySkinConfig } from "./manifest.js";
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
export function renderIceHockey(ctx: CanvasRenderingContext2D, s: IceHockeyState, skin: IceHockeySkinConfig): void {
  ctx.clearRect(0, 0, 750, 900);
  ctx.fillStyle = "rgba(14,116,144,0.42)"; drawRoundedRectPath(ctx, 40, 45, 670, 810, 36); ctx.fill();
  ctx.strokeStyle = "#E0F2FE"; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(40, 450); ctx.lineTo(710, 450); ctx.stroke();
  ctx.beginPath(); ctx.arc(375, 450, 85, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = skin.accentColor; ctx.fillRect(240, 40, 270, 14);
  ctx.fillStyle = "#F43F5E"; drawRoundedRectPath(ctx, s.aiX - 68, 96, 136, 28, 14); ctx.fill();
  ctx.fillStyle = skin.accentColor; drawRoundedRectPath(ctx, s.playerX - 78, 760, 156, 32, 16); ctx.fill();
  ctx.beginPath(); ctx.arc(s.puckX, s.puckY, 24, 0, Math.PI * 2); ctx.fillStyle = "#F8FAFC"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#0F172A"; ctx.stroke();
  if (s.bannerTimer > 0 && s.bannerText) {
    ctx.fillStyle = "rgba(8,47,73,0.86)"; drawRoundedRectPath(ctx, 235, 410, 280, 68, 22); ctx.fill();
    ctx.fillStyle = skin.accentColor; ctx.font = "900 32px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(s.bannerText, 375, 455);
  }
}