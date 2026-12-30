import { BUBBLE_COLORS, cellPos, type BubbleShooterState } from "./simulation.js";
import type { BubbleShooterSkinConfig } from "./manifest.js";
export function renderBubbleShooter(ctx: CanvasRenderingContext2D, s: BubbleShooterState, skin: BubbleShooterSkinConfig): void {
  ctx.clearRect(0, 0, 750, 900);
  const bg = ctx.createLinearGradient(0, 0, 0, 900);
  bg.addColorStop(0, "rgba(12,74,110,0.42)"); bg.addColorStop(1, "rgba(8,47,73,0.68)");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 750, 900);
  ctx.strokeStyle = skin.accentColor; ctx.lineWidth = 4; ctx.setLineDash([12, 10]);
  ctx.beginPath(); ctx.moveTo(375, 820);
  ctx.lineTo(375 + Math.cos(s.aimAngle) * 210, 820 + Math.sin(s.aimAngle) * 210);
  ctx.stroke(); ctx.setLineDash([]);
  for (const c of s.cells) {
    const p = cellPos(c.col, c.row);
    ctx.beginPath(); ctx.arc(p.x, p.y, 33, 0, Math.PI * 2);
    ctx.fillStyle = BUBBLE_COLORS[c.colorIdx] ?? "#fff"; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,255,255,0.65)"; ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x - 10, p.y - 11, 8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fill();
  }
  if (s.shot) {
    ctx.beginPath(); ctx.arc(s.shot.x, s.shot.y, 33, 0, Math.PI * 2);
    ctx.fillStyle = BUBBLE_COLORS[s.shot.colorIdx] ?? "#fff"; ctx.fill();
  }
  ctx.beginPath(); ctx.arc(375, 820, 36, 0, Math.PI * 2);
  ctx.fillStyle = BUBBLE_COLORS[s.currentColor] ?? "#fff"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = skin.accentColor; ctx.stroke();
  ctx.beginPath(); ctx.arc(475, 832, 22, 0, Math.PI * 2);
  ctx.fillStyle = BUBBLE_COLORS[s.nextColor] ?? "#fff"; ctx.fill();
  for (const pt of s.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / 0.45);
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2); ctx.fillStyle = pt.color; ctx.fill();
  }
  ctx.globalAlpha = 1;
}