import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { PotteryWheelSkinConfig } from "./manifest.js";
import {
  POTTERY_BAND_YS,
  POTTERY_BUTTONS,
  POTTERY_CENTER_X,
  POTTERY_TARGET_ACCURACY,
  getCurrentPotteryShape,
  type PotteryWheelState,
} from "./simulation.js";

function traceSymmetricProfilePath(
  ctx: CanvasRenderingContext2D,
  radii: readonly number[],
): void {
  const topY = POTTERY_BAND_YS[0]!;
  const bottomY = POTTERY_BAND_YS[6]!;

  ctx.beginPath();
  ctx.moveTo(POTTERY_CENTER_X - radii[0]!, topY);

  // Left edge top -> bottom
  for (let i = 0; i < 6; i += 1) {
    const x1 = POTTERY_CENTER_X - radii[i]!;
    const y1 = POTTERY_BAND_YS[i]!;
    const x2 = POTTERY_CENTER_X - radii[i + 1]!;
    const y2 = POTTERY_BAND_YS[i + 1]!;
    const midY = (y1 + y2) * 0.5;
    ctx.quadraticCurveTo(x1, midY, (x1 + x2) * 0.5, midY);
    ctx.quadraticCurveTo(x2, midY, x2, y2);
  }

  // Foot base
  ctx.lineTo(POTTERY_CENTER_X + radii[6]!, bottomY);

  // Right edge bottom -> top
  for (let i = 6; i > 0; i -= 1) {
    const x1 = POTTERY_CENTER_X + radii[i]!;
    const y1 = POTTERY_BAND_YS[i]!;
    const x2 = POTTERY_CENTER_X + radii[i - 1]!;
    const y2 = POTTERY_BAND_YS[i - 1]!;
    const midY = (y1 + y2) * 0.5;
    ctx.quadraticCurveTo(x1, midY, (x1 + x2) * 0.5, midY);
    ctx.quadraticCurveTo(x2, midY, x2, y2);
  }

  ctx.closePath();
}

export function renderPotteryWheel(
  ctx: CanvasRenderingContext2D,
  state: PotteryWheelState,
  skin: PotteryWheelSkinConfig,
  propImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);
  const shape = getCurrentPotteryShape(state);
  const accPct = Math.round(state.accuracy * 100);
  const targetPct = Math.round(POTTERY_TARGET_ACCURACY * 100);

  // Studio porcelain kiln frame
  drawRoundedRectPath(ctx, 26, 22, 698, 856, 30);
  ctx.fillStyle = "rgba(11, 22, 44, 0.72)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Top console header
  drawRoundedRectPath(ctx, 50, 38, 650, 92, 22);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Porcelain prop emblem
  ctx.save();
  ctx.translate(96, 84);
  if (isDrawableImage(propImg)) {
    ctx.drawImage(propImg, -28, -28, 56, 56);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fillStyle = skin.themeBgTop;
    ctx.fill();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("瓷", 0, 8);
  }
  ctx.restore();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "900 22px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`器型：${shape.name}`, 138, 72);

  ctx.fillStyle = "rgba(226, 232, 240, 0.86)";
  ctx.font = "600 15px sans-serif";
  ctx.fillText(`${shape.subtitle} · 拖动泥坯或点击 +/- 塑形`, 138, 102);

  // Vases fired pill
  drawRoundedRectPath(ctx, 566, 54, 118, 58, 16);
  ctx.fillStyle = skin.themeBgTop;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = skin.accentColor;
  ctx.font = "900 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${state.vasesFired} 件`, 625, 82);
  ctx.fillStyle = "#E2E8F0";
  ctx.font = "700 12px sans-serif";
  ctx.fillText(`${state.combo} 连窑`, 625, 102);

  // Accuracy gauge strip
  drawRoundedRectPath(ctx, 58, 146, 634, 42, 14);
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.fill();
  ctx.strokeStyle = "rgba(253, 230, 138, 0.36)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const barX = 196;
  const barY = 160;
  const barW = 376;
  const barH = 14;
  drawRoundedRectPath(ctx, barX, barY, barW, barH, 7);
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  ctx.fill();

  const fillW = Math.max(12, Math.min(barW, Math.round(barW * state.accuracy)));
  drawRoundedRectPath(ctx, barX, barY, fillW, barH, 7);
  ctx.fillStyle = state.accuracy >= 0.72 ? skin.accentColor : skin.themePrimary;
  ctx.fill();

  // 82% threshold tick on accuracy bar
  const threshX = barX + Math.round(barW * POTTERY_TARGET_ACCURACY);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(threshX - 1.5, barY - 4, 3, barH + 8);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "800 16px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`贴合度 ${accPct}%`, 74, 173);

  ctx.fillStyle = skin.accentColor;
  ctx.font = "800 15px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(`出窑 ${targetPct}%`, 676, 173);

  // Subtle kiln glow backdrop behind clay
  ctx.save();
  ctx.beginPath();
  ctx.arc(POTTERY_CENTER_X, 440, 230, 0, Math.PI * 2);
  ctx.fillStyle = state.firingFlashTimer > 0 ? skin.accentColor : skin.themePrimary;
  ctx.globalAlpha = state.firingFlashTimer > 0 ? 0.34 : 0.12;
  ctx.fill();
  ctx.restore();

  // Rotating wooden/bronze pottery turntable wheel at base
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(POTTERY_CENTER_X, 650, 210, 44, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#451A03";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(POTTERY_CENTER_X, 636, 198, 36, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#78350F";
  ctx.fill();
  ctx.strokeStyle = "rgba(253, 230, 138, 0.6)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Spinning wheel spoke ticks
  for (let i = 0; i < 6; i += 1) {
    const a = state.wheelAngle + (i * Math.PI) / 3;
    const rx = Math.cos(a) * 165;
    const ry = Math.sin(a) * 26;
    ctx.beginPath();
    ctx.moveTo(POTTERY_CENTER_X, 636);
    ctx.lineTo(POTTERY_CENTER_X + rx, 636 + ry);
    ctx.strokeStyle = "rgba(254, 243, 199, 0.25)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();

  // Clay body fill (porcelain white + cobalt glaze tint as accuracy rises)
  ctx.save();
  traceSymmetricProfilePath(ctx, state.radii);
  ctx.fillStyle = "#F1F5F9";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Horizontal lathe throwing rings & cobalt Ming floral stripe motifs
  ctx.clip();
  const glazeAlpha = Math.max(0.18, Math.min(0.88, (state.accuracy - 0.35) * 1.4));
  for (let i = 0; i < 7; i += 1) {
    const y = POTTERY_BAND_YS[i]!;
    const r = state.radii[i]!;
    const sheenOffset = Math.sin(state.wheelAngle * 2 + i * 0.7) * 18;

    // Cobalt blue-and-white decorative band on shoulder & lower belly
    if (i === 1 || i === 3 || i === 5) {
      ctx.fillStyle = skin.themePrimary;
      ctx.globalAlpha = glazeAlpha * (i === 3 ? 0.42 : 0.28);
      ctx.fillRect(POTTERY_CENTER_X - r - 8, y - 12, (r + 8) * 2, 24);
    }

    // Specular rotating porcelain highlight
    ctx.fillStyle = "#FFFFFF";
    ctx.globalAlpha = 0.38;
    ctx.fillRect(POTTERY_CENTER_X - r * 0.56 + sheenOffset, y - 24, 26, 48);

    // Subtle lathe groove
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = "#1E3A8A";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(POTTERY_CENTER_X - r, y);
    ctx.lineTo(POTTERY_CENTER_X + r, y);
    ctx.stroke();
  }
  ctx.restore();

  // Glowing dashed target Ming vase silhouette
  ctx.save();
  if (typeof ctx.setLineDash === "function") {
    ctx.setLineDash([12, 9]);
  }
  traceSymmetricProfilePath(ctx, shape.targetRadii);
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 4;
  ctx.stroke();
  if (typeof ctx.setLineDash === "function") {
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 7 ring guides + active band caliper drag handles
  for (let i = 0; i < 7; i += 1) {
    const y = POTTERY_BAND_YS[i]!;
    const r = state.radii[i]!;
    const targetR = shape.targetRadii[i]!;
    const close = Math.abs(r - targetR) <= 16;
    const isActive = i === state.activeBand;

    // Small target guide dots
    ctx.fillStyle = close ? "#4ADE80" : skin.accentColor;
    ctx.beginPath();
    ctx.arc(POTTERY_CENTER_X - targetR, y, isActive ? 6 : 4, 0, Math.PI * 2);
    ctx.arc(POTTERY_CENTER_X + targetR, y, isActive ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();

    if (isActive) {
      // Horizontal active sculpt guide line
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(POTTERY_CENTER_X - r, y);
      ctx.lineTo(POTTERY_CENTER_X + r, y);
      ctx.stroke();

      // Tactile left & right sculpting handles
      for (const sign of [-1, 1] as const) {
        const hx = POTTERY_CENTER_X + sign * r;
        ctx.beginPath();
        ctx.arc(hx, y, 15, 0, Math.PI * 2);
        ctx.fillStyle = close ? "#4ADE80" : skin.themePrimary;
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  }

  // Active layer caption strip
  ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
  ctx.font = "700 16px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    `当前拉坯：第 ${state.activeBand + 1} / 7 层 · 左右拖动泥坯或点击下方按钮微调`,
    POTTERY_CENTER_X,
    732,
  );

  // Bottom 4 tactile sculpt buttons
  for (const btn of POTTERY_BUTTONS) {
    const isSculptBtn = btn.action === "narrow" || btn.action === "widen";
    drawRoundedRectPath(ctx, btn.x, btn.y, btn.w, btn.h, 18);
    ctx.fillStyle = isSculptBtn ? skin.themePrimary : skin.themeBgTop;
    ctx.fill();
    ctx.strokeStyle = isSculptBtn ? skin.accentColor : "rgba(255, 255, 255, 0.32)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + 42);

    ctx.fillStyle = "rgba(253, 230, 138, 0.9)";
    ctx.font = "700 13px sans-serif";
    ctx.fillText(btn.sub, btn.x + btn.w / 2, btn.y + 68);
  }

  // Kiln glaze firing banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 135, 200, 480, 58, 18);
    ctx.fillStyle = "rgba(11, 22, 44, 0.92)";
    ctx.fill();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.bannerText, POTTERY_CENTER_X, 238);
  }

  particles?.render(ctx);
}
