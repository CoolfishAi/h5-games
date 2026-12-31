import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { DjScratchSkinConfig } from "./manifest.js";
import {
  DJ_LANE_CENTERS,
  DJ_LANE_LABELS,
  type DjScratchState,
} from "./simulation.js";

const LANE_KEY_HINTS: readonly [string, string, string] = ["A / 1", "S / 2", "D / 3"];

function drawRoundedRect(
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

export function renderDjScratch(
  ctx: CanvasRenderingContext2D,
  state: DjScratchState,
  skin: DjScratchSkinConfig,
  deckImg?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  const laneColors: readonly [string, string, string] = [
    skin.themePrimary,
    skin.accentColor,
    "#FACC15",
  ];

  // Outer cyber booth frame
  drawRoundedRect(ctx, 28, 22, 694, 856, 30);
  ctx.fillStyle = "rgba(9, 6, 30, 0.56)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Pulsing neon spectrum visualizer bars behind lanes
  const barCount = 18;
  const barSpacing = 620 / barCount;
  for (let i = 0; i < barCount; i += 1) {
    const wave =
      0.45 +
      0.55 *
        Math.abs(
          Math.sin(state.elapsedSec * (5.2 + (i % 4) * 1.1) + i * 0.65),
        );
    const barH = Math.round(30 + wave * 120 * state.spectrumEnergy);
    const bx = 66 + i * barSpacing;
    const by = 290 - barH;
    ctx.fillStyle = i % 2 === 0 ? skin.themePrimary : skin.accentColor;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(bx, by, barSpacing - 10, barH);
  }
  ctx.globalAlpha = 1;

  // Top DJ console header
  drawRoundedRect(ctx, 56, 38, 638, 76, 20);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Spinning turntable emblem or deckImg
  ctx.save();
  ctx.translate(102, 76);
  ctx.rotate(state.elapsedSec * 2.8);
  if (deckImg) {
    ctx.drawImage(deckImg as CanvasImageSource, -28, -28, 56, 56);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fillStyle = "#1E1B4B";
    ctx.fill();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "900 23px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`PERFECT ${state.perfectCount} · MAX COMBO ${state.maxCombo}`, 144, 72);

  ctx.fillStyle = "rgba(186, 230, 253, 0.85)";
  ctx.font = "600 17px sans-serif";
  ctx.fillText("音符触及激光线点击三轨打碟（键盘 A / S / D 或 1 / 2 / 3）", 144, 100);

  // 3 Vertical DJ highway lanes
  const laneTop = 128;
  const laneWidth = 172;
  const laneHeight = 612;

  for (let i = 0; i < 3; i += 1) {
    const cx = DJ_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const flash = state.laneFlashTimers[i] ?? 0;

    drawRoundedRect(ctx, cx - laneWidth / 2, laneTop, laneWidth, laneHeight, 18);
    ctx.fillStyle = flash > 0 ? skin.themeBgTop : "rgba(15, 10, 42, 0.72)";
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? skin.accentColor : color;
    ctx.lineWidth = flash > 0 ? 4 : 2;
    ctx.stroke();

    // Subtle scrolling tempo grid lines inside lane
    const offset = (state.elapsedSec * state.scrollSpeed * 0.5) % 88;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 2;
    for (let gy = laneTop + offset; gy < state.judgeY; gy += 88) {
      ctx.beginPath();
      ctx.moveTo(cx - laneWidth / 2 + 12, gy);
      ctx.lineTo(cx + laneWidth / 2 - 12, gy);
      ctx.stroke();
    }
  }

  // Horizontal laser turntable judgment bar at y = 720
  const pulse = state.laserPulseTimer > 0 ? 1 : 0;
  ctx.save();
  ctx.fillStyle = skin.accentColor;
  ctx.globalAlpha = pulse ? 0.42 : 0.22;
  ctx.fillRect(62, state.judgeY - 12, 626, 24);
  ctx.globalAlpha = 1;
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(62, state.judgeY - 3.5, 626, 7);
  ctx.restore();

  // Lane target receptors on laser line
  for (let i = 0; i < 3; i += 1) {
    const cx = DJ_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const flash = state.laneFlashTimers[i] ?? 0;
    drawRoundedRect(ctx, cx - 64, state.judgeY - 18, 128, 36, 14);
    ctx.fillStyle = flash > 0 ? color : "rgba(9, 6, 30, 0.84)";
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? "#FFFFFF" : color;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  // Falling neon beat blocks
  for (const note of state.notes) {
    const cx = DJ_LANE_CENTERS[note.lane];
    const color = laneColors[note.lane];
    ctx.save();
    ctx.globalAlpha = note.missed ? 0.35 : 1;
    drawRoundedRect(ctx, cx - 58, note.y - 20, 116, 40, 14);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner bright neon core bar
    drawRoundedRect(ctx, cx - 36, note.y - 6, 72, 12, 6);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();
  }

  // Expanding neon hit shockwaves
  for (const fl of state.flashes) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.strokeStyle = fl.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(fl.x, fl.y, fl.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Bottom 3 tactile DJ pads (BASS / SYNTH / DROP)
  for (let i = 0; i < 3; i += 1) {
    const cx = DJ_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const label = DJ_LANE_LABELS[i]!;
    const hint = LANE_KEY_HINTS[i]!;
    const flash = state.laneFlashTimers[i] ?? 0;

    drawRoundedRect(ctx, cx - 80, 756, 160, 102, 20);
    ctx.fillStyle = flash > 0 ? color : skin.themeBgTop;
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? "#FFFFFF" : color;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = flash > 0 ? skin.themeBgBottom : "#F8FAFC";
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, cx, 804);

    ctx.fillStyle = flash > 0 ? skin.themeBgBottom : "rgba(224, 242, 254, 0.85)";
    ctx.font = "700 16px sans-serif";
    ctx.fillText(hint, cx, 836);
  }

  // Center combo & judgment readout
  if (state.combo >= 2) {
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${state.combo} COMBO`, 375, 210);
  }

  if (state.judgeTimer > 0 && state.judgeText) {
    drawRoundedRect(ctx, 215, 232, 320, 62, 20);
    ctx.fillStyle = "rgba(9, 6, 30, 0.88)";
    ctx.fill();
    ctx.strokeStyle = state.judgeColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.judgeColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.judgeText, 375, 274);
  }
}
