import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { TennisRallySkinConfig } from "./manifest.js";
import {
  BALL_RADIUS,
  BOT_HALF_W,
  BOT_Y,
  COURT_BOTTOM,
  COURT_LEFT,
  COURT_RIGHT,
  COURT_TOP,
  NET_Y,
  PLAYER_HALF_W,
  PLAYER_Y,
  type TennisRallySimulation,
} from "./simulation.js";

function drawRacket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  halfW: number,
  primary: string,
  accent: string,
  swinging: boolean,
  isPlayer: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);

  if (swinging) {
    ctx.beginPath();
    ctx.arc(0, isPlayer ? -8 : 8, halfW + 14, isPlayer ? Math.PI : 0, isPlayer ? Math.PI * 2 : Math.PI);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Handle & glow pad
  drawRoundedRectPath(ctx, -halfW, -12, halfW * 2, 24, 12);
  const grad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
  grad.addColorStop(0, primary);
  grad.addColorStop(0.5, accent);
  grad.addColorStop(1, primary);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  // Sweet-spot highlight center strip
  drawRoundedRectPath(ctx, -halfW * 0.34, -8, halfW * 0.68, 16, 8);
  ctx.fillStyle = swinging ? "#FEF08A" : "rgba(255, 255, 255, 0.38)";
  ctx.fill();
  ctx.restore();
}

export function renderTennisRally(
  ctx: CanvasRenderingContext2D,
  sim: TennisRallySimulation,
  skin: TennisRallySkinConfig,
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
    overlayColor: "rgba(7, 13, 31, 0.36)",
  });

  const courtW = COURT_RIGHT - COURT_LEFT;
  const courtH = COURT_BOTTOM - COURT_TOP;

  ctx.save();
  if (sim.shakeTimer > 0) {
    const mag = sim.shakeTimer * 36;
    ctx.translate(
      Math.sin(sim.elapsedSec * 90) * mag,
      Math.cos(sim.elapsedSec * 110) * mag,
    );
  }

  // Outer neon stadium apron
  drawRoundedRectPath(ctx, COURT_LEFT - 18, COURT_TOP - 18, courtW + 36, courtH + 36, 26);
  ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Hard court surface
  drawRoundedRectPath(ctx, COURT_LEFT, COURT_TOP, courtW, courtH, 16);
  const courtGrad = ctx.createLinearGradient(0, COURT_TOP, 0, COURT_BOTTOM);
  courtGrad.addColorStop(0, "#0F3D5E");
  courtGrad.addColorStop(0.5, "#0B5345");
  courtGrad.addColorStop(1, "#0F3D5E");
  ctx.fillStyle = courtGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#E2E8F0";
  ctx.stroke();

  // Court regulation lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 2.5;
  const singlesInset = 56;
  ctx.strokeRect(
    COURT_LEFT + singlesInset,
    COURT_TOP + 12,
    courtW - singlesInset * 2,
    courtH - 24,
  );
  // Service lines
  ctx.beginPath();
  ctx.moveTo(COURT_LEFT + singlesInset, NET_Y - 148);
  ctx.lineTo(COURT_RIGHT - singlesInset, NET_Y - 148);
  ctx.moveTo(COURT_LEFT + singlesInset, NET_Y + 148);
  ctx.lineTo(COURT_RIGHT - singlesInset, NET_Y + 148);
  ctx.moveTo(375, NET_Y - 148);
  ctx.lineTo(375, NET_Y + 148);
  ctx.stroke();

  // Glowing corner bonus zones
  for (const corner of sim.corners) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(corner.x, corner.y, corner.radius, 0, Math.PI * 2);
    ctx.fillStyle =
      corner.flashTimer > 0
        ? "rgba(250, 204, 21, 0.45)"
        : corner.hot
          ? "rgba(217, 249, 157, 0.24)"
          : "rgba(56, 189, 248, 0.14)";
    ctx.fill();
    ctx.lineWidth = corner.hot ? 3.5 : 2;
    ctx.strokeStyle = corner.hot ? skin.accentColor : "rgba(56, 189, 248, 0.65)";
    ctx.stroke();

    ctx.fillStyle = corner.hot ? skin.accentColor : "#BAE6FD";
    ctx.font = "900 15px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(corner.hot ? "2×金角" : "加分区", corner.x, corner.y);
    ctx.restore();
  }

  // Center neon net
  const netWave = sim.netRippleTimer > 0 ? Math.sin(sim.elapsedSec * 70) * 5 : 0;
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(COURT_LEFT - 8, NET_Y);
  ctx.quadraticCurveTo(375, NET_Y + netWave, COURT_RIGHT + 8, NET_Y);
  ctx.stroke();

  // Net mesh ticks
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.lineWidth = 1.5;
  for (let nx = COURT_LEFT + 14; nx < COURT_RIGHT; nx += 24) {
    ctx.beginPath();
    ctx.moveTo(nx, NET_Y - 6);
    ctx.lineTo(nx, NET_Y + 6);
    ctx.stroke();
  }

  // Opponent Bot racket
  drawRacket(
    ctx,
    sim.botX,
    BOT_Y,
    BOT_HALF_W,
    "#38BDF8",
    "#BAE6FD",
    sim.botSwingTimer > 0,
    false,
  );

  // Player baseline racket
  drawRacket(
    ctx,
    sim.playerX,
    PLAYER_Y,
    PLAYER_HALF_W,
    skin.themePrimary,
    skin.accentColor,
    sim.swingTimer > 0,
    true,
  );

  // Ball trail & sprite
  if (sim.ballInPlay) {
    for (let i = 0; i < sim.trail.length; i += 1) {
      const pt = sim.trail[i]!;
      const ratio = (i + 1) / sim.trail.length;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, BALL_RADIUS * ratio * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = sim.ballSmashLit ? "#FACC15" : skin.accentColor;
      ctx.globalAlpha = ratio * 0.38;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Height arc shadow (highest near net)
    const netFactor = Math.max(0, 1 - Math.abs(sim.ballY - NET_Y) / 300);
    const arcScale = 1 + netFactor * 0.25;
    ctx.beginPath();
    ctx.arc(
      sim.ballX + 4 + netFactor * 10,
      sim.ballY + 8 + netFactor * 14,
      BALL_RADIUS * 0.88,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.fill();

    const drawR = BALL_RADIUS * arcScale;
    if (isDrawableImage(propImg)) {
      ctx.save();
      ctx.translate(sim.ballX, sim.ballY);
      ctx.rotate(sim.ballSpin);
      ctx.drawImage(propImg, -drawR * 1.15, -drawR * 1.15, drawR * 2.3, drawR * 2.3);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(sim.ballX, sim.ballY, drawR, 0, Math.PI * 2);
      ctx.fillStyle = sim.ballSmashLit ? "#FDE047" : skin.accentColor;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();
    }
  }

  particles?.render(ctx);

  // Floating popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(7, 13, 31, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // ACE banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 185, 396, 380, 74, 24);
    ctx.fillStyle = "rgba(7, 13, 31, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 433);
  }

  // Footer guidance
  ctx.fillStyle = "rgba(226, 232, 240, 0.84)";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("滑动或左右键移拍对拉 · 点击屏幕/空格发动甜点扣杀", 375, 854);

  ctx.restore();
}
