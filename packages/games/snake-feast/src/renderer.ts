import type { SnakeFeastState } from "./simulation.js";
import type { SnakeFeastSkinConfig } from "./manifest.js";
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
export function renderSnakeFeast(ctx: CanvasRenderingContext2D, s: SnakeFeastState, skin: SnakeFeastSkinConfig): void {
  ctx.clearRect(0, 0, 750, 900);
  ctx.fillStyle = "rgba(2,44,34,0.74)"; drawRoundedRectPath(ctx, 75, 100, 600, 700, 24); ctx.fill();
  ctx.strokeStyle = skin.accentColor; ctx.lineWidth = 4; ctx.stroke();
  const fx = 75 + s.food.x * 50 + 25; const fy = 100 + s.food.y * 50 + 25;
  ctx.beginPath(); ctx.arc(fx, fy, 18, 0, Math.PI * 2); ctx.fillStyle = skin.accentColor; ctx.fill();
  s.body.forEach((p, idx) => {
    ctx.fillStyle = idx === 0 ? "#FEF08A" : skin.themePrimary;
    drawRoundedRectPath(ctx, 75 + p.x * 50 + 5, 100 + p.y * 50 + 5, 40, 40, 12); ctx.fill();
  });
  ctx.fillStyle = "rgba(2,44,34,0.8)"; drawRoundedRectPath(ctx, 200, 825, 350, 46, 23); ctx.fill();
  ctx.fillStyle = "#FEF08A"; ctx.font = "bold 22px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("轻触方向 / 方向键转向吞豆", 375, 856);
}