import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { KoiPondSkinConfig } from "./manifest.js";
import type { KoiPondState } from "./simulation.js";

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

export function renderKoiPondCanvas(
  ctx: CanvasRenderingContext2D,
  state: KoiPondState,
  skin: KoiPondSkinConfig,
  koiImage: AssetImageLike | undefined,
): void {
  ctx.clearRect(0, 0, 750, 900);

  if (!skin.bgImage) {
    const bg = ctx.createLinearGradient(0, 0, 0, 900);
    bg.addColorStop(0, skin.themeBgTop);
    bg.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 750, 900);
  }

  // Soft circular jade pond lens
  ctx.save();
  const pondGrad = ctx.createRadialGradient(375, 450, 40, 375, 450, 300);
  pondGrad.addColorStop(0, "rgba(20, 184, 166, 0.34)");
  pondGrad.addColorStop(1, "rgba(6, 42, 51, 0.62)");
  ctx.fillStyle = pondGrad;
  ctx.beginPath();
  ctx.arc(375, 450, 290, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Concentric ripple rings
  for (let i = 0; i < 2; i += 1) {
    const r = state.rippleRadius + i * 52;
    const alpha = Math.max(0, state.rippleAlpha - i * 0.16);
    if (alpha > 0.02) {
      ctx.beginPath();
      ctx.arc(375, 450, r, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
      ctx.stroke();
    }
  }

  // Center golden blessing coin
  ctx.beginPath();
  ctx.arc(375, 450, 30, 0, Math.PI * 2);
  ctx.fillStyle = state.phase === "swimming" ? "#FEF08A" : "rgba(250, 204, 21, 0.85)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#B45309";
  ctx.stroke();
  drawRoundedRectPath(ctx, 365, 440, 20, 20, 3);
  ctx.fillStyle = skin.waterColor;
  ctx.fill();

  // Animated swimming golden koi
  ctx.translate(state.koiX, state.koiY);
  ctx.rotate(state.koiAngleRad + Math.PI / 2);
  if (koiImage) {
    ctx.drawImage(koiImage as unknown as CanvasImageSource, -96, -96, 192, 192);
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 74, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#F97316";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FEF08A";
    ctx.stroke();
  }
  ctx.restore();
}
