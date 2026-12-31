import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { BowlingStrikeSkinConfig } from "./manifest.js";
import {
  BALL_RADIUS,
  LANE_LEFT,
  LANE_RIGHT,
  LANE_TOP,
  PIN_RADIUS,
  type BowlingStrikeState,
} from "./simulation.js";

export function renderBowlingStrike(
  ctx: CanvasRenderingContext2D,
  s: BowlingStrikeState,
  skin: BowlingStrikeSkinConfig,
  img?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  // Neon lane body
  const laneW = LANE_RIGHT - LANE_LEFT;
  const laneGrad = ctx.createLinearGradient(LANE_LEFT, LANE_TOP, LANE_LEFT, 840);
  laneGrad.addColorStop(0, "rgba(15, 23, 42, 0.92)");
  laneGrad.addColorStop(0.45, "rgba(30, 27, 75, 0.82)");
  laneGrad.addColorStop(1, "rgba(15, 23, 42, 0.92)");
  ctx.fillStyle = laneGrad;
  drawRoundedRectPath(ctx, LANE_LEFT, LANE_TOP, laneW, 768, 28);
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Gutter channels & wood lane plank lines
  for (let x = 235; x < 540; x += 65) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 100);
    ctx.lineTo(x, 820);
    ctx.stroke();
  }

  // Approach guide chevrons
  ctx.strokeStyle = `${skin.accentColor}66`;
  ctx.lineWidth = 2.5;
  for (const cy of [470, 560, 650]) {
    ctx.beginPath();
    ctx.moveTo(355, cy + 12);
    ctx.lineTo(375, cy);
    ctx.lineTo(395, cy + 12);
    ctx.stroke();
  }

  // Aim sightline
  if (!s.rolling && s.resetTimer <= 0 && s.phase === "playing") {
    ctx.strokeStyle = skin.themePrimary;
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(s.ballX, s.ballY);
    ctx.lineTo(s.ballX, 140);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Knocked/scattering pins first (under standing pins)
  for (const p of s.pins) {
    if (!p.down) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle + 0.65);
    ctx.globalAlpha = 0.72;
    drawRoundedRectPath(ctx, -11, -24, 22, 48, 11);
    ctx.fillStyle = "#E2E8F0";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(-10, -7, 20, 6);
    ctx.restore();
  }

  // Standing pins
  for (const p of s.pins) {
    if (p.down) continue;
    ctx.beginPath();
    ctx.arc(p.x + 3, p.y + 5, PIN_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, PIN_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
  }

  // Bowling ball (visible while aiming or rolling)
  if (s.rolling || s.resetTimer <= 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(s.ballX + 4, s.ballY + 6, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    ctx.fill();

    ctx.translate(s.ballX, s.ballY);
    ctx.rotate(s.ballAngle);
    if (isDrawableImage(img)) {
      ctx.beginPath();
      ctx.arc(0, 0, BALL_RADIUS + 4, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(
        img,
        -(BALL_RADIUS + 4),
        -(BALL_RADIUS + 4),
        (BALL_RADIUS + 4) * 2,
        (BALL_RADIUS + 4) * 2,
      );
    } else {
      const ballGrad = ctx.createRadialGradient(-10, -12, 4, 0, 0, BALL_RADIUS);
      ballGrad.addColorStop(0, "#FFFFFF");
      ballGrad.addColorStop(0.28, skin.themePrimary);
      ballGrad.addColorStop(1, "#0F172A");
      ctx.beginPath();
      ctx.arc(0, 0, BALL_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = ballGrad;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = skin.accentColor;
      ctx.stroke();
      // Finger holes
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      for (const [hx, hy] of [
        [-8, -10],
        [7, -11],
        [0, 4],
      ] as const) {
        ctx.beginPath();
        ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  particles?.render(ctx);

  // Floating score popups
  for (const popup of s.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, popup.timer / (popup.maxTimer * 0.45)));
    ctx.font = "900 24px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(2, 6, 23, 0.85)";
    ctx.lineWidth = 4.5;
    ctx.strokeText(popup.text, popup.x, popup.y);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, popup.x, popup.y);
    ctx.restore();
  }

  // Strike / Combo banner
  if (s.bannerTimer > 0 && s.bannerText) {
    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    drawRoundedRectPath(ctx, 185, 412, 380, 76, 24);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.bannerText, 375, 451);
    ctx.restore();
  }
}
