import type { AssetImageLike } from "@h5-games/canvas-kit";
import { SUSHI_COLORS, SUSHI_NAMES, type SushiConveyorState } from "./simulation.js";
import type { SushiConveyorSkinConfig } from "./manifest.js";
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
export function renderSushiConveyor(ctx: CanvasRenderingContext2D, s: SushiConveyorState, skin: SushiConveyorSkinConfig, img?: AssetImageLike): void {
  ctx.clearRect(0, 0, 750, 900);
  ctx.fillStyle = "rgba(41,15,6,0.84)"; drawRoundedRectPath(ctx, 195, 85, 360, 94, 24); ctx.fill();
  ctx.strokeStyle = skin.accentColor; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = "#FEF08A"; ctx.font = "bold 24px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`当前订单：${SUSHI_NAMES[s.orderKind]}`, 395, 140);
  ctx.beginPath(); ctx.arc(255, 132, 22, 0, Math.PI * 2); ctx.fillStyle = SUSHI_COLORS[s.orderKind] ?? "#fff"; ctx.fill();
  for (let lane = 0; lane < 2; lane += 1) {
    const y = 390 + lane * 220;
    ctx.fillStyle = "rgba(124,45,18,0.72)"; ctx.fillRect(0, y - 55, 750, 110);
    ctx.strokeStyle = "rgba(253,224,71,0.4)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, y - 55); ctx.lineTo(750, y - 55); ctx.moveTo(0, y + 55); ctx.lineTo(750, y + 55); ctx.stroke();
  }
  for (const p of s.plates) {
    const py = 390 + p.lane * 220;
    ctx.save(); ctx.translate(p.x, py);
    if (img) ctx.drawImage(img as CanvasImageSource, -44, -44, 88, 88);
    else { ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fillStyle = "#FFF7ED"; ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fillStyle = SUSHI_COLORS[p.kind] ?? "#fff"; ctx.fill();
    ctx.restore();
  }
}