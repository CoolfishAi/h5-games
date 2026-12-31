import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { BoxingPunchSkinConfig } from "./manifest.js";
import {
  BAG_CENTER_OFFSET_Y,
  BAG_PIVOT_X,
  BAG_PIVOT_Y,
  SWEET_SPOT_PROGRESS,
  type BoxingPunchSimulation,
  type GloveStrikeAnim,
} from "./simulation.js";

function drawGloveStrike(
  ctx: CanvasRenderingContext2D,
  strike: GloveStrikeAnim,
  skin: BoxingPunchSkinConfig,
  gloveImg?: AssetImageLike,
): void {
  const t = 1 - strike.timer / strike.maxTimer;
  const punchCurve = Math.sin(Math.min(1, t) * Math.PI);
  const startX =
    strike.side === "left" ? 95 : strike.side === "right" ? 655 : 375;
  const startY = 735;
  const gx = startX + (strike.targetX - startX) * punchCurve;
  const gy = startY + (strike.targetY - startY) * punchCurve;

  ctx.save();
  ctx.translate(gx, gy);
  if (strike.side === "right") {
    ctx.scale(-1, 1);
  }

  if (isDrawableImage(gloveImg)) {
    ctx.drawImage(gloveImg, -64, -64, 128, 128);
  } else {
    // Stylized sculpted boxing glove
    const gGrad = ctx.createRadialGradient(-10, -14, 6, 0, 0, 50);
    gGrad.addColorStop(0, "#FCA5A5");
    gGrad.addColorStop(0.45, skin.themePrimary);
    gGrad.addColorStop(1, "#450A0A");
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fillStyle = gGrad;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle =
      strike.grade === "perfect" ? skin.accentColor : "#FFFFFF";
    ctx.stroke();

    // Wrist cuff
    drawRoundedRectPath(ctx, -28, 28, 56, 22, 8);
    ctx.fillStyle = "#1E293B";
    ctx.fill();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function renderBoxingPunch(
  ctx: CanvasRenderingContext2D,
  sim: BoxingPunchSimulation,
  skin: BoxingPunchSkinConfig,
  gloveImg?: AssetImageLike,
  bgImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  drawBackdrop(ctx, {
    width: 750,
    height: 900,
    topColor: skin.themeBgTop,
    bottomColor: skin.themeBgBottom,
    bgImage: isDrawableImage(bgImg) ? bgImg : undefined,
    overlayColor: "rgba(23, 8, 10, 0.36)",
  });

  const feverMult = sim.getFeverMultiplier();
  const shakeX =
    sim.shakeTimer > 0 ? Math.sin(sim.elapsedSec * 90) * 7 : 0;
  const shakeY =
    sim.shakeTimer > 0 ? Math.cos(sim.elapsedSec * 75) * 5 : 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // Overhead gym ring spotlight cone
  const spotGrad = ctx.createRadialGradient(375, 100, 30, 375, 420, 460);
  spotGrad.addColorStop(
    0,
    feverMult >= 2
      ? "rgba(250, 204, 21, 0.32)"
      : feverMult >= 1.5
        ? "rgba(220, 38, 38, 0.24)"
        : "rgba(255, 255, 255, 0.14)",
  );
  spotGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 80, 750, 740);

  // Gym ring ropes backdrop
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 4;
  for (const ry of [560, 628, 696]) {
    ctx.beginPath();
    ctx.moveTo(40, ry);
    ctx.lineTo(710, ry);
    ctx.stroke();
  }

  // Ceiling steel bracket
  drawRoundedRectPath(ctx, 325, 76, 100, 22, 10);
  ctx.fillStyle = "#334155";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Swinging Heavy Punching Bag
  ctx.save();
  ctx.translate(BAG_PIVOT_X, BAG_PIVOT_Y);
  ctx.rotate(sim.bagAngle);

  // Suspension chains
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-42, 148);
  ctx.moveTo(0, 0);
  ctx.lineTo(42, 148);
  ctx.stroke();

  // Bag body with impact squash
  const bagScaleX = 1 + sim.bagSquash * 0.65;
  const bagScaleY = 1 - sim.bagSquash * 0.4;
  ctx.save();
  ctx.translate(0, BAG_CENTER_OFFSET_Y);
  ctx.scale(bagScaleX, bagScaleY);

  // Fever aura around bag
  if (feverMult > 1) {
    drawRoundedRectPath(ctx, -108, -206, 216, 412, 92);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = feverMult >= 2 ? 7 : 4;
    ctx.stroke();
  }

  drawRoundedRectPath(ctx, -96, -196, 192, 392, 84);
  const bagGrad = ctx.createLinearGradient(-96, 0, 96, 0);
  bagGrad.addColorStop(0, "#450A0A");
  bagGrad.addColorStop(0.32, sim.bagFlashTimer > 0 ? "#F87171" : skin.themePrimary);
  bagGrad.addColorStop(0.68, "#991B1B");
  bagGrad.addColorStop(1, "#2A0709");
  ctx.fillStyle = bagGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Leather reinforcement bands
  ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
  ctx.fillRect(-94, -148, 188, 22);
  ctx.fillRect(-94, 126, 188, 22);

  // Center emblem stripe
  ctx.fillStyle = "rgba(250, 204, 21, 0.25)";
  ctx.fillRect(-16, -124, 32, 248);
  ctx.restore();
  ctx.restore();

  // Glowing pulsing timing target rings on bag
  for (const cue of sim.cues) {
    const pt = sim.getBagWorldPoint(cue.offsetX, cue.offsetY);
    const progress = cue.elapsed / cue.durationSec;
    const isCenter = cue.side === "center";
    const ringColor = isCenter
      ? skin.accentColor
      : cue.side === "left"
        ? "#38BDF8"
        : "#FB7185";
    const targetRadius = isCenter ? 46 : 40;
    const shrinkFactor = Math.max(0.55, 1 + (SWEET_SPOT_PROGRESS - progress) * 1.45);
    const approachRadius = targetRadius * shrinkFactor;

    // Inner sweet-spot circle
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, targetRadius, 0, Math.PI * 2);
    ctx.fillStyle = isCenter
      ? "rgba(250, 204, 21, 0.24)"
      : "rgba(15, 23, 42, 0.56)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = ringColor;
    ctx.stroke();

    // Shrinking approach ring
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, approachRadius, 0, Math.PI * 2);
    ctx.lineWidth = Math.abs(progress - SWEET_SPOT_PROGRESS) <= 0.12 ? 6 : 3.5;
    ctx.strokeStyle =
      Math.abs(progress - SWEET_SPOT_PROGRESS) <= 0.12 ? "#FEF08A" : "#FFFFFF";
    ctx.stroke();

    // Directional cue label
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      isCenter ? "重击!" : cue.side === "left" ? "左拳" : "右拳",
      pt.x,
      pt.y,
    );
  }

  // Impact shockwave rings
  for (const r of sim.rings) {
    const t = 1 - r.timer / r.maxTimer;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(r.x, r.y, 30 + t * 64, 0, Math.PI * 2);
    ctx.lineWidth = 6 * (1 - t) + 1;
    ctx.strokeStyle = r.color;
    ctx.stroke();
    ctx.restore();
  }

  // Animated boxing glove strikes
  for (const strike of sim.strikes) {
    drawGloveStrike(ctx, strike, skin, gloveImg);
  }

  particles?.render(ctx);

  // Bottom Left / Power / Right tactile punch pads
  const pads: readonly {
    readonly x: number;
    readonly w: number;
    readonly label: string;
    readonly sub: string;
    readonly border: string;
  }[] = [
    { x: 52, w: 204, label: "左勾拳", sub: "点击左侧 / ←", border: "#38BDF8" },
    { x: 274, w: 202, label: "重击暴扣", sub: "点击中间 / 空格", border: skin.accentColor },
    { x: 494, w: 204, label: "右直拳", sub: "点击右侧 / →", border: "#FB7185" },
  ];
  for (const pad of pads) {
    drawRoundedRectPath(ctx, pad.x, 760, pad.w, 86, 22);
    ctx.fillStyle = "rgba(23, 8, 10, 0.82)";
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = pad.border;
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pad.label, pad.x + pad.w / 2, 792);
    ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
    ctx.font = "700 13px sans-serif";
    ctx.fillText(pad.sub, pad.x + pad.w / 2, 822);
  }

  // Fever badge
  if (feverMult > 1) {
    drawRoundedRectPath(ctx, 265, 108, 220, 38, 19);
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`🔥 连击狂潮 ×${feverMult.toFixed(1)}`, 375, 127);
  }

  // Score popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(23, 8, 10, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 185, 668, 380, 66, 22);
    ctx.fillStyle = "rgba(23, 8, 10, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 701);
  }

  ctx.restore();
}
