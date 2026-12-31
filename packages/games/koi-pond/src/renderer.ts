import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { KoiPondSkinConfig } from "./manifest.js";
import type { KoiPondState } from "./simulation.js";

export function renderKoiPondCanvas(
  ctx: CanvasRenderingContext2D,
  state: KoiPondState,
  skin: KoiPondSkinConfig,
  koiImage: AssetImageLike | undefined,
  particles?: ParticleSystem,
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

  ctx.beginPath();
  ctx.arc(375, 450, 276, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = skin.themePrimary;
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
  ctx.save();
  ctx.translate(state.koiX, state.koiY);
  ctx.rotate(state.koiAngleRad + Math.PI / 2);
  if (isDrawableImage(koiImage)) {
    ctx.drawImage(koiImage, -96, -96, 192, 192);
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

  // Shimmering water-petal and golden luck particles in pond coordinates
  particles?.render(ctx);
  ctx.restore();
}
