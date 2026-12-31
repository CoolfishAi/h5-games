import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { KayakRapidsSkinConfig } from "./manifest.js";
import {
  KAYAK_Y,
  LANE_XS,
  RIVER_LEFT,
  RIVER_RIGHT,
  type KayakRapidsSimulation,
  type RiverItem,
} from "./simulation.js";

function drawRiverItem(
  ctx: CanvasRenderingContext2D,
  item: RiverItem,
  skin: KayakRapidsSkinConfig,
): void {
  if (item.resolved && (item.kind === "buoy" || item.kind === "gate")) {
    return;
  }

  ctx.save();
  ctx.translate(item.x, item.y);

  if (item.kind === "gate") {
    // Glowing twin slalom gate poles & banner arch
    const halfSpan = 46;
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-halfSpan, -14);
    ctx.lineTo(halfSpan, -14);
    ctx.stroke();

    // Glowing pass-through zone water sheen
    drawRoundedRectPath(ctx, -halfSpan + 6, -10, (halfSpan - 6) * 2, 24, 12);
    ctx.fillStyle = "rgba(52, 211, 153, 0.28)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#34D399";
    ctx.stroke();

    for (const px of [-halfSpan, halfSpan]) {
      drawRoundedRectPath(ctx, px - 6, -24, 12, 48, 6);
      ctx.fillStyle = skin.accentColor;
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.fillStyle = "#ECFDF5";
    ctx.font = "900 15px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("旗门", 0, 2);
  } else if (item.kind === "buoy") {
    const pulse = 1 + 0.08 * Math.sin(item.spinPhase);
    ctx.beginPath();
    ctx.arc(0, 0, item.radius * pulse, 0, Math.PI * 2);
    const bGrad = ctx.createRadialGradient(-6, -6, 3, 0, 0, item.radius);
    bGrad.addColorStop(0, "#FEF9C3");
    bGrad.addColorStop(0.55, skin.accentColor);
    bGrad.addColorStop(1, "#B45309");
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    ctx.fillStyle = "#78350F";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", 0, 1);
  } else if (item.kind === "rock") {
    // Jagged canyon basalt boulder with whitewater splash ring
    ctx.beginPath();
    ctx.ellipse(0, 8, item.radius + 9, item.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(224, 242, 254, 0.34)";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-28, 14);
    ctx.lineTo(-32, -8);
    ctx.lineTo(-10, -28);
    ctx.lineTo(18, -22);
    ctx.lineTo(32, 2);
    ctx.lineTo(20, 22);
    ctx.lineTo(-14, 24);
    ctx.closePath();
    const rGrad = ctx.createLinearGradient(-20, -24, 24, 22);
    rGrad.addColorStop(0, "#64748B");
    rGrad.addColorStop(0.5, "#334155");
    rGrad.addColorStop(1, "#0F172A");
    ctx.fillStyle = rGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#94A3B8";
    ctx.stroke();
  } else {
    // Spinning cyan-indigo whirlpool vortex
    ctx.rotate(item.spinPhase);
    for (let ring = 3; ring >= 1; ring -= 1) {
      ctx.beginPath();
      ctx.arc(0, 0, ring * 11, 0, Math.PI * 1.65);
      ctx.strokeStyle = ring === 3 ? "#BAE6FD" : ring === 2 ? skin.themePrimary : "#0F172A";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#020617";
    ctx.fill();
  }

  ctx.restore();
}

export function renderKayakRapids(
  ctx: CanvasRenderingContext2D,
  sim: KayakRapidsSimulation,
  skin: KayakRapidsSkinConfig,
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
    overlayColor: "rgba(6, 33, 51, 0.3)",
  });

  ctx.save();
  if (sim.shakeTimer > 0) {
    const mag = sim.shakeTimer * 32;
    ctx.translate(Math.sin(sim.elapsedSec * 95) * mag, 0);
  }

  const riverW = RIVER_RIGHT - RIVER_LEFT;

  // River gorge channel
  const riverGrad = ctx.createLinearGradient(RIVER_LEFT, 0, RIVER_RIGHT, 0);
  riverGrad.addColorStop(0, skin.themeBgBottom);
  riverGrad.addColorStop(0.22, skin.themeBgTop);
  riverGrad.addColorStop(0.5, skin.themePrimary);
  riverGrad.addColorStop(0.78, skin.themeBgTop);
  riverGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = riverGrad;
  ctx.fillRect(RIVER_LEFT, 0, riverW, 900);

  // Canyon rock riverbanks
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(0, 0, RIVER_LEFT, 900);
  ctx.fillRect(RIVER_RIGHT, 0, 750 - RIVER_RIGHT, 900);

  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(RIVER_LEFT, 0);
  ctx.lineTo(RIVER_LEFT, 900);
  ctx.moveTo(RIVER_RIGHT, 0);
  ctx.lineTo(RIVER_RIGHT, 900);
  ctx.stroke();

  // Animated scrolling whitewater rapids streaks & subtle lane dividers
  ctx.strokeStyle = "rgba(224, 242, 254, 0.22)";
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 14; i += 1) {
    const sx = RIVER_LEFT + 36 + ((i * 97) % (riverW - 72));
    const sy = ((i * 83 + sim.waterScrollY) % 940) - 40;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy + 42);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 16]);
  for (const divX of [282, 468]) {
    ctx.beginPath();
    ctx.moveTo(divX, 0);
    ctx.lineTo(divX, 900);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Target lane subtle guide chevron
  const activeLaneX = LANE_XS[sim.targetLane];
  ctx.fillStyle = "rgba(251, 191, 36, 0.14)";
  ctx.fillRect(activeLaneX - 88, KAYAK_Y - 58, 176, 116);

  // River gates, buoys, rocks & whirlpools
  for (const item of sim.items) {
    drawRiverItem(ctx, item, skin);
  }

  // Kayak wake foam trail
  ctx.strokeStyle = "rgba(240, 249, 255, 0.55)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sim.kayakX - 14, KAYAK_Y + 34);
  ctx.lineTo(sim.kayakX - 30, KAYAK_Y + 96);
  ctx.moveTo(sim.kayakX + 14, KAYAK_Y + 34);
  ctx.lineTo(sim.kayakX + 30, KAYAK_Y + 96);
  ctx.stroke();

  // Kayak hull + double-blade paddle
  const blinkSkip =
    sim.invulnTimer > 0 && Math.floor(sim.invulnTimer * 18) % 2 === 0;
  if (!blinkSkip) {
    ctx.save();
    ctx.translate(sim.kayakX, KAYAK_Y);
    ctx.rotate(sim.kayakTilt);

    // Animated double-blade paddle
    const paddleSwing = Math.sin(sim.paddlePhase) * 0.32;
    ctx.save();
    ctx.rotate(paddleSwing);
    if (isDrawableImage(propImg)) {
      ctx.drawImage(propImg, -56, -24, 112, 48);
    } else {
      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-54, 0);
      ctx.lineTo(54, 0);
      ctx.stroke();
      drawRoundedRectPath(ctx, -64, -9, 20, 18, 6);
      ctx.fillStyle = skin.accentColor;
      ctx.fill();
      drawRoundedRectPath(ctx, 44, -9, 20, 18, 6);
      ctx.fillStyle = skin.accentColor;
      ctx.fill();
    }
    ctx.restore();

    // Sleek pointed kayak hull
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.quadraticCurveTo(24, -14, 20, 26);
    ctx.quadraticCurveTo(0, 52, -20, 26);
    ctx.quadraticCurveTo(-24, -14, 0, -48);
    ctx.closePath();
    const hullGrad = ctx.createLinearGradient(-20, -40, 20, 40);
    hullGrad.addColorStop(0, skin.accentColor);
    hullGrad.addColorStop(0.55, skin.themePrimary);
    hullGrad.addColorStop(1, "#0369A1");
    ctx.fillStyle = hullGrad;
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    // Cockpit helmet
    ctx.beginPath();
    ctx.arc(0, 2, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();

    ctx.restore();
  }

  particles?.render(ctx);

  // Score popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 25px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(6, 33, 51, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Streak banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 180, 392, 390, 72, 24);
    ctx.fillStyle = "rgba(6, 33, 51, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 428);
  }

  // Footer guidance
  ctx.fillStyle = "rgba(224, 242, 254, 0.86)";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("点击左/中/右航道或滑动切道 · 穿旗门躲礁石", 375, 858);

  ctx.restore();
}
