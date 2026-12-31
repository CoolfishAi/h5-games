import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { RhythmDrumSkinConfig } from "./manifest.js";
import type { RhythmDrumState } from "./simulation.js";

export type RhythmDrumBackdropMode = "transparent" | "gradient";

export function resolveRhythmDrumBackdropMode(
  skin: RhythmDrumSkinConfig,
): RhythmDrumBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

export function renderRhythmDrum(
  ctx: CanvasRenderingContext2D,
  state: RhythmDrumState,
  skin: RhythmDrumSkinConfig,
  drumImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  if (resolveRhythmDrumBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 900);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 750, 900);
  }

  // Top combo & stats header
  drawRoundedRectPath(ctx, 48, 36, 654, 76, 22);
  ctx.fillStyle = "rgba(30, 8, 16, 0.82)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#FFFBEB";
  ctx.font = "800 24px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`良 ${state.perfectCount}  ·  可 ${state.goodCount}`, 78, 82);

  ctx.textAlign = "right";
  ctx.fillStyle = state.combo >= 3 ? skin.accentColor : "#FECDD3";
  ctx.font = "900 28px sans-serif";
  ctx.fillText(state.combo > 0 ? `${state.combo} 连击 COMBO!` : "红咚左敲 · 蓝咔右敲", 672, 83);

  // Classic Taiko note lane across middle of canvas
  const laneTop = state.laneY - 74;
  const laneHeight = 148;
  drawRoundedRectPath(ctx, 24, laneTop, 702, laneHeight, 24);
  ctx.fillStyle = "rgba(30, 8, 16, 0.84)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Inner lacquer trim lines
  ctx.strokeStyle = "rgba(250, 204, 21, 0.25)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, laneTop + 14);
  ctx.lineTo(710, laneTop + 14);
  ctx.moveTo(40, laneTop + laneHeight - 14);
  ctx.lineTo(710, laneTop + laneHeight - 14);
  ctx.stroke();

  // Golden hit ring on left (x = 170)
  const pulse = state.ringPulseTimer > 0 ? 1 + state.ringPulseTimer * 0.45 : 1;
  ctx.save();
  ctx.translate(state.hitX, state.laneY);
  ctx.scale(pulse, pulse);

  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(250, 204, 21, 0.16)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 251, 235, 0.65)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Scrolling notes (right-to-left)
  for (let i = state.notes.length - 1; i >= 0; i -= 1) {
    const note = state.notes[i];
    if (!note || note.hit) continue;
    const isDon = note.kind === "don";
    ctx.save();
    ctx.translate(note.x, state.laneY);
    if (note.missed) ctx.globalAlpha = 0.38;

    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFBEB";
    ctx.fill();
    ctx.strokeStyle = "#1E0810";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 33, 0, Math.PI * 2);
    ctx.fillStyle = isDon ? skin.themePrimary : "#0284C7";
    ctx.fill();

    ctx.fillStyle = "#FFFBEB";
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isDon ? "咚" : "咔", 0, 2);
    ctx.restore();
  }

  // Judge banner above drum
  if (state.judgeTimer > 0 && state.judgeText) {
    drawRoundedRectPath(ctx, 205, 386, 340, 56, 20);
    ctx.fillStyle = "rgba(30, 8, 16, 0.88)";
    ctx.fill();
    ctx.strokeStyle = state.judgeColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.judgeColor;
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(state.judgeText, 375, 424);
  }

  // Festive bottom Taiko drum area with left (DON) and right (KA) strike halves
  const drumCenterX = 375;
  const drumCenterY = 660;
  const drumR = 198;

  // Decorative wooden stand
  drawRoundedRectPath(ctx, 175, 760, 400, 74, 24);
  ctx.fillStyle = "#450A0A";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Drum body circle
  ctx.save();
  ctx.translate(drumCenterX, drumCenterY);

  // Outer crimson lacquer rim
  ctx.beginPath();
  ctx.arc(0, 0, drumR + 18, 0, Math.PI * 2);
  ctx.fillStyle = "#7F1D1D";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Drum artwork clipped inside drum head if loaded
  if (isDrawableImage(drumImg)) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, drumR, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.82;
    ctx.drawImage(drumImg, -drumR, -drumR, drumR * 2, drumR * 2);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, drumR, 0, Math.PI * 2);
    ctx.fillStyle = "#FEF3C7";
    ctx.fill();
  }

  // Left half strike overlay (DON - Red)
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, drumR - 4, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
  ctx.fillStyle =
    state.leftFlashTimer > 0
      ? "rgba(225, 29, 72, 0.72)"
      : "rgba(225, 29, 72, 0.34)";
  ctx.fill();

  // Right half strike overlay (KA - Blue)
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, drumR - 4, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle =
    state.rightFlashTimer > 0
      ? "rgba(14, 165, 233, 0.74)"
      : "rgba(2, 132, 199, 0.34)";
  ctx.fill();

  // Center golden divider
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -drumR);
  ctx.lineTo(0, drumR);
  ctx.stroke();

  // Strike pad badges
  ctx.fillStyle = "#FFFBEB";
  ctx.font = "900 58px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("咚", -86, -12);
  ctx.fillText("咔", 86, -12);

  ctx.font = "800 20px sans-serif";
  ctx.fillStyle = "#FEF08A";
  ctx.fillText("左鼓 · F / ←", -86, 48);
  ctx.fillText("右鼓 · J / →", 86, 48);

  // Animated bachi drumsticks on strike
  if (state.leftFlashTimer > 0) {
    ctx.save();
    ctx.rotate(-0.42);
    drawRoundedRectPath(ctx, -180, -14, 135, 20, 10);
    ctx.fillStyle = "#FDE68A";
    ctx.fill();
    ctx.restore();
  }
  if (state.rightFlashTimer > 0) {
    ctx.save();
    ctx.rotate(0.42);
    drawRoundedRectPath(ctx, 45, -14, 135, 20, 10);
    ctx.fillStyle = "#FDE68A";
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // Expanding shockwave rings
  for (const sw of state.shockwaves) {
    const alpha = Math.max(0, sw.life / sw.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 7 * alpha + 2;
    ctx.stroke();
    ctx.restore();
  }

  particles?.render(ctx);
}
