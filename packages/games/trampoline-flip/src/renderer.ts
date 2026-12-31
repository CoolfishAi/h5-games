import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { TrampolineFlipSkinConfig } from "./manifest.js";
import {
  ACROBAT_RADIUS,
  SWEET_ZONE_HALF_W,
  TRAMPOLINE_CENTER_X,
  TRAMPOLINE_HALF_W,
  TRAMPOLINE_Y,
  normalizeAngleRad,
  type TrampolineFlipSimulation,
} from "./simulation.js";

export function renderTrampolineFlip(
  ctx: CanvasRenderingContext2D,
  sim: TrampolineFlipSimulation,
  skin: TrampolineFlipSkinConfig,
  propImg?: AssetImageLike,
  bgImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  drawBackdrop(ctx, {
    width: 750,
    height: 900,
    topColor: skin.themeBgTop,
    bottomColor: skin.themeBgBottom,
    bgImage: isDrawableImage(bgImg) ? bgImg : undefined,
    overlayColor: "rgba(9, 7, 26, 0.34)",
  });

  ctx.save();
  if (sim.shakeTimer > 0) {
    const mag = sim.shakeTimer * 30;
    ctx.translate(Math.sin(sim.elapsedSec * 90) * mag, 0);
  }

  // Subtle starfield altitude guide lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.5;
  for (const gy of [240, 390, 540]) {
    ctx.beginPath();
    ctx.moveTo(96, gy);
    ctx.lineTo(654, gy);
    ctx.stroke();
  }

  // Right-edge altitude gauge bar
  const altRatio = Math.max(0, Math.min(1, (TRAMPOLINE_Y - sim.acrobatY) / 600));
  drawRoundedRectPath(ctx, 686, 170, 18, 520, 9);
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 2;
  ctx.stroke();

  const barH = Math.max(14, altRatio * 510);
  drawRoundedRectPath(ctx, 690, 685 - barH, 10, barH, 5);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  // Floating golden star rings
  for (const ring of sim.starRings) {
    if (ring.collected) continue;
    const pulse = 1 + 0.1 * Math.sin(ring.pulsePhase);
    const drawR = ring.radius * pulse;
    if (isDrawableImage(propImg)) {
      ctx.save();
      ctx.translate(ring.x, ring.y);
      ctx.rotate(ring.pulsePhase * 0.35);
      ctx.drawImage(propImg, -drawR * 1.25, -drawR * 1.25, drawR * 2.5, drawR * 2.5);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, drawR, 0, Math.PI * 2);
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = "rgba(250, 204, 21, 0.18)";
      ctx.fill();
      ctx.fillStyle = "#FEF9C3";
      ctx.font = "900 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("★", ring.x, ring.y + 1);
    }
  }

  // Trampoline frame legs & metallic springs
  const leftEdge = TRAMPOLINE_CENTER_X - TRAMPOLINE_HALF_W;
  const rightEdge = TRAMPOLINE_CENTER_X + TRAMPOLINE_HALF_W;
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(leftEdge + 12, TRAMPOLINE_Y);
  ctx.lineTo(leftEdge - 6, TRAMPOLINE_Y + 72);
  ctx.moveTo(rightEdge - 12, TRAMPOLINE_Y);
  ctx.lineTo(rightEdge + 6, TRAMPOLINE_Y + 72);
  ctx.stroke();

  // Elastic spring bed curve dipping dynamically with sim.bedDip
  const dipY = TRAMPOLINE_Y + sim.bedDip;
  ctx.beginPath();
  ctx.moveTo(leftEdge, TRAMPOLINE_Y);
  ctx.quadraticCurveTo(TRAMPOLINE_CENTER_X, dipY + 18, rightEdge, TRAMPOLINE_Y);
  ctx.lineWidth = 14;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Glowing sweet center zone band on trampoline bed
  ctx.beginPath();
  ctx.moveTo(TRAMPOLINE_CENTER_X - SWEET_ZONE_HALF_W, TRAMPOLINE_Y + sim.bedDip * 0.45);
  ctx.quadraticCurveTo(
    TRAMPOLINE_CENTER_X,
    dipY + 18,
    TRAMPOLINE_CENTER_X + SWEET_ZONE_HALF_W,
    TRAMPOLINE_Y + sim.bedDip * 0.45,
  );
  ctx.lineWidth = 8;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Side padding posts
  for (const px of [leftEdge, rightEdge]) {
    ctx.beginPath();
    ctx.arc(px, TRAMPOLINE_Y, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();
  }

  // Ground shadow under acrobat
  const shadowScale = Math.max(0.28, 1 - altRatio * 0.72);
  ctx.beginPath();
  ctx.ellipse(
    sim.acrobatX,
    TRAMPOLINE_Y + 4 + sim.bedDip * 0.4,
    34 * shadowScale,
    8 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.fill();

  // Acrobat figure + upright landing indicator halo
  const normErr = Math.abs(normalizeAngleRad(sim.acrobatAngle));
  const safePosture = normErr <= 0.62;
  ctx.save();
  ctx.translate(sim.acrobatX, sim.acrobatY);

  // Outer posture safety ring (green/gold when aligned upright for landing, rose if tilted)
  ctx.beginPath();
  ctx.arc(0, 0, ACROBAT_RADIUS + 14, 0, Math.PI * 2);
  ctx.strokeStyle = sim.holdingSpin
    ? skin.accentColor
    : safePosture
      ? "#34D399"
      : "#FB7185";
  ctx.lineWidth = sim.holdingSpin ? 4 : 2.5;
  ctx.stroke();

  ctx.rotate(sim.acrobatAngle);

  // Stylized neon acrobat (tucked when spinning, stretched upright when open!)
  const tucked = sim.holdingSpin;
  // Legs / boots
  drawRoundedRectPath(ctx, -12, tucked ? 6 : 12, 10, tucked ? 16 : 26, 5);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  drawRoundedRectPath(ctx, 2, tucked ? 6 : 12, 10, tucked ? 16 : 26, 5);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();

  // Torso suit
  drawRoundedRectPath(ctx, -15, -14, 30, 28, 10);
  const suitGrad = ctx.createLinearGradient(-15, -14, 15, 14);
  suitGrad.addColorStop(0, skin.accentColor);
  suitGrad.addColorStop(1, skin.themePrimary);
  ctx.fillStyle = suitGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  // Raised arms when open
  ctx.strokeStyle = "#FEF9C3";
  ctx.lineWidth = 6;
  ctx.beginPath();
  if (tucked) {
    ctx.moveTo(-14, -4);
    ctx.lineTo(-10, 12);
    ctx.moveTo(14, -4);
    ctx.lineTo(10, 12);
  } else {
    ctx.moveTo(-14, -8);
    ctx.lineTo(-26, -24);
    ctx.moveTo(14, -8);
    ctx.lineTo(26, -24);
  }
  ctx.stroke();

  // Head & star visor
  ctx.beginPath();
  ctx.arc(0, -24, 12, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFBEB";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  ctx.restore();

  particles?.render(ctx);

  // Floating popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(9, 7, 26, 0.92)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Multi-flip banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 165, 130, 420, 72, 24);
    ctx.fillStyle = "rgba(9, 7, 26, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 166);
  }

  // Footer guidance
  ctx.fillStyle = "rgba(237, 233, 254, 0.86)";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("按住屏幕/空格空中翻滚 · 落地前松手绿环稳落甜区", 375, 858);

  ctx.restore();
}
