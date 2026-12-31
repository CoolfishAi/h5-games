import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { PenaltyKickSkinConfig } from "./manifest.js";
import type { PenaltyKickSnapshot } from "./simulation.js";

export type PenaltyBackdropMode = "transparent" | "gradient";

export function resolvePenaltyBackdropMode(
  skin: PenaltyKickSkinConfig,
): PenaltyBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

function drawFallbackBall(ctx: CanvasRenderingContext2D, radius: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#F8FAFC";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    const px = Math.cos(a) * radius * 0.44;
    const py = Math.sin(a) * radius * 0.44;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = "#0F172A";
  ctx.fill();
}

function drawFallbackKeeper(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accent: string,
): void {
  // Torso
  drawRoundedRectPath(ctx, -w * 0.3, -h * 0.25, w * 0.6, h * 0.56, 16);
  ctx.fillStyle = "#F59E0B";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(0, -h * 0.36, 18, 0, Math.PI * 2);
  ctx.fillStyle = "#FDE68A";
  ctx.fill();
  ctx.stroke();

  // Gloves
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(-w * 0.44, -h * 0.08, 14, 0, Math.PI * 2);
  ctx.arc(w * 0.44, -h * 0.08, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export interface PenaltyKickRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: PenaltyKickSnapshot;
  readonly skin: PenaltyKickSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
  readonly particles?: ParticleSystem;
}

export function renderPenaltyKickCanvas(args: PenaltyKickRenderArgs): void {
  const { ctx, snapshot, skin, images, particles } = args;
  const { logicalWidth: w, logicalHeight: h, goal } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolvePenaltyBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.22) * 10;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 70) * mag,
      Math.cos(snapshot.elapsedSec * 58) * mag * 0.5,
    );
  }

  // Pitch accent stripe & penalty arc
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, goal.bottom + 8);
  ctx.lineTo(w - 40, goal.bottom + 8);
  ctx.stroke();

  // Goal net backdrop
  const goalW = goal.right - goal.left;
  const goalH = goal.bottom - goal.top;
  ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
  ctx.fillRect(goal.left, goal.top, goalW, goalH);

  // Corner target highlights
  const cornerW = goalW * 0.28;
  ctx.fillStyle = "rgba(250, 204, 21, 0.14)";
  ctx.fillRect(goal.left + 4, goal.top + 4, cornerW, goalH * 0.58);
  ctx.fillRect(goal.right - cornerW - 4, goal.top + 4, cornerW, goalH * 0.58);

  // Net mesh lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 1.5;
  const rippleShift =
    snapshot.netRippleSec > 0 ? Math.sin(snapshot.elapsedSec * 55) * 6 : 0;
  for (let x = goal.left + 36; x < goal.right; x += 36) {
    const localShift =
      snapshot.netRippleSec > 0 && Math.abs(x - snapshot.netRippleX) < 120
        ? rippleShift
        : 0;
    ctx.beginPath();
    ctx.moveTo(x, goal.top);
    ctx.quadraticCurveTo(x + localShift, goal.top + goalH * 0.5, x, goal.bottom);
    ctx.stroke();
  }
  for (let y = goal.top + 36; y < goal.bottom; y += 36) {
    ctx.beginPath();
    ctx.moveTo(goal.left, y);
    ctx.quadraticCurveTo(
      snapshot.netRippleX,
      y + rippleShift * 0.6,
      goal.right,
      y,
    );
    ctx.stroke();
  }

  // Goal posts & crossbar (physical rigid bodies)
  ctx.strokeStyle = "#F8FAFC";
  ctx.lineWidth = 14;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(goal.left, goal.bottom);
  ctx.lineTo(goal.left, goal.top);
  ctx.lineTo(goal.right, goal.top);
  ctx.lineTo(goal.right, goal.bottom);
  ctx.stroke();

  ctx.strokeStyle = skin.goalAccent;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Animated goalkeeper
  ctx.save();
  ctx.translate(snapshot.keeperX, snapshot.keeperY);
  ctx.rotate(snapshot.keeperDiveOffset * 0.012);
  const keeperImg = images.get("keeperImage");
  if (isDrawableImage(keeperImg)) {
    ctx.drawImage(
      keeperImg,
      -snapshot.keeperWidth * 0.72,
      -snapshot.keeperHeight * 0.62,
      snapshot.keeperWidth * 1.44,
      snapshot.keeperHeight * 1.24,
    );
  } else {
    drawFallbackKeeper(
      ctx,
      snapshot.keeperWidth,
      snapshot.keeperHeight,
      skin.accentColor,
    );
  }
  ctx.restore();

  // Penalty spot indicator
  ctx.beginPath();
  ctx.ellipse(w * 0.5, 834, 34, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
  ctx.fill();

  // Curved shot trail
  for (let i = 1; i < snapshot.trail.length; i += 1) {
    const prev = snapshot.trail[i - 1]!;
    const cur = snapshot.trail[i]!;
    const alpha = i / snapshot.trail.length;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(cur.x, cur.y);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 18 * alpha;
    ctx.lineCap = "round";
    ctx.globalAlpha = alpha * 0.48;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Soccer ball
  if (snapshot.ballPhase !== "reloading") {
    ctx.save();
    ctx.translate(snapshot.ballX, snapshot.ballY);
    ctx.scale(snapshot.ballScale, snapshot.ballScale);
    ctx.rotate(snapshot.ballSpin);
    const ballImg = images.get("ballImage");
    const ballR = 40;
    if (isDrawableImage(ballImg)) {
      ctx.drawImage(ballImg, -ballR, -ballR, ballR * 2, ballR * 2);
    } else {
      drawFallbackBall(ctx, ballR);
    }
    ctx.restore();
  }

  // Particle bursts (goal celebration, keeper save sparks, woodwork clangs)
  particles?.render(ctx);

  // Score popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const py = p.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 92, py - 20, 184, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
    ctx.fill();
    ctx.font = "900 20px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = p.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.text, p.x, py);
    ctx.restore();
  }

  ctx.restore();
}
