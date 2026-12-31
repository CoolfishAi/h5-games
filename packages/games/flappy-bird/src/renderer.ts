import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { FlappyBirdSkinConfig } from "./manifest.js";
import type { FlappyBirdState } from "./simulation.js";

export type FlappyBirdBackdropMode = "transparent" | "gradient";

export function resolveFlappyBirdBackdropMode(
  skin: FlappyBirdSkinConfig,
): FlappyBirdBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

export function renderFlappyBird(
  ctx: CanvasRenderingContext2D,
  s: FlappyBirdState,
  skin: FlappyBirdSkinConfig,
  img?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  if (resolveFlappyBirdBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 900);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 750, 900);
  }

  for (const p of s.pipes) {
    const topH = Math.max(20, p.gapY - p.gapH / 2);
    const botY = p.gapY + p.gapH / 2;
    ctx.fillStyle = skin.themePrimary;
    drawRoundedRectPath(ctx, p.x, 0, 88, topH, 14);
    ctx.fill();
    drawRoundedRectPath(ctx, p.x, botY, 88, 900 - botY, 14);
    ctx.fill();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(p.x - 6, topH - 22, 100, 22);
    ctx.fillRect(p.x - 6, botY, 100, 22);
  }

  ctx.save();
  ctx.translate(210, s.birdY);
  if (s.hurtFlash > 0) ctx.globalAlpha = 0.65;
  ctx.rotate(Math.max(-0.45, Math.min(0.6, s.birdVy / 850)));
  if (isDrawableImage(img)) {
    ctx.drawImage(img, -46, -46, 92, 92);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(10, -8, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#111827";
    ctx.fill();
  }
  ctx.restore();

  particles?.render(ctx);

  ctx.save();
  ctx.fillStyle = "rgba(15,23,42,0.45)";
  drawRoundedRectPath(ctx, 210, 825, 330, 44, 22);
  ctx.fill();
  ctx.fillStyle = "#FEF08A";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("轻触屏幕 / 空格振翅穿越", 375, 855);
  ctx.restore();
}
