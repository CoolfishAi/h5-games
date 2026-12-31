import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { BaseballHomerunSkinConfig } from "./manifest.js";
import {
  MOUND_Y,
  PERFECT_WINDOW_PX,
  STRIKE_ZONE_Y,
  type BaseballHomerunState,
} from "./simulation.js";

export type BaseballHomerunBackdropMode = "transparent" | "gradient";

export function resolveBaseballHomerunBackdropMode(
  skin: BaseballHomerunSkinConfig,
): BaseballHomerunBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

export function renderBaseballHomerun(
  ctx: CanvasRenderingContext2D,
  state: BaseballHomerunState,
  skin: BaseballHomerunSkinConfig,
  batImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (resolveBaseballHomerunBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 900);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 750, 900);

    // Night stadium backdrop & floodlight glow
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 320);
    skyGrad.addColorStop(0, "rgba(7, 22, 37, 0.85)");
    skyGrad.addColorStop(1, "rgba(6, 95, 70, 0.45)");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 750, 300);

    // Outfield wall arc
    ctx.beginPath();
    ctx.moveTo(0, 260);
    ctx.quadraticCurveTo(375, 165, 750, 260);
    ctx.lineTo(750, 900);
    ctx.lineTo(0, 900);
    ctx.closePath();
    const fieldGrad = ctx.createLinearGradient(0, 190, 0, 900);
    fieldGrad.addColorStop(0, skin.themeBgTop);
    fieldGrad.addColorStop(0.65, "#047857");
    fieldGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = fieldGrad;
    ctx.fill();
  }

  // Outfield wall highlight ribbon
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 260);
  ctx.quadraticCurveTo(375, 165, 750, 260);
  ctx.stroke();

  // Floodlight towers
  for (const lx of [125, 625]) {
    const beam = ctx.createRadialGradient(lx, 120, 8, lx, 120, 130);
    beam.addColorStop(0, "rgba(253, 224, 71, 0.55)");
    beam.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.arc(lx, 120, 130, 0, Math.PI * 2);
    ctx.fill();
  }

  // Foul lines & diamond infield dirt
  ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(375, 760);
  ctx.lineTo(45, 275);
  ctx.moveTo(375, 760);
  ctx.lineTo(705, 275);
  ctx.stroke();

  // Pitcher's mound clay
  ctx.beginPath();
  ctx.ellipse(375, MOUND_Y + 26, 78, 28, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(180, 83, 9, 0.72)";
  ctx.fill();
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(352, MOUND_Y + 22, 46, 7);

  // Stylized pitcher figure on mound
  const windupLean = state.pitchStatus === "windup" ? Math.sin(state.pitchTimer * 14) * 7 : 0;
  ctx.save();
  ctx.translate(375 + windupLean, MOUND_Y - 8);
  ctx.fillStyle = "#E2E8F0";
  drawRoundedRectPath(ctx, -18, -26, 36, 42, 12);
  ctx.fill();
  ctx.fillStyle = skin.themePrimary;
  ctx.beginPath();
  ctx.arc(0, -38, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Batter's box & home plate area
  ctx.beginPath();
  ctx.ellipse(375, STRIKE_ZONE_Y + 34, 155, 52, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(146, 64, 14, 0.55)";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(348, STRIKE_ZONE_Y + 26);
  ctx.lineTo(402, STRIKE_ZONE_Y + 26);
  ctx.lineTo(402, STRIKE_ZONE_Y + 42);
  ctx.lineTo(375, STRIKE_ZONE_Y + 56);
  ctx.lineTo(348, STRIKE_ZONE_Y + 42);
  ctx.closePath();
  ctx.fillStyle = "#F8FAFC";
  ctx.fill();

  // Glowing strike zone target ring at y = 680
  const inSweet =
    state.pitchStatus === "pitching" && Math.abs(state.ballY - STRIKE_ZONE_Y) < PERFECT_WINDOW_PX;
  ctx.save();
  ctx.beginPath();
  ctx.arc(375, STRIKE_ZONE_Y, 54, 0, Math.PI * 2);
  ctx.fillStyle = inSweet ? "rgba(253, 224, 71, 0.28)" : "rgba(255, 255, 255, 0.08)";
  ctx.fill();
  ctx.lineWidth = inSweet ? 6 : 3.5;
  ctx.strokeStyle = inSweet ? "#FDE047" : skin.accentColor;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(375, STRIKE_ZONE_Y, 28, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.stroke();
  ctx.restore();

  // Pitch type badge
  if (state.pitchStatus === "windup" || state.pitchStatus === "pitching") {
    drawRoundedRectPath(ctx, 295, 118, 160, 38, 19);
    ctx.fillStyle = "rgba(7, 22, 37, 0.78)";
    ctx.fill();
    ctx.strokeStyle = state.pitchKind === "curveball" ? "#38BDF8" : skin.accentColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "800 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.pitchKind === "curveball" ? "弧线变化球" : "高速直球", 375, 138);
  }

  // Ball motion trail
  for (let i = 0; i < state.trail.length; i += 1) {
    const pt = state.trail[i]!;
    const frac = (i + 1) / state.trail.length;
    ctx.save();
    ctx.globalAlpha = frac * (pt.homerun ? 0.65 : 0.35);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(4, pt.r * frac), 0, Math.PI * 2);
    ctx.fillStyle = pt.homerun ? skin.accentColor : "#FFFFFF";
    ctx.fill();
    ctx.restore();
  }

  // Baseball
  if (state.pitchStatus !== "cooldown") {
    const r = Math.max(8, 26 * state.ballScale);
    ctx.save();
    if (state.flyIsHomerun) {
      const aura = ctx.createRadialGradient(state.ballX, state.ballY, r * 0.4, state.ballX, state.ballY, r * 2.2);
      aura.addColorStop(0, "rgba(253, 224, 71, 0.85)");
      aura.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(state.ballX, state.ballY, r * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(state.ballX, state.ballY, r, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#CBD5E1";
    ctx.stroke();

    // Red baseball seams
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = Math.max(1.5, r * 0.11);
    ctx.beginPath();
    ctx.arc(state.ballX - r * 0.55, state.ballY, r * 0.65, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(state.ballX + r * 0.55, state.ballY, r * 0.65, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();
    ctx.restore();
  }

  // Baseball bat at batter grip pivot (right-handed swing across strike zone)
  const swingProgress = state.swingAnimTimer > 0 ? 1 - state.swingAnimTimer / 0.24 : 0;
  const batAngle =
    state.swingAnimTimer > 0
      ? 0.9 - Math.sin(swingProgress * Math.PI) * 2.55
      : 0.72 + Math.sin(state.elapsedSec * 4) * 0.05;

  ctx.save();
  ctx.translate(530, STRIKE_ZONE_Y + 34);
  ctx.rotate(batAngle);
  if (isDrawableImage(batImg)) {
    ctx.drawImage(batImg, -175, -34, 195, 68);
  } else {
    // Sleek lacquered golden-wood baseball bat
    const batGrad = ctx.createLinearGradient(0, -14, -175, 14);
    batGrad.addColorStop(0, "#78350F");
    batGrad.addColorStop(0.35, skin.themePrimary);
    batGrad.addColorStop(1, skin.accentColor);
    ctx.fillStyle = batGrad;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(-165, -18);
    ctx.arc(-165, 0, 18, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FEF3C7";
    ctx.stroke();
  }
  ctx.restore();

  // Firework sparks
  for (const sp of state.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.timer / sp.maxTimer);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  particles?.render(ctx);

  // Floating popups
  for (const p of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(7, 22, 37, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 170, 395, 410, 74, 24);
    ctx.fillStyle = "rgba(7, 22, 37, 0.88)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 433);
  }

  // Bottom hint
  ctx.fillStyle = "rgba(241, 245, 249, 0.76)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("棒球进入金色好球圈时轻触 / 按空格挥棒全垒打!", 375, 845);

  ctx.restore();
}
