import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { RocketDodgeState } from "./simulation.js";
import type { RocketDodgeSkinConfig } from "./manifest.js";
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
export function renderRocketDodge(ctx: CanvasRenderingContext2D, s: RocketDodgeState, skin: RocketDodgeSkinConfig, img?: AssetImageLike): void {
  ctx.clearRect(0, 0, 750, 900);
  for (const o of s.objs) {
    if (o.kind === "star") {
      ctx.beginPath(); ctx.arc(o.x, o.y, 24, 0, Math.PI * 2); ctx.fillStyle = "#FACC15"; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = "#FEF08A"; ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(o.x, o.y, 32, 0, Math.PI * 2); ctx.fillStyle = "#475569"; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = "#94A3B8"; ctx.stroke();
    }
  }
  ctx.save(); ctx.translate(s.shipX, 740);
  if (s.hurtFlash > 0) ctx.globalAlpha = 0.6;
  if (img) ctx.drawImage(img as CanvasImageSource, -52, -52, 104, 104);
  else {
    ctx.fillStyle = skin.accentColor; ctx.beginPath(); ctx.moveTo(0, -44); ctx.lineTo(28, 36); ctx.lineTo(-28, 36); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "rgba(15,23,42,0.68)"; drawRoundedRectPath(ctx, 200, 825, 350, 46, 23); ctx.fill();
  ctx.fillStyle = "#BAE6FD"; ctx.font = "bold 22px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("左右拖动/方向键闪避陨石", 375, 855);
}