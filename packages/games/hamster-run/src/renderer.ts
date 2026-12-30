import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { HamsterRunState } from "./simulation.js";
import type { HamsterRunSkinConfig } from "./manifest.js";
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
export function renderHamsterRun(ctx: CanvasRenderingContext2D, s: HamsterRunState, skin: HamsterRunSkinConfig, img?: AssetImageLike): void {
  ctx.clearRect(0, 0, 750, 900);
  ctx.fillStyle = "rgba(120,53,15,0.85)"; ctx.fillRect(0, s.groundY, 750, 210);
  ctx.fillStyle = skin.themePrimary; ctx.fillRect(0, s.groundY, 750, 16);
  for (const e of s.entities) {
    if (e.kind === "seed") {
      ctx.beginPath(); ctx.arc(e.x, e.y, 20, 0, Math.PI * 2); ctx.fillStyle = skin.accentColor; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = "#92400E"; ctx.stroke();
    } else {
      ctx.fillStyle = "#78350F"; drawRoundedRectPath(ctx, e.x - 18, e.y - 68, 36, 68, 8); ctx.fill();
      ctx.strokeStyle = "#F59E0B"; ctx.lineWidth = 3; ctx.stroke();
    }
  }
  ctx.save(); ctx.translate(190, s.y - 46);
  if (s.hurtFlash > 0) ctx.globalAlpha = 0.65;
  if (img) { ctx.drawImage(img as CanvasImageSource, -52, -52, 104, 104); }
  else {
    ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fillStyle = "#FBBF24"; ctx.fill();
    ctx.beginPath(); ctx.arc(12, -8, 6, 0, Math.PI * 2); ctx.fillStyle = "#451A03"; ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "rgba(69,26,3,0.72)"; drawRoundedRectPath(ctx, 215, 790, 320, 48, 24); ctx.fill();
  ctx.fillStyle = "#FEF08A"; ctx.font = "bold 24px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("轻触屏幕 / 空格跳跃收集", 375, 822);
}