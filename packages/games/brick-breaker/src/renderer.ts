import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { BrickBreakerSkinConfig } from "./manifest.js";
import type { BrickBreakerSnapshot } from "./simulation.js";

export type BrickBreakerBackdropMode = "transparent" | "gradient";

export function resolveBrickBreakerBackdropMode(
  skin: BrickBreakerSkinConfig,
): BrickBreakerBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export interface BrickBreakerRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: BrickBreakerSnapshot;
  readonly skin: BrickBreakerSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderBrickBreakerCanvas(args: BrickBreakerRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveBrickBreakerBackdropMode(skin) === "gradient") {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, skin.themeBgTop);
    grad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.28) * 10;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 70) * mag,
      Math.cos(snapshot.elapsedSec * 58) * mag * 0.5,
    );
  }

  // Subtle arena border rails
  ctx.strokeStyle = "rgba(56, 189, 248, 0.32)";
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, 16, 96, w - 32, h - 130, 22);
  ctx.stroke();

  // Bricks
  for (const brick of snapshot.bricks) {
    if (!brick.alive) continue;
    drawRoundedRectPath(ctx, brick.x, brick.y, brick.width, brick.height, 10);
    if (brick.kind === "gold") {
      const g = ctx.createLinearGradient(
        brick.x,
        brick.y,
        brick.x,
        brick.y + brick.height,
      );
      g.addColorStop(0, "#FEF08A");
      g.addColorStop(0.55, skin.accentColor);
      g.addColorStop(1, "#D97706");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#FFFBEB";
      ctx.stroke();
    } else {
      const g = ctx.createLinearGradient(
        brick.x,
        brick.y,
        brick.x,
        brick.y + brick.height,
      );
      g.addColorStop(0, skin.brickAccent);
      g.addColorStop(1, "#581C87");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(232, 121, 249, 0.72)";
      ctx.stroke();
    }

    // Specular highlight strip
    drawRoundedRectPath(
      ctx,
      brick.x + 6,
      brick.y + 5,
      brick.width - 12,
      8,
      4,
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    ctx.fill();
  }

  // Particles
  for (const p of snapshot.particles) {
    const alpha = Math.max(0, 1 - p.ageSec / p.maxAgeSec);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * (0.4 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Paddle
  const pLeft = snapshot.paddleX - snapshot.paddleWidth / 2;
  const pTop = snapshot.paddleY - snapshot.paddleHeight / 2;
  ctx.save();
  ctx.shadowColor = skin.paddleColor;
  ctx.shadowBlur = 18;
  drawRoundedRectPath(
    ctx,
    pLeft,
    pTop,
    snapshot.paddleWidth,
    snapshot.paddleHeight,
    11,
  );
  const pGrad = ctx.createLinearGradient(pLeft, pTop, pLeft, pTop + snapshot.paddleHeight);
  pGrad.addColorStop(0, "#E0F2FE");
  pGrad.addColorStop(0.5, skin.paddleColor);
  pGrad.addColorStop(1, "#0369A1");
  ctx.fillStyle = pGrad;
  ctx.fill();
  ctx.restore();

  // Energy orb
  const orb = snapshot.ball;
  const orbImg = images.get("orbImage");
  ctx.save();
  ctx.translate(orb.x, orb.y);
  ctx.shadowColor = skin.accentColor;
  ctx.shadowBlur = 20;
  if (orbImg && (orbImg.naturalWidth ?? 0) > 0 && (orbImg.naturalHeight ?? 0) > 0) {
    const size = orb.radius * 2.4;
    ctx.drawImage(orbImg as CanvasImageSource, -size / 2, -size / 2, size, size);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, orb.radius, 0, Math.PI * 2);
    const bGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, orb.radius);
    bGrad.addColorStop(0, "#FFFFFF");
    bGrad.addColorStop(0.45, skin.accentColor);
    bGrad.addColorStop(1, skin.paddleColor);
    ctx.fillStyle = bGrad;
    ctx.fill();
  }
  ctx.restore();

  // Score popups
  for (const pop of snapshot.popups) {
    const t = pop.ageSec / pop.maxAgeSec;
    const y = pop.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, pop.x - 58, y - 18, 116, 36, 18);
    ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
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
