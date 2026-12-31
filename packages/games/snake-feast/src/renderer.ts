import {
  drawImageCover,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { SnakeFeastSkinConfig } from "./manifest.js";
import type { SnakeFeastState } from "./simulation.js";

export type SnakeFeastBackdropMode = "transparent" | "gradient";

export function resolveSnakeFeastBackdropMode(
  skin: SnakeFeastSkinConfig,
): SnakeFeastBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

export function renderSnakeFeast(
  ctx: CanvasRenderingContext2D,
  s: SnakeFeastState,
  skin: SnakeFeastSkinConfig,
  bgImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  if (resolveSnakeFeastBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 900);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 750, 900);
  }

  // Playfield board (12 x 14 cells of 50px)
  ctx.save();
  drawRoundedRectPath(ctx, 75, 100, 600, 700, 24);
  ctx.clip();

  if (isDrawableImage(bgImg)) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    drawImageCover(ctx, bgImg, { x: 75, y: 100, width: 600, height: 700 });
    ctx.restore();
  }

  ctx.fillStyle = "rgba(2, 44, 34, 0.74)";
  ctx.fillRect(75, 100, 600, 700);

  // Subtle neon grid lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < s.cols; c += 1) {
    const gx = 75 + c * 50;
    ctx.moveTo(gx, 100);
    ctx.lineTo(gx, 800);
  }
  for (let r = 1; r < s.rows; r += 1) {
    const gy = 100 + r * 50;
    ctx.moveTo(75, gy);
    ctx.lineTo(675, gy);
  }
  ctx.stroke();
  ctx.restore();

  // Board accent frame
  drawRoundedRectPath(ctx, 75, 100, 600, 700, 24);
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Golden fruit with gentle pulse
  const fx = 75 + s.food.x * 50 + 25;
  const fy = 100 + s.food.y * 50 + 25;
  const pulse = 1 + Math.sin(s.elapsedSec * 7) * 0.1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(fx, fy, 24 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(250, 204, 21, 0.24)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(fx, fy, 18 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(fx - 5, fy - 5, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#FEF9C3";
  ctx.fill();
  ctx.restore();

  // Snake segments
  s.body.forEach((p, idx) => {
    const sx = 75 + p.x * 50 + 5;
    const sy = 100 + p.y * 50 + 5;
    ctx.fillStyle = idx === 0 ? "#FEF08A" : skin.themePrimary;
    drawRoundedRectPath(ctx, sx, sy, 40, 40, 12);
    ctx.fill();
    if (idx === 0) {
      const cx = sx + 20;
      const cy = sy + 20;
      const ex = s.dir.x * 7;
      const ey = s.dir.y * 7;
      const px = -s.dir.y * 8;
      const py = s.dir.x * 8;
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(cx + ex + px, cy + ey + py, 4, 0, Math.PI * 2);
      ctx.arc(cx + ex - px, cy + ey - py, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  particles?.render(ctx);

  // Bottom hint pill
  ctx.fillStyle = "rgba(2, 44, 34, 0.8)";
  drawRoundedRectPath(ctx, 200, 825, 350, 46, 23);
  ctx.fill();
  ctx.fillStyle = "#FEF08A";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("轻触方向 / 方向键转向吞豆", 375, 856);
}
