import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { ViolinBowSkinConfig } from "./manifest.js";
import {
  VIOLIN_LANE_CENTERS,
  VIOLIN_LANE_KEYS,
  VIOLIN_STRING_NAMES,
  getViolinComboMultiplier,
  type ViolinBowState,
} from "./simulation.js";

const STARFIELD: readonly { readonly x: number; readonly y: number; readonly r: number; readonly phase: number }[] = [
  { x: 90, y: 175, r: 2.5, phase: 0.4 },
  { x: 188, y: 240, r: 2, phase: 1.5 },
  { x: 325, y: 192, r: 3, phase: 2.2 },
  { x: 472, y: 228, r: 2, phase: 0.9 },
  { x: 612, y: 180, r: 2.8, phase: 3.1 },
  { x: 668, y: 318, r: 2.2, phase: 2.6 },
  { x: 104, y: 360, r: 2.2, phase: 1.1 },
  { x: 376, y: 342, r: 2.4, phase: 4.0 },
  { x: 540, y: 410, r: 2, phase: 1.9 },
  { x: 224, y: 492, r: 2.5, phase: 2.8 },
];

export function renderViolinBow(
  ctx: CanvasRenderingContext2D,
  state: ViolinBowState,
  skin: ViolinBowSkinConfig,
  propImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  const laneColors: readonly [string, string, string, string] = [
    skin.themePrimary,
    skin.accentColor,
    "#38BDF8",
    "#F472B6",
  ];
  const multiplier = getViolinComboMultiplier(state.combo);
  const feverActive = state.combo >= 5;

  // Starry classical-meets-neon concert hall frame
  drawRoundedRectPath(ctx, 26, 22, 698, 856, 30);
  ctx.fillStyle = "rgba(9, 7, 26, 0.72)";
  ctx.fill();
  ctx.strokeStyle = feverActive ? skin.accentColor : skin.themePrimary;
  ctx.lineWidth = feverActive ? 4.5 : 3.5;
  ctx.stroke();

  // Twinkling concert starfield & subtle symphony harmonic bars
  const barCount = 12;
  const barSpacing = 612 / barCount;
  for (let i = 0; i < barCount; i += 1) {
    const wave =
      0.35 +
      0.65 * Math.abs(Math.sin(state.elapsedSec * (3.6 + (i % 3) * 0.9) + i * 0.65));
    const energy = state.bridgeGlowTimer > 0 || feverActive ? 1 : 0.45;
    const barH = Math.round(18 + wave * 82 * energy);
    const bx = 70 + i * barSpacing;
    const by = 276 - barH;
    ctx.fillStyle = i % 2 === 0 ? skin.themePrimary : skin.accentColor;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(bx, by, barSpacing - 12, barH);
  }
  ctx.globalAlpha = 1;

  for (const star of STARFIELD) {
    const pulse = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsedSec * 2.6 + star.phase));
    ctx.save();
    ctx.globalAlpha = pulse * (feverActive ? 0.9 : 0.55);
    ctx.fillStyle = skin.accentColor;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Combo fever golden aura halo
  if (feverActive) {
    ctx.save();
    ctx.globalAlpha = 0.14 + 0.08 * Math.sin(state.elapsedSec * 8);
    drawRoundedRectPath(ctx, 40, 128, 670, 622, 22);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    ctx.restore();
  }

  // Top golden symphony header
  drawRoundedRectPath(ctx, 52, 38, 646, 78, 20);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Golden violin prop emblem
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
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 24px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("♪", 0, 8);
  }
  ctx.restore();

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "900 21px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`PERFECT ${state.perfectCount} · 长弓 ${state.sustainCount}`, 138, 72);

  ctx.fillStyle = "rgba(254, 240, 138, 0.88)";
  ctx.font = "600 15px sans-serif";
  ctx.fillText("点击/长按 G·D·A·E 四弦或按 D/F/J/K 运弓演奏", 138, 100);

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

  // 4 Classical-meets-neon string lanes
  const laneTop = 132;
  const laneWidth = 144;
  const laneHeight = 612;

  for (let i = 0; i < 4; i += 1) {
    const cx = VIOLIN_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const flash = state.laneFlashTimers[i] ?? 0;
    const held = state.heldLanes[i] ?? false;
    const shimmer = state.stringShimmerTimers[i] ?? 0;

    drawRoundedRectPath(ctx, cx - laneWidth / 2, laneTop, laneWidth, laneHeight, 16);
    ctx.fillStyle = held || flash > 0 ? skin.themeBgTop : "rgba(15, 11, 38, 0.78)";
    ctx.fill();
    ctx.strokeStyle = held || flash > 0 ? skin.accentColor : color;
    ctx.lineWidth = held || flash > 0 ? 3.5 : 2;
    ctx.stroke();

    // Subtle stave measure guide bars scrolling downward
    const offset = (state.elapsedSec * state.scrollSpeed * 0.45) % 96;
    ctx.strokeStyle = "rgba(253, 224, 71, 0.1)";
    ctx.lineWidth = 1.5;
    for (let gy = laneTop + offset; gy < state.bridgeY; gy += 96) {
      ctx.beginPath();
      ctx.moveTo(cx - laneWidth / 2 + 10, gy);
      ctx.lineTo(cx + laneWidth / 2 - 10, gy);
      ctx.stroke();
    }

    // Glowing bowed violin string down center
    const wobble = shimmer > 0 ? Math.sin(state.elapsedSec * 96) * 5.5 * Math.min(1, shimmer / 0.25) : 0;
    ctx.beginPath();
    ctx.moveTo(cx, laneTop + 8);
    ctx.quadraticCurveTo(cx + wobble, (laneTop + state.bridgeY) * 0.5, cx, state.bridgeY);
    ctx.strokeStyle = held || shimmer > 0 ? "#FFFFFF" : color;
    ctx.lineWidth = held ? 5.5 : shimmer > 0 ? 4.5 : 2.8;
    ctx.stroke();
  }

  // Golden violin bridge strike bar
  ctx.save();
  ctx.fillStyle = skin.accentColor;
  ctx.globalAlpha = state.bridgeGlowTimer > 0 ? 0.48 : 0.22;
  ctx.fillRect(54, state.bridgeY - 12, 642, 24);
  ctx.globalAlpha = 1;
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(54, state.bridgeY - 3.5, 642, 7);
  ctx.restore();

  // Animated sweeping golden violin bow line across bridge when bowing
  if (state.bridgeGlowTimer > 0 || state.heldLanes.some(Boolean)) {
    const bowShift = Math.sin(state.bowPhase) * 70;
    ctx.save();
    ctx.strokeStyle = "#FFFBEB";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(74 + bowShift, state.bridgeY - 18);
    ctx.lineTo(676 + bowShift, state.bridgeY + 14);
    ctx.stroke();
    ctx.restore();
  }

  // 4 Bridge strike rosettes
  for (let i = 0; i < 4; i += 1) {
    const cx = VIOLIN_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const active = (state.laneFlashTimers[i] ?? 0) > 0 || (state.heldLanes[i] ?? false);

    ctx.beginPath();
    ctx.arc(cx, state.bridgeY, 34, 0, Math.PI * 2);
    ctx.fillStyle = active ? color : "rgba(9, 7, 26, 0.88)";
    ctx.fill();
    ctx.strokeStyle = active ? "#FFFFFF" : color;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = active ? skin.themeBgBottom : "#F8FAFC";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(VIOLIN_STRING_NAMES[i]!, cx, state.bridgeY + 6);
  }

  // Falling golden note orbs & sustain ribbons
  for (const note of state.notes) {
    const cx = VIOLIN_LANE_CENTERS[note.lane];
    const color = laneColors[note.lane];
    ctx.save();
    ctx.globalAlpha = note.missed ? 0.3 : 1;

    // Sustain ribbon extending upward from note head
    if (note.holdLength > 0) {
      const headY = note.holding ? state.bridgeY : note.y;
      const tailY = Math.max(laneTop + 8, note.y - note.holdLength);
      const ribbonH = Math.max(0, headY - tailY);
      if (ribbonH > 4) {
        drawRoundedRectPath(ctx, cx - 15, tailY, 30, ribbonH, 14);
        ctx.fillStyle = note.holding ? skin.accentColor : color;
        ctx.globalAlpha = note.missed ? 0.24 : 0.72;
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Luminous inner bow silk line
        ctx.fillStyle = "#FFFBEB";
        ctx.globalAlpha = 0.8;
        ctx.fillRect(cx - 3, tailY + 6, 6, Math.max(0, ribbonH - 12));
        ctx.globalAlpha = note.missed ? 0.3 : 1;
      }
    }

    // Golden note orb head
    const orbY = note.holding ? state.bridgeY : note.y;
    ctx.beginPath();
    ctx.arc(cx, orbY, 28, 0, Math.PI * 2);
    ctx.fillStyle = note.holding ? skin.accentColor : color;
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, orbY, 11, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFBEB";
    ctx.fill();
    ctx.restore();
  }

  // Harmonic ripples on bridge strikes
  for (const r of state.ripples) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Bottom 4 tactile string pads (D / F / J / K)
  for (let i = 0; i < 4; i += 1) {
    const cx = VIOLIN_LANE_CENTERS[i]!;
    const color = laneColors[i]!;
    const active = (state.laneFlashTimers[i] ?? 0) > 0 || (state.heldLanes[i] ?? false);

    drawRoundedRectPath(ctx, cx - 68, 766, 136, 92, 18);
    ctx.fillStyle = active ? color : skin.themeBgTop;
    ctx.fill();
    ctx.strokeStyle = active ? "#FFFFFF" : color;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.fillStyle = active ? skin.themeBgBottom : "#F8FAFC";
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(VIOLIN_LANE_KEYS[i]!, cx, 815);

    ctx.fillStyle = active ? skin.themeBgBottom : "rgba(254, 240, 138, 0.88)";
    ctx.font = "700 15px sans-serif";
    ctx.fillText(`${VIOLIN_STRING_NAMES[i]!} 弦`, cx, 842);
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
    ctx.fillStyle = "rgba(9, 7, 26, 0.88)";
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
