import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { PenaltyKickSkinConfig } from "./manifest.js";
import type { PenaltyKickSnapshot } from "./simulation.js";

export type PenaltyBackdropMode = "transparent" | "gradient";

export function resolvePenaltyBackdropMode(
  skin: PenaltyKickSkinConfig,
): PenaltyBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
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
}

export function renderPenaltyKickCanvas(args: PenaltyKickRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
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

  // Goal net backdrop
  const goalW = goal.right - goal.left;
  const goalH = goal.bottom - goal.top;
  ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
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

  // Goal posts
  ctx.strokeStyle = "#F8FAFC";
  ctx.lineWidth = 12;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(goal.left, goal.bottom);
  ctx.lineTo(goal.left, goal.top);
  ctx.lineTo(goal.right, goal.top);
  ctx.lineTo(goal.right, goal.bottom);
  ctx.stroke();

  ctx.strokeStyle = skin.goalAccent;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Goalkeeper
  ctx.save();
  ctx.translate(snapshot.keeperX, snapshot.keeperY);
  const keeperImg = images.get("keeperImage");
  if (
    keeperImg &&
    (keeperImg.naturalWidth ?? 0) > 0 &&
    (keeperImg.naturalHeight ?? 0) > 0
  ) {
    ctx.drawImage(
      keeperImg as CanvasImageSource,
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
  ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
  ctx.fill();

  // Ball trail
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
    ctx.globalAlpha = alpha * 0.45;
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
    if (
      ballImg &&
      (ballImg.naturalWidth ?? 0) > 0 &&
      (ballImg.naturalHeight ?? 0) > 0
    ) {
      ctx.drawImage(ballImg as CanvasImageSource, -ballR, -ballR, ballR * 2, ballR * 2);
    } else {
      drawFallbackBall(ctx, ballR);
    }
    ctx.restore();
  }

  // Sparks
  for (const s of snapshot.sparks) {
    const alpha = Math.max(0, 1 - s.ageSec / s.maxAgeSec);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius * alpha, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Score popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const py = p.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 86, py - 20, 172, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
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
