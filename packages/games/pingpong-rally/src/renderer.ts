import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { PingpongRallySkinConfig } from "./manifest.js";
import {
  AI_PADDLE_W,
  AI_Y,
  BALL_RADIUS,
  COURT_BOTTOM,
  COURT_LEFT,
  COURT_RIGHT,
  COURT_TOP,
  NET_Y,
  PADDLE_H,
  PLAYER_PADDLE_W,
  PLAYER_Y,
  type PingpongRallyState,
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

export function renderPingpongRally(
  ctx: CanvasRenderingContext2D,
  state: PingpongRallyState,
  skin: PingpongRallySkinConfig,
  img?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  const courtW = COURT_RIGHT - COURT_LEFT;
  const courtH = COURT_BOTTOM - COURT_TOP;

  // Table base shadow
  ctx.save();
  drawRoundedRectPath(ctx, COURT_LEFT - 12, COURT_TOP - 10, courtW + 24, courtH + 22, 26);
  ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
  ctx.fill();

  // Blue table surface
  drawRoundedRectPath(ctx, COURT_LEFT, COURT_TOP, courtW, courtH, 18);
  const tableGrad = ctx.createLinearGradient(COURT_LEFT, COURT_TOP, COURT_RIGHT, COURT_BOTTOM);
  tableGrad.addColorStop(0, "#1D4ED8");
  tableGrad.addColorStop(0.5, skin.themeBgTop);
  tableGrad.addColorStop(1, "#172554");
  ctx.fillStyle = tableGrad;
  ctx.fill();

  // Crisp white court perimeter & center line
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#F8FAFC";
  ctx.stroke();

  ctx.strokeStyle = "rgba(248, 250, 252, 0.42)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(375, COURT_TOP + 6);
  ctx.lineTo(375, COURT_BOTTOM - 6);
  ctx.stroke();

  // Net mesh & posts at y = NET_Y
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  ctx.fillRect(COURT_LEFT - 16, NET_Y - 7, courtW + 32, 14);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(COURT_LEFT - 12, NET_Y);
  ctx.lineTo(COURT_RIGHT + 12, NET_Y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = skin.accentColor;
  ctx.fillRect(COURT_LEFT - 20, NET_Y - 12, 12, 24);
  ctx.fillRect(COURT_RIGHT + 8, NET_Y - 12, 12, 24);

  // AI paddle (top)
  drawRoundedRectPath(ctx, state.aiX - AI_PADDLE_W / 2, AI_Y - PADDLE_H / 2, AI_PADDLE_W, PADDLE_H, 11);
  ctx.fillStyle = "#38BDF8";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#E0F2FE";
  ctx.stroke();

  // Player paddle (bottom) with glowing sweet spot zone
  const pLeft = state.playerX - PLAYER_PADDLE_W / 2;
  const pTop = PLAYER_Y - PADDLE_H / 2;
  drawRoundedRectPath(ctx, pLeft, pTop, PLAYER_PADDLE_W, PADDLE_H, 11);
  const paddleGrad = ctx.createLinearGradient(pLeft, pTop, pLeft + PLAYER_PADDLE_W, pTop);
  paddleGrad.addColorStop(0, skin.themePrimary);
  paddleGrad.addColorStop(0.5, "#FB7185");
  paddleGrad.addColorStop(1, skin.themePrimary);
  ctx.fillStyle = paddleGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  // Sweet spot golden center bar
  const sweetW = PLAYER_PADDLE_W * 0.35;
  drawRoundedRectPath(ctx, state.playerX - sweetW / 2, pTop + 3, sweetW, PADDLE_H - 6, 6);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  // Optional paddle emblem badge right below player bar
  if (img) {
    ctx.drawImage(img as CanvasImageSource, state.playerX - 24, PLAYER_Y + 14, 48, 48);
  }

  // Impact shockwave rings
  for (const ring of state.rings) {
    const t = 1 - ring.timer / ring.maxTimer;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 16 + t * 52, 0, Math.PI * 2);
    ctx.lineWidth = 5 * (1 - t) + 1;
    ctx.strokeStyle = ring.color;
    ctx.stroke();
    ctx.restore();
  }

  // Ball trail
  for (let i = 0; i < state.trail.length; i += 1) {
    const pt = state.trail[i]!;
    const frac = (i + 1) / state.trail.length;
    ctx.save();
    ctx.globalAlpha = frac * (pt.smash ? 0.65 : 0.35);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, BALL_RADIUS * (0.45 + frac * 0.55), 0, Math.PI * 2);
    ctx.fillStyle = pt.smash ? skin.accentColor : "#FFFFFF";
    ctx.fill();
    ctx.restore();
  }

  // Ping-pong ball
  ctx.save();
  if (state.smashActive) {
    const glow = ctx.createRadialGradient(state.ballX, state.ballY, 4, state.ballX, state.ballY, BALL_RADIUS * 2.4);
    glow.addColorStop(0, "rgba(253, 224, 71, 0.85)");
    glow.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(state.ballX, state.ballY, BALL_RADIUS * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(state.ballX + 4, state.ballY + 6, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(2, 6, 23, 0.35)";
  ctx.fill();

  const bGrad = ctx.createRadialGradient(
    state.ballX - 4,
    state.ballY - 4,
    2,
    state.ballX,
    state.ballY,
    BALL_RADIUS,
  );
  if (state.smashActive) {
    bGrad.addColorStop(0, "#FEFCE8");
    bGrad.addColorStop(0.55, skin.accentColor);
    bGrad.addColorStop(1, skin.themePrimary);
  } else {
    bGrad.addColorStop(0, "#FFFFFF");
    bGrad.addColorStop(0.8, "#F8FAFC");
    bGrad.addColorStop(1, "#CBD5E1");
  }
  ctx.beginPath();
  ctx.arc(state.ballX, state.ballY, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = bGrad;
  ctx.fill();
  ctx.restore();

  // Floating popups
  for (const p of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(9, 21, 56, 0.85)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 185, 420, 380, 68, 22);
    ctx.fillStyle = "rgba(9, 21, 56, 0.88)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 455);
  }

  // Helper text
  ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("左右滑动球拍对拉 · 球拍金色甜区触发扣杀 +25", 375, 862);

  ctx.restore();
}
