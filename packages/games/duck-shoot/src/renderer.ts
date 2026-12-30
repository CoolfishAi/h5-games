import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { DuckShootState } from "./simulation.js";
import type { DuckShootSkinConfig } from "./manifest.js";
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
export function renderDuckShoot(ctx: CanvasRenderingContext2D, s: DuckShootState, skin: DuckShootSkinConfig, img?: AssetImageLike): void {
  ctx.clearRect(0, 0, 750, 900);
  for (let lane = 0; lane < 3; lane += 1) {
    const y = 245 + lane * 210;
    ctx.fillStyle = "rgba(30,58,138,0.68)"; ctx.fillRect(0, y, 750, 34);
    ctx.fillStyle = "rgba(56,189,248,0.45)"; ctx.fillRect(0, y, 750, 6);
  }
  for (const d of s.ducks) {
    ctx.save(); ctx.translate(d.x, d.y);
    if (d.bonus) {
      ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.fillStyle = "rgba(250,204,21,0.38)"; ctx.fill();
    }
    if (img) ctx.drawImage(img as CanvasImageSource, -46, -46, 92, 92);
    else {
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fillStyle = d.bonus ? "#FACC15" : "#FDE047"; ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle = "rgba(15,23,42,0.66)"; drawRoundedRectPath(ctx, 210, 815, 330, 46, 23); ctx.fill();
  ctx.fillStyle = skin.accentColor; ctx.font = "bold 22px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("点击黄鸭靶心连击得分", 375, 845);
}