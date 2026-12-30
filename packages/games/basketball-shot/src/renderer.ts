import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { BasketballShotSkinConfig } from "./manifest.js";
import type { BasketballShotSnapshot } from "./simulation.js";

export type BasketballBackdropMode = "transparent" | "gradient";

export function resolveBasketballBackdropMode(
  skin: BasketballShotSkinConfig,
): BasketballBackdropMode {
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

function drawBasketball(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotation: number,
  img: AssetImageLike | undefined,
): void {
  const r = 64 * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
    ctx.drawImage(img as CanvasImageSource, -r, -r, r * 2, r * 2);
  } else {
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    grad.addColorStop(0, "#FDBA74");
    grad.addColorStop(0.55, "#EA580C");
    grad.addColorStop(1, "#7C2D12");
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#431407";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();
  }
  ctx.restore();
}

export interface BasketballRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: BasketballShotSnapshot;
  readonly skin: BasketballShotSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderBasketballShotCanvas(args: BasketballRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h, hoopX, hoopY, rimRadius } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveBasketballBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  // Glass backboard
  const boardW = 286;
  const boardH = 184;
  const boardX = hoopX - boardW / 2;
  const boardY = hoopY - 148;
  drawRoundedRectPath(ctx, boardX, boardY, boardW, boardH, 20);
  ctx.fillStyle = "rgba(15, 23, 42, 0.52)";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Inner shooter square
  drawRoundedRectPath(ctx, hoopX - 54, hoopY - 82, 108, 72, 8);
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.hoopAccent;
  ctx.stroke();

  // Back rim arc
  ctx.beginPath();
  ctx.ellipse(hoopX, hoopY, rimRadius, 14, 0, Math.PI, Math.PI * 2);
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#9F1239";
  ctx.stroke();

  const ballImg = images.get("ballImage");

  // Ball behind front rim when descending into basket
  if (snapshot.ballBehindRim && snapshot.shotPhase === "flying") {
    drawBasketball(
      ctx,
      snapshot.ballX,
      snapshot.ballY,
      snapshot.ballScale,
      snapshot.ballRotation,
      ballImg,
    );
  }

  // Animated net
  const ripple = snapshot.netRippleSec > 0 ? Math.sin(snapshot.netRippleSec * 28) * 9 : 0;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
  ctx.lineWidth = 3;
  const cols = 6;
  for (let i = 0; i <= cols; i += 1) {
    const t = i / cols;
    const topX = hoopX - rimRadius + t * rimRadius * 2;
    const botX = hoopX - rimRadius * 0.6 + t * rimRadius * 1.2 + ripple;
    ctx.beginPath();
    ctx.moveTo(topX, hoopY + 4);
    ctx.lineTo(botX, hoopY + 106);
    ctx.stroke();
  }
  for (let r = 1; r <= 3; r += 1) {
    const frac = r / 4;
    const y = hoopY + 4 + frac * 102;
    const halfW = rimRadius * (1 - frac * 0.36);
    ctx.beginPath();
    ctx.moveTo(hoopX - halfW + ripple * frac, y);
    ctx.lineTo(hoopX + halfW + ripple * frac, y);
    ctx.stroke();
  }

  // Front rim arc
  ctx.beginPath();
  ctx.ellipse(hoopX, hoopY, rimRadius, 14, 0, 0, Math.PI);
  ctx.lineWidth = 10;
  ctx.strokeStyle = skin.hoopAccent;
  ctx.stroke();

  // Drag aim dotted arc preview
  if (snapshot.dragAimDx !== null && snapshot.shotPhase === "ready") {
    const targetX = Math.max(110, Math.min(w - 110, 375 + snapshot.dragAimDx));
    ctx.fillStyle = skin.accentColor;
    for (let i = 1; i <= 7; i += 1) {
      const u = i / 8;
      const px = 375 + (targetX - 375) * u;
      const py = (1 - u) * (1 - u) * 825 + 2 * (1 - u) * u * 165 + u * u * hoopY;
      ctx.globalAlpha = 0.85 - u * 0.45;
      ctx.beginPath();
      ctx.arc(px, py, 7 - u * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Launch pad ring
  ctx.beginPath();
  ctx.ellipse(375, 872, 74, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.36)";
  ctx.fill();

  // Ball in front when ready or ascending
  if (!snapshot.ballBehindRim && snapshot.shotPhase !== "reloading") {
    drawBasketball(
      ctx,
      snapshot.ballX,
      snapshot.ballY,
      snapshot.ballScale,
      snapshot.ballRotation,
      ballImg,
    );
  }

  // Popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const y = p.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 86, y - 20, 172, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
    ctx.fill();
    ctx.font = "900 22px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = p.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.text, p.x, y);
    ctx.restore();
  }

  ctx.restore();
}
