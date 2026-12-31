import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { FrogCrossSkinConfig } from "./manifest.js";
import {
  FROG_LANE_Y,
  type FrogCrossState,
  type LilyPad,
  type PondFirefly,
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

function drawLilyPad(
  ctx: CanvasRenderingContext2D,
  pad: LilyPad,
  skin: FrogCrossSkinConfig,
): void {
  ctx.save();
  ctx.translate(pad.x, pad.y);

  // Subtle water ripple shadow
  ctx.strokeStyle = "rgba(167, 243, 208, 0.24)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 6, pad.radiusX + 7, 30, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Notched emerald lily pad disc
  const startA = pad.notchAngle + 0.26;
  const endA = pad.notchAngle + Math.PI * 2 - 0.26;
  ctx.save();
  ctx.scale(1, 0.44);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, pad.radiusX, startA, endA);
  ctx.closePath();
  const padGrad = ctx.createRadialGradient(-10, -10, 6, 0, 0, pad.radiusX);
  padGrad.addColorStop(0, "#34D399");
  padGrad.addColorStop(0.7, skin.themePrimary);
  padGrad.addColorStop(1, skin.themeBgTop);
  ctx.fillStyle = padGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#A7F3D0";
  ctx.stroke();

  // Radial leaf veins
  ctx.strokeStyle = "rgba(236, 253, 245, 0.32)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    const a = startA + ((endA - startA) * (i + 0.5)) / 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (pad.radiusX - 10), Math.sin(a) * (pad.radiusX - 10));
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawFirefly(
  ctx: CanvasRenderingContext2D,
  fly: PondFirefly,
  elapsedSec: number,
  skin: FrogCrossSkinConfig,
): void {
  if (fly.collected) return;
  const pulse = 0.82 + Math.sin(elapsedSec * 7 + fly.phase) * 0.24;
  ctx.save();
  ctx.translate(fly.x, fly.y);

  const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 28 * pulse);
  glow.addColorStop(0, "rgba(253, 224, 71, 0.92)");
  glow.addColorStop(0.5, "rgba(253, 224, 71, 0.38)");
  glow.addColorStop(1, "rgba(253, 224, 71, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 28 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Tiny shimmering wings
  ctx.fillStyle = "rgba(254, 249, 195, 0.78)";
  ctx.beginPath();
  ctx.ellipse(-9, -4, 7, 4, -0.45, 0, Math.PI * 2);
  ctx.ellipse(9, -4, 7, 4, 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Glowing core
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
}

function drawGoldenLotus(ctx: CanvasRenderingContext2D, x: number, y: number, skin: FrogCrossSkinConfig): void {
  ctx.save();
  ctx.translate(x, y);
  const petals = [-0.7, -0.35, 0, 0.35, 0.7];
  for (const ang of petals) {
    ctx.save();
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, -12, 8, 17, 0, 0, Math.PI * 2);
    ctx.fillStyle = ang === 0 ? skin.accentColor : "#FEF08A";
    ctx.fill();
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 2, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#F59E0B";
  ctx.fill();
  ctx.restore();
}

function drawFrog(
  ctx: CanvasRenderingContext2D,
  state: FrogCrossState,
  skin: FrogCrossSkinConfig,
  img?: AssetImageLike,
): void {
  if (state.respawnMode === "splash") return;

  const hopT = state.hopActive
    ? 1 - state.hopTimer / Math.max(0.001, state.hopDuration)
    : 0;
  const arcLift = state.hopActive ? Math.sin(hopT * Math.PI) * 34 : 0;
  const scale = state.hopActive ? 1 + Math.sin(hopT * Math.PI) * 0.16 : 1;

  // Ground/pad shadow
  ctx.save();
  ctx.fillStyle = "rgba(3, 29, 26, 0.45)";
  ctx.beginPath();
  ctx.ellipse(state.frogX, state.frogY + 14, 30 * (1 - arcLift / 120), 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(state.frogX, state.frogY - arcLift);
  ctx.scale(scale, scale);

  if (img) {
    ctx.drawImage(img as CanvasImageSource, -46, -48, 92, 92);
  } else {
    // Frog body
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 24, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#22C55E";
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = "#ECFDF5";
    ctx.stroke();

    // Belly highlight
    ctx.beginPath();
    ctx.ellipse(0, 6, 16, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#BBF7D0";
    ctx.fill();

    // Eyes
    for (const ex of [-13, 13]) {
      ctx.beginPath();
      ctx.arc(ex, -19, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = "#065F46";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, -21, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#0F172A";
      ctx.fill();
    }

    // Golden crown
    ctx.beginPath();
    ctx.moveTo(-10, -27);
    ctx.lineTo(-6, -37);
    ctx.lineTo(0, -30);
    ctx.lineTo(6, -37);
    ctx.lineTo(10, -27);
    ctx.closePath();
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
  }
  ctx.restore();
}

export function renderFrogCross(
  ctx: CanvasRenderingContext2D,
  state: FrogCrossState,
  skin: FrogCrossSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = 9 * (state.shakeTimer / 0.28);
    ctx.translate(
      Math.sin(state.elapsedSec * 96) * mag,
      Math.cos(state.elapsedSec * 82) * mag * 0.6,
    );
  }

  // Starlit lotus pond water backdrop tinted by active skin
  const pondGrad = ctx.createLinearGradient(0, 0, 0, 900);
  pondGrad.addColorStop(0, skin.themeBgTop);
  pondGrad.addColorStop(0.5, "rgba(6, 78, 59, 0.88)");
  pondGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = pondGrad;
  ctx.fillRect(0, 0, 750, 900);

  // Shimmering horizontal river current hints for lanes 1..5
  ctx.strokeStyle = "rgba(167, 243, 208, 0.14)";
  ctx.lineWidth = 2.5;
  for (let row = 1; row <= 5; row += 1) {
    const ry = FROG_LANE_Y[row]!;
    const flow = ((state.elapsedSec * (row % 2 === 1 ? 38 : -38)) % 150 + 150) % 150;
    for (let x = -150 + flow; x < 840; x += 150) {
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.quadraticCurveTo(x + 32, ry - 6, x + 64, ry);
      ctx.stroke();
    }
  }

  // Top Golden Lotus Goal Bank (row 6)
  drawRoundedRectPath(ctx, 22, 102, 706, 94, 24);
  const topBankGrad = ctx.createLinearGradient(0, 102, 0, 196);
  topBankGrad.addColorStop(0, skin.themeBgTop);
  topBankGrad.addColorStop(1, skin.themePrimary);
  ctx.fillStyle = topBankGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  for (const lx of [130, 290, 460, 620]) {
    drawGoldenLotus(ctx, lx, 152, skin);
  }
  ctx.fillStyle = "#FEF9C3";
  ctx.font = "900 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("金莲宝岸 · 登岸 +40", 375, 184);

  // Bottom Starting Moss Bank (row 0)
  drawRoundedRectPath(ctx, 22, 718, 706, 96, 24);
  const botBankGrad = ctx.createLinearGradient(0, 718, 0, 814);
  botBankGrad.addColorStop(0, skin.themePrimary);
  botBankGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = botBankGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(167, 243, 208, 0.55)";
  ctx.stroke();

  // Water ripples
  for (const r of state.ripples) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, r.timer / r.maxTimer);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Lily pads & fireflies
  for (const pad of state.pads) drawLilyPad(ctx, pad, skin);
  for (const fly of state.fireflies) drawFirefly(ctx, fly, state.elapsedSec, skin);

  // Frog
  drawFrog(ctx, state, skin, img);

  // Sparks
  for (const sp of state.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.timer / sp.maxTimer);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Popups
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.timer / (pop.maxTimer * 0.45)));
    ctx.font = "900 25px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(3, 29, 26, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 185, 405, 380, 68, 22);
    ctx.fillStyle = "rgba(3, 29, 26, 0.88)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 440);
  }

  // Bottom hint
  ctx.fillStyle = "rgba(236, 253, 245, 0.88)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("轻触屏幕 / 空格向前跳荷叶 · 左右滑动或方向键微调位置", 375, 855);

  ctx.restore();
}
