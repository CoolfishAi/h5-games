import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { GuitarHeroSkinConfig } from "./manifest.js";
import {
  GUITAR_LANE_CENTERS,
  GUITAR_LANE_KEYS,
  GUITAR_STRING_NAMES,
  getGuitarComboMultiplier,
  type GuitarHeroState,
} from "./simulation.js";

export function renderGuitarHero(
  ctx: CanvasRenderingContext2D,
  state: GuitarHeroState,
  skin: GuitarHeroSkinConfig,
  propImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  const laneColors: readonly [string, string, string, string] = [
    skin.themePrimary,
    skin.accentColor,
    "#F472B6",
    "#FACC15",
  ];
  const multiplier = getGuitarComboMultiplier(state.combo);

  // Outer rock stage fretboard frame
  drawRoundedRectPath(ctx, 26, 22, 698, 856, 30);
  ctx.fillStyle = "rgba(10, 5, 28, 0.66)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Pulsing neon rock equalizer bars behind upper fretboard
  const barCount = 16;
  const barSpacing = 624 / barCount;
  for (let i = 0; i < barCount; i += 1) {
    const wave =
      0.4 +
      0.6 * Math.abs(Math.sin(state.elapsedSec * (4.8 + (i % 4) * 1.1) + i * 0.7));
    const energy = state.fretGlowTimer > 0 ? 1 : 0.48;
    const barH = Math.round(24 + wave * 110 * energy);
    const bx = 64 + i * barSpacing;
    const by = 278 - barH;
    ctx.fillStyle = i % 2 === 0 ? skin.themePrimary : skin.accentColor;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(bx, by, barSpacing - 10, barH);
  }
  ctx.globalAlpha = 1;

  // Top neon amp console header
  drawRoundedRectPath(ctx, 52, 38, 646, 78, 20);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Guitar icon badge
  ctx.save();
  ctx.translate(96, 77);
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
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🎸", 0, 8);
  }
  ctx.restore();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "900 22px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`PERFECT ${state.perfectCount} · MAX COMBO ${state.maxCombo}`, 138, 72);

  ctx.fillStyle = "rgba(186, 230, 253, 0.88)";
  ctx.font = "600 16px sans-serif";
  ctx.fillText("点击四弦音轨或按 D / F / J / K 卡点拨弦叠倍率", 138, 100);

  // Multiplier fever pill
  drawRoundedRectPath(ctx, 594, 52, 88, 48, 16);
  ctx.fillStyle = multiplier >= 2 ? skin.accentColor : skin.themeBgTop;
  ctx.fill();
  ctx.strokeStyle = multiplier >= 2 ? "#FFFFFF" : skin.themePrimary;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = multiplier >= 2 ? skin.themeBgBottom : "#F8FAFC";
  ctx.font = "900 24px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${multiplier}x`, 638, 84);

  // Fretboard highway background
  const laneTop = 132;
  const laneWidth = 144;
  const laneHeight = 612;

  for (let i = 0; i < 4; i += 1) {
    const cx = GUITAR_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const flash = state.laneFlashTimers[i] ?? 0;
    const vibe = state.stringVibeTimers[i] ?? 0;

    drawRoundedRectPath(ctx, cx - laneWidth / 2, laneTop, laneWidth, laneHeight, 16);
    ctx.fillStyle = flash > 0 ? skin.themeBgTop : "rgba(15, 8, 40, 0.76)";
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? skin.accentColor : color;
    ctx.lineWidth = flash > 0 ? 3.5 : 2;
    ctx.stroke();

    // Scrolling metallic fret bars
    const offset = (state.elapsedSec * state.scrollSpeed * 0.5) % 92;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
    ctx.lineWidth = 2;
    for (let gy = laneTop + offset; gy < state.judgeY; gy += 92) {
      ctx.beginPath();
      ctx.moveTo(cx - laneWidth / 2 + 10, gy);
      ctx.lineTo(cx + laneWidth / 2 - 10, gy);
      ctx.stroke();
    }

    // Glowing guitar string down lane center (vibrates when strummed)
    const wobble = vibe > 0 ? Math.sin(state.elapsedSec * 90) * 6 * (vibe / 0.28) : 0;
    ctx.beginPath();
    ctx.moveTo(cx, laneTop + 8);
    ctx.quadraticCurveTo(cx + wobble, (laneTop + state.judgeY) * 0.5, cx, state.judgeY);
    ctx.strokeStyle = vibe > 0 ? "#FFFFFF" : color;
    ctx.lineWidth = vibe > 0 ? 5 : 3;
    ctx.stroke();
  }

  // Horizontal laser fret strike line
  ctx.save();
  ctx.fillStyle = skin.accentColor;
  ctx.globalAlpha = state.fretGlowTimer > 0 ? 0.48 : 0.22;
  ctx.fillRect(54, state.judgeY - 12, 642, 24);
  ctx.globalAlpha = 1;
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(54, state.judgeY - 3.5, 642, 7);
  ctx.restore();

  // 4 Fret strike rings on strike line
  for (let i = 0; i < 4; i += 1) {
    const cx = GUITAR_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const flash = state.laneFlashTimers[i] ?? 0;

    ctx.beginPath();
    ctx.arc(cx, state.judgeY, 34, 0, Math.PI * 2);
    ctx.fillStyle = flash > 0 ? color : "rgba(10, 5, 28, 0.88)";
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? "#FFFFFF" : color;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = flash > 0 ? skin.themeBgBottom : "#E2E8F0";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(GUITAR_STRING_NAMES[i]!, cx, state.judgeY + 6);
  }

  // Gliding neon guitar note gems
  for (const note of state.notes) {
    const cx = GUITAR_LANE_CENTERS[note.lane];
    const color = laneColors[note.lane];
    ctx.save();
    ctx.globalAlpha = note.missed ? 0.32 : 1;

    ctx.beginPath();
    ctx.arc(cx, note.y, 28, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, note.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();
  }

  // Expanding laser shockwaves
  for (const sw of state.shockwaves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Bottom 4 tactile fret buttons (D / F / J / K)
  for (let i = 0; i < 4; i += 1) {
    const cx = GUITAR_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const flash = state.laneFlashTimers[i] ?? 0;

    drawRoundedRectPath(ctx, cx - 68, 766, 136, 92, 18);
    ctx.fillStyle = flash > 0 ? color : skin.themeBgTop;
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? "#FFFFFF" : color;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = flash > 0 ? skin.themeBgBottom : "#F8FAFC";
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(GUITAR_LANE_KEYS[i]!, cx, 815);

    ctx.fillStyle = flash > 0 ? skin.themeBgBottom : "rgba(224, 242, 254, 0.85)";
    ctx.font = "700 15px sans-serif";
    ctx.fillText(`${GUITAR_STRING_NAMES[i]!} 弦`, cx, 842);
  }

  // Center combo & judgment readout
  if (state.combo >= 2) {
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${state.combo} COMBO`, 375, 214);
  }

  if (state.judgeTimer > 0 && state.judgeText) {
    drawRoundedRectPath(ctx, 195, 236, 360, 62, 20);
    ctx.fillStyle = "rgba(10, 5, 28, 0.88)";
    ctx.fill();
    ctx.strokeStyle = state.judgeColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.judgeColor;
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.judgeText, 375, 277);
  }

  particles?.render(ctx);
}
