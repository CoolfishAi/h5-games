import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { TowerStackSkinConfig } from "./manifest.js";
import type { TowerStackSnapshot } from "./simulation.js";

export type TowerStackBackdropMode = "transparent" | "gradient";

export function resolveTowerStackBackdropMode(
  skin: TowerStackSkinConfig,
): TowerStackBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

function drawGiftBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  perfect: boolean,
  skin: TowerStackSkinConfig,
  blockImg: AssetImageLike | undefined,
): void {
  const left = x - width / 2;
  if (isDrawableImage(blockImg)) {
    ctx.drawImage(blockImg, left, y - 6, width, height + 12);
    if (perfect) {
      drawRoundedRectPath(ctx, left, y, width, height, 10);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = skin.perfectGlow;
      ctx.stroke();
    }
    return;
  }

  const grad = ctx.createLinearGradient(left, y, left, y + height);
  grad.addColorStop(0, perfect ? "#FEF08A" : skin.craneAccent);
  grad.addColorStop(1, perfect ? "#D97706" : skin.themePrimary);
  drawRoundedRectPath(ctx, left, y, width, height, 12);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = perfect ? "#FFFFFF" : "rgba(255, 255, 255, 0.65)";
  ctx.stroke();

  // Ribbon stripes scaled gracefully for sliced overhang pieces
  const vRibbonW = Math.min(20, Math.max(6, width * 0.16));
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(x - vRibbonW / 2, y, vRibbonW, height);
  if (width > 12) {
    ctx.fillRect(left + 4, y + height * 0.42, width - 8, 12);
  }
}

export interface TowerStackRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: TowerStackSnapshot;
  readonly skin: TowerStackSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
  readonly particles?: ParticleSystem;
}

export function renderTowerStackCanvas(args: TowerStackRenderArgs): void {
  const { ctx, snapshot, skin, images, particles } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;
  const blockImg = images.get("blockImage");

  ctx.clearRect(0, 0, w, h);

  if (resolveTowerStackBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.28) * 11;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 72) * mag,
      Math.cos(snapshot.elapsedSec * 56) * mag * 0.5,
    );
  }

  ctx.translate(0, snapshot.cameraY);

  // Pedestal floor under base block
  drawRoundedRectPath(ctx, 90, 924, w - 180, 26, 12);
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Stacked tower blocks
  for (const block of snapshot.blocks) {
    drawGiftBlock(
      ctx,
      block.x,
      block.y,
      block.width,
      block.height,
      block.perfect,
      skin,
      blockImg,
    );
  }

  // Tumbling Matter.js overhang & missed debris blocks
  for (const piece of snapshot.debris) {
    ctx.save();
    ctx.globalAlpha = piece.alpha;
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.angle);
    drawGiftBlock(
      ctx,
      0,
      -piece.height / 2,
      piece.width,
      piece.height,
      false,
      skin,
      blockImg,
    );
    ctx.restore();
  }

  // Crane cable & hook
  const topCableY = -snapshot.cameraY - 40;
  ctx.save();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(snapshot.craneX, topCableY);
  ctx.lineTo(snapshot.craneX, snapshot.craneY + 26);
  ctx.stroke();

  // Hook clamp
  drawRoundedRectPath(
    ctx,
    snapshot.craneX - 24,
    snapshot.craneY + 12,
    48,
    22,
    8,
  );
  ctx.fillStyle = skin.craneAccent;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.restore();

  // Swinging block attached to crane
  if (snapshot.hasSwingingBlock) {
    drawGiftBlock(
      ctx,
      snapshot.craneX,
      snapshot.craneY + 34,
      snapshot.blockWidth,
      snapshot.blockHeight,
      false,
      skin,
      blockImg,
    );
  }

  // Falling block (with real Matter.js tilt/rotation)
  if (snapshot.falling) {
    const f = snapshot.falling;
    ctx.save();
    ctx.translate(f.x, f.y + f.height / 2);
    ctx.rotate(f.angle);
    drawGiftBlock(
      ctx,
      0,
      -f.height / 2,
      f.width,
      f.height,
      f.isPerfect,
      skin,
      blockImg,
    );
    ctx.restore();
  }

  // Perfect glow rings
  for (const ring of snapshot.rings) {
    const t = ring.ageSec / ring.maxAgeSec;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.strokeStyle = skin.perfectGlow;
    ctx.lineWidth = 8 * (1 - t * 0.5);
    ctx.beginPath();
    ctx.ellipse(ring.x, ring.y, 90 + t * 130, 26 + t * 38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // World-space particles
  particles?.render(ctx);

  // Score popups
  for (const pop of snapshot.popups) {
    const t = pop.ageSec / pop.maxAgeSec;
    const y = pop.y - t * 48;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, pop.x - 68, y - 18, 136, 36, 18);
    ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
    ctx.fill();
    ctx.font = "900 20px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = pop.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pop.text, pop.x, y);
    ctx.restore();
  }

  ctx.restore();
}
