import {
  drawImageCover,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { MelonMergeSkinConfig } from "./manifest.js";
import {
  DROP_Y,
  JAR_BOTTOM,
  JAR_LEFT,
  JAR_RIGHT,
  JAR_TOP,
  getFruitTierSpec,
  type MelonMergeState,
} from "./simulation.js";

function drawFruit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tier: number,
  skin: MelonMergeSkinConfig,
  melonImg?: AssetImageLike,
  alpha = 1,
  angle = 0,
): void {
  const spec = getFruitTierSpec(tier);
  const r = spec.radius;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (angle !== 0) {
    ctx.rotate(angle);
  }

  if (tier === 6 && melonImg && isDrawableImage(melonImg)) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    drawImageCover(ctx, melonImg, { x: -r, y: -r, width: r * 2, height: r * 2 });
    ctx.restore();
    return;
  }

  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.14, 0, 0, r);
  grad.addColorStop(0, spec.highlight);
  grad.addColorStop(0.55, spec.color);
  grad.addColorStop(1, "#1C1917");
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = tier === 6 ? 4 : 2.5;
  ctx.strokeStyle = tier === 6 ? skin.accentColor : "rgba(255,255,255,0.52)";
  ctx.stroke();

  if (tier === 6) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "#14532D";
    ctx.lineWidth = 10;
    for (let sx = -60; sx <= 60; sx += 30) {
      ctx.beginPath();
      ctx.moveTo(sx, -r);
      ctx.quadraticCurveTo(sx + 14, 0, sx, r);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.beginPath();
  ctx.ellipse(r * 0.12, -r * 0.88, r * 0.28, r * 0.14, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = spec.leafColor;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.2, r * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.58)";
  ctx.fill();

  const eyeOffset = r * 0.24;
  const eyeY = -r * 0.04;
  const eyeR = Math.max(2.2, r * 0.08);
  ctx.fillStyle = "#1C1917";
  ctx.beginPath();
  ctx.arc(-eyeOffset, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(eyeOffset, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1C1917";
  ctx.lineWidth = Math.max(1.8, r * 0.055);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, eyeY + r * 0.08, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

export function renderMelonMerge(
  ctx: CanvasRenderingContext2D,
  state: MelonMergeState,
  skin: MelonMergeSkinConfig,
  melonImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  const jarW = JAR_RIGHT - JAR_LEFT;
  const jarH = JAR_BOTTOM - JAR_TOP;

  ctx.save();
  drawRoundedRectPath(ctx, JAR_LEFT, JAR_TOP, jarW, jarH, 28);
  const jarGrad = ctx.createLinearGradient(JAR_LEFT, JAR_TOP, JAR_RIGHT, JAR_BOTTOM);
  jarGrad.addColorStop(0, "rgba(59, 26, 6, 0.68)");
  jarGrad.addColorStop(1, "rgba(28, 12, 4, 0.84)");
  ctx.fillStyle = jarGrad;
  ctx.fill();

  ctx.strokeStyle = state.overflowTimer > 0.3 ? "#F43F5E" : "rgba(250, 204, 21, 0.45)";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(JAR_LEFT + 14, JAR_TOP + 22);
  ctx.lineTo(JAR_RIGHT - 14, JAR_TOP + 22);
  ctx.stroke();
  ctx.setLineDash([]);

  if (state.phase === "playing") {
    const curSpec = getFruitTierSpec(state.currentTier);
    ctx.strokeStyle = "rgba(254, 240, 138, 0.42)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(state.dropperX, DROP_Y + curSpec.radius);
    ctx.lineTo(state.dropperX, JAR_BOTTOM - 8);
    ctx.stroke();
    ctx.setLineDash([]);

    if (state.dropCooldown <= 0.08) {
      drawFruit(ctx, state.dropperX, DROP_Y, state.currentTier, skin, melonImg, 0.95);
    }
  }

  drawRoundedRectPath(ctx, 566, 86, 130, 74, 20);
  ctx.fillStyle = "rgba(59, 26, 6, 0.82)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();
  ctx.fillStyle = "#FEF3C7";
  ctx.font = "800 16px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("下个", 582, 128);
  const nextSpec = getFruitTierSpec(state.nextTier);
  ctx.save();
  const previewScale = Math.min(1, 22 / nextSpec.radius);
  ctx.translate(658, 123);
  ctx.scale(previewScale, previewScale);
  drawFruit(ctx, 0, 0, state.nextTier, skin, melonImg, 1);
  ctx.restore();

  for (const fruit of state.fruits) {
    drawFruit(ctx, fruit.x, fruit.y, fruit.tier, skin, melonImg, 1, fruit.angle ?? 0);
  }

  particles?.render(ctx);

  drawRoundedRectPath(ctx, JAR_LEFT, JAR_TOP, jarW, jarH, 28);
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(254, 243, 199, 0.72)";
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  drawRoundedRectPath(ctx, JAR_LEFT + 14, JAR_TOP + 34, 14, jarH - 80, 7);
  ctx.fill();

  for (const ring of state.popRings) {
    const t = 1 - ring.timer / ring.maxTimer;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.baseRadius + t * 54, 0, Math.PI * 2);
    ctx.lineWidth = 6 * (1 - t) + 1;
    ctx.strokeStyle = ring.color;
    ctx.stroke();
    ctx.restore();
  }

  for (const p of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(59, 26, 6, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 180, 420, 390, 72, 24);
    ctx.fillStyle = "rgba(59, 26, 6, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 456);
  }

  ctx.fillStyle = "rgba(254, 243, 199, 0.78)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("滑动选位松手投放 · 真实刚体碰撞升级金西瓜", 375, 868);

  ctx.restore();
}
