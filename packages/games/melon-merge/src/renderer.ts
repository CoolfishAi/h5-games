import type { AssetImageLike } from "@h5-games/canvas-kit";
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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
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

function drawFruit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tier: number,
  skin: MelonMergeSkinConfig,
  melonImg?: AssetImageLike,
  alpha = 1,
): void {
  const spec = getFruitTierSpec(tier);
  const r = spec.radius;
  ctx.save();
  ctx.globalAlpha = alpha;

  // Golden watermelon top tier uses melonImage when loaded
  if (tier === 6 && melonImg) {
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(melonImg as CanvasImageSource, x - r, y - r, r * 2, r * 2);
    ctx.restore();
    return;
  }

  // Glossy fruit sphere
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.32, r * 0.14, x, y, r);
  grad.addColorStop(0, spec.highlight);
  grad.addColorStop(0.55, spec.color);
  grad.addColorStop(1, "#1C1917");
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = tier === 6 ? 4 : 2.5;
  ctx.strokeStyle = tier === 6 ? skin.accentColor : "rgba(255,255,255,0.52)";
  ctx.stroke();

  // Watermelon stripes on top tier fallback
  if (tier === 6) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "#14532D";
    ctx.lineWidth = 10;
    for (let sx = -60; sx <= 60; sx += 30) {
      ctx.beginPath();
      ctx.moveTo(x + sx, y - r);
      ctx.quadraticCurveTo(x + sx + 14, y, x + sx, y + r);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Cute leaf cap
  ctx.beginPath();
  ctx.ellipse(x + r * 0.12, y - r * 0.88, r * 0.28, r * 0.14, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = spec.leafColor;
  ctx.fill();

  // Specular shine
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, y - r * 0.36, r * 0.2, r * 0.12, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.58)";
  ctx.fill();

  // Cute eyes & smile for charm
  const eyeOffset = r * 0.24;
  const eyeY = y - r * 0.04;
  const eyeR = Math.max(2.2, r * 0.08);
  ctx.fillStyle = "#1C1917";
  ctx.beginPath();
  ctx.arc(x - eyeOffset, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(x + eyeOffset, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1C1917";
  ctx.lineWidth = Math.max(1.8, r * 0.055);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, eyeY + r * 0.08, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

export function renderMelonMerge(
  ctx: CanvasRenderingContext2D,
  state: MelonMergeState,
  skin: MelonMergeSkinConfig,
  melonImg?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  const jarW = JAR_RIGHT - JAR_LEFT;
  const jarH = JAR_BOTTOM - JAR_TOP;

  ctx.save();
  // Glass jar body backdrop
  drawRoundedRectPath(ctx, JAR_LEFT, JAR_TOP, jarW, jarH, 28);
  const jarGrad = ctx.createLinearGradient(JAR_LEFT, JAR_TOP, JAR_RIGHT, JAR_BOTTOM);
  jarGrad.addColorStop(0, "rgba(59, 26, 6, 0.68)");
  jarGrad.addColorStop(1, "rgba(28, 12, 4, 0.84)");
  ctx.fillStyle = jarGrad;
  ctx.fill();

  // Overflow warning dashed line near top of jar
  ctx.strokeStyle = state.overflowTimer > 0.3 ? "#F43F5E" : "rgba(250, 204, 21, 0.45)";
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(JAR_LEFT + 14, JAR_TOP + 22);
  ctx.lineTo(JAR_RIGHT - 14, JAR_TOP + 22);
  ctx.stroke();
  ctx.setLineDash([]);

  // Plumb guide line & ready fruit in dropper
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

  // Next fruit preview pill at top-right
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

  // Render all fruits in jar
  for (const fruit of state.fruits) {
    drawFruit(ctx, fruit.x, fruit.y, fruit.tier, skin, melonImg, 1);
  }

  // Glass jar rim & vertical gloss highlights
  drawRoundedRectPath(ctx, JAR_LEFT, JAR_TOP, jarW, jarH, 28);
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(254, 243, 199, 0.72)";
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  drawRoundedRectPath(ctx, JAR_LEFT + 14, JAR_TOP + 34, 14, jarH - 80, 7);
  ctx.fill();

  // Pop rings on merge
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

  // Floating popups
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

  // Banner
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

  // Bottom hint
  ctx.fillStyle = "rgba(254, 243, 199, 0.78)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("滑动选位松手投放 · 碰撞同级水果升级金西瓜", 375, 868);

  ctx.restore();
}
