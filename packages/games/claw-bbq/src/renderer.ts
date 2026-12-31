import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { ClawBbqSkinConfig } from "./manifest.js";
import {
  BBQ_BURNT_THRESHOLD,
  BBQ_GOOD_LOW,
  BBQ_PERFECT_HIGH,
  BBQ_PERFECT_LOW,
  BBQ_SLOT_RECTS,
  type BbqSkewerSlot,
  type ClawBbqState,
} from "./simulation.js";

function resolveStageMeta(heat: number): { readonly text: string; readonly color: string } {
  if (heat >= BBQ_BURNT_THRESHOLD) return { text: "焦糊危险!", color: "#FB7185" };
  if (heat >= BBQ_PERFECT_LOW && heat <= BBQ_PERFECT_HIGH) return { text: "金黄完美区!", color: "#FDE047" };
  if (heat >= BBQ_GOOD_LOW) return { text: "香嫩可起签", color: "#FB923C" };
  return { text: "炭烤升温中", color: "#CBD5E1" };
}

function drawSkewerFallback(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  slot: BbqSkewerSlot,
  skin: ClawBbqSkinConfig,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.22 + Math.sin(slot.sizzlePhase) * 0.04);

  // Wooden skewer stick
  ctx.strokeStyle = "#FDE68A";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-74, 0);
  ctx.lineTo(74, 0);
  ctx.stroke();

  // Meat chunks tinted by cooking heat
  const meatColor =
    slot.heat >= BBQ_BURNT_THRESHOLD
      ? "#292524"
      : slot.heat >= BBQ_PERFECT_LOW
        ? skin.themePrimary
        : slot.heat >= BBQ_GOOD_LOW
          ? "#C2410C"
          : "#FCA5A5";

  for (let i = -2; i <= 2; i += 1) {
    drawRoundedRectPath(ctx, i * 24 - 11, -15, 22, 30, 8);
    ctx.fillStyle = meatColor;
    ctx.fill();
    ctx.strokeStyle = slot.heat >= BBQ_PERFECT_LOW ? skin.accentColor : "#7C2D12";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function renderClawBbq(
  ctx: CanvasRenderingContext2D,
  state: ClawBbqState,
  skin: ClawBbqSkinConfig,
  propImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  // Night-market charcoal grill outer frame
  drawRoundedRectPath(ctx, 26, 22, 698, 856, 30);
  ctx.fillStyle = "rgba(26, 10, 6, 0.72)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Glowing charcoal embers along grill bed
  for (let i = 0; i < 14; i += 1) {
    const ex = 64 + i * 48;
    const ey = 812 + Math.sin(i * 1.7) * 14;
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(state.elapsedSec * 3.4 + i * 0.8));
    ctx.save();
    ctx.globalAlpha = 0.25 + pulse * 0.5;
    ctx.fillStyle = i % 2 === 0 ? skin.themePrimary : skin.accentColor;
    ctx.beginPath();
    ctx.arc(ex, ey, 16 + pulse * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Top BBQ stall header
  drawRoundedRectPath(ctx, 54, 40, 642, 78, 20);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#FFFBEB";
  ctx.font = "900 24px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`完美 ${state.perfectCount} · 香嫩 ${state.goodCount} · 连击 ${state.combo}`, 78, 75);

  ctx.fillStyle = "rgba(254, 243, 199, 0.86)";
  ctx.font = "600 17px sans-serif";
  ctx.fillText("点击炭火上的烤串（或按 1-4 / A-S-D-F）在金黄区精准起签", 78, 104);

  // Status banner pill
  drawRoundedRectPath(ctx, 88, 128, 574, 42, 21);
  ctx.fillStyle = "rgba(26, 10, 6, 0.86)";
  ctx.fill();
  ctx.strokeStyle = state.bannerTimer > 0 ? state.bannerColor : skin.themePrimary;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = state.bannerTimer > 0 ? state.bannerColor : "#FEF3C7";
  ctx.font = "800 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(state.bannerText, 375, 156);

  // 4 Charcoal grill skewer slots (2x2)
  for (let i = 0; i < 4; i += 1) {
    const slot = state.slots[i]!;
    const rect = BBQ_SLOT_RECTS[i]!;
    const inPerfect = slot.heat >= BBQ_PERFECT_LOW && slot.heat <= BBQ_PERFECT_HIGH;
    const isRespawning = slot.respawnTimer > 0;
    const stageMeta = resolveStageMeta(slot.heat);

    drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, 24);
    ctx.fillStyle = inPerfect && !isRespawning ? skin.themeBgTop : "rgba(38, 14, 8, 0.84)";
    ctx.fill();
    ctx.strokeStyle =
      slot.flashTimer > 0
        ? slot.flashColor
        : inPerfect && !isRespawning
          ? skin.accentColor
          : skin.themePrimary;
    ctx.lineWidth = inPerfect && !isRespawning ? 4.5 : 2.5;
    ctx.stroke();

    // Grill metal grate bars inside each slot
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 2;
    for (let gy = rect.y + 72; gy <= rect.y + 184; gy += 28) {
      ctx.beginPath();
      ctx.moveTo(rect.x + 18, gy);
      ctx.lineTo(rect.x + rect.width - 18, gy);
      ctx.stroke();
    }

    // Slot title & key hint
    ctx.fillStyle = "#FFFBEB";
    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(slot.label, rect.x + 18, rect.y + 38);

    ctx.fillStyle = skin.accentColor;
    ctx.font = "800 16px sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(rect.keyHint, rect.x + rect.width - 18, rect.y + 36);

    // Skewer sprite or vector fallback
    const spriteCy = rect.y + 128;
    if (isRespawning) {
      ctx.fillStyle = "rgba(254, 243, 199, 0.72)";
      ctx.font = "800 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("上新签中...", rect.cx, spriteCy + 6);
    } else if (isDrawableImage(propImg)) {
      ctx.save();
      ctx.translate(rect.cx, spriteCy);
      ctx.rotate(Math.sin(slot.sizzlePhase) * 0.05);
      const scale = inPerfect ? 1.08 : 1;
      ctx.scale(scale, scale);
      ctx.drawImage(propImg, -58, -58, 116, 116);
      ctx.restore();
    } else {
      drawSkewerFallback(ctx, rect.cx, spriteCy, slot, skin);
    }

    // Stage badge
    ctx.fillStyle = isRespawning ? "#94A3B8" : stageMeta.color;
    ctx.font = "900 19px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isRespawning ? "备料中" : stageMeta.text, rect.cx, rect.y + 214);

    // Heat gauge bar with highlighted golden perfect zone
    const barX = rect.x + 22;
    const barY = rect.y + 232;
    const barW = rect.width - 44;
    const barH = 24;

    drawRoundedRectPath(ctx, barX, barY, barW, barH, 12);
    ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
    ctx.fill();

    // Good zone band
    ctx.fillStyle = "rgba(251, 146, 60, 0.35)";
    ctx.fillRect(barX + barW * BBQ_GOOD_LOW, barY + 2, barW * (BBQ_BURNT_THRESHOLD - BBQ_GOOD_LOW), barH - 4);

    // Golden perfect zone band
    ctx.fillStyle = skin.accentColor;
    ctx.globalAlpha = 0.52;
    ctx.fillRect(barX + barW * BBQ_PERFECT_LOW, barY + 2, barW * (BBQ_PERFECT_HIGH - BBQ_PERFECT_LOW), barH - 4);
    ctx.globalAlpha = 1;

    // Live heat fill
    const clampedHeat = Math.max(0, Math.min(1, slot.heat));
    if (!isRespawning && clampedHeat > 0) {
      drawRoundedRectPath(ctx, barX, barY, Math.max(12, barW * clampedHeat), barH, 12);
      ctx.fillStyle =
        clampedHeat >= BBQ_BURNT_THRESHOLD
          ? "#EF4444"
          : inPerfect
            ? skin.accentColor
            : skin.themePrimary;
      ctx.fill();
    }

    drawRoundedRectPath(ctx, barX, barY, barW, barH, 12);
    ctx.strokeStyle = inPerfect && !isRespawning ? skin.accentColor : "rgba(255,255,255,0.28)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Bottom charcoal footer prompt
  drawRoundedRectPath(ctx, 58, 796, 634, 58, 18);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#FEF3C7";
  ctx.font = "800 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("🔥 完美区 +20+连击 · 香嫩区 +10 · 烤焦断连并自动换新签", 375, 833);

  particles?.render(ctx);
}
