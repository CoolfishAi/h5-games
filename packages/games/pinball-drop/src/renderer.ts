import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { PinballDropSkinConfig } from "./manifest.js";
import type { PinballDropSnapshot } from "./simulation.js";

export type PinballBackdropMode = "transparent" | "gradient";

export function resolvePinballBackdropMode(
  skin: PinballDropSkinConfig,
): PinballBackdropMode {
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

function shortenLabel(label: string): string {
  const clean = label.replace(/^[一二三四五六七八九十]+等奖\s*/, "").trim();
  return clean.length > 5 ? `${clean.slice(0, 5)}…` : clean;
}

export interface PinballRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: PinballDropSnapshot;
  readonly skin: PinballDropSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderPinballDropCanvas(args: PinballRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolvePinballBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Cabinet frame
  const cabX = 64;
  const cabY = 82;
  const cabW = w - 128;
  const cabH = 856;

  ctx.save();
  drawRoundedRectPath(ctx, cabX, cabY, cabW, cabH, 42);
  const cabGrad = ctx.createLinearGradient(cabX, cabY, cabX, cabY + cabH);
  cabGrad.addColorStop(0, "rgba(25, 12, 54, 0.88)");
  cabGrad.addColorStop(1, "rgba(15, 7, 36, 0.94)");
  ctx.fillStyle = cabGrad;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Inner neon rim
  drawRoundedRectPath(ctx, cabX + 12, cabY + 12, cabW - 24, cabH - 24, 34);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Top launcher funnel
  const funnelX = w / 2;
  drawRoundedRectPath(ctx, funnelX - 72, cabY + 20, 144, 52, 24);
  ctx.fillStyle = "rgba(124, 58, 237, 0.32)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Animated top chase bulbs
  const bulbCount = 9;
  for (let i = 0; i < bulbCount; i += 1) {
    const bx = cabX + 46 + (i / (bulbCount - 1)) * (cabW - 92);
    const by = cabY + 8;
    const lit = Math.floor(snapshot.clockSec * 5 + i) % 2 === 0;
    ctx.beginPath();
    ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = lit ? skin.accentColor : "rgba(255, 255, 255, 0.28)";
    ctx.fill();
  }

  // Pegs
  for (const peg of snapshot.pegs) {
    const isFlashing = peg.flashSec > 0;
    if (isFlashing) {
      ctx.beginPath();
      ctx.arc(peg.x, peg.y, peg.radius + 10 * (peg.flashSec / 0.35), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(250, 204, 21, 0.35)";
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(peg.x, peg.y, peg.radius, 0, Math.PI * 2);
    ctx.fillStyle = isFlashing ? "#FFFFFF" : skin.pegColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(peg.x - 3, peg.y - 3, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fill();
  }

  // Bottom prize pockets
  for (const pocket of snapshot.pockets) {
    const isWinningTarget =
      snapshot.phase === "revealed" &&
      pocket.index === snapshot.targetPocketIndex;
    drawRoundedRectPath(ctx, pocket.x, pocket.y, pocket.width, pocket.height, 16);
    if (isWinningTarget) {
      ctx.fillStyle = pocket.isMiss
        ? "rgba(139, 92, 246, 0.52)"
        : "rgba(250, 204, 21, 0.42)";
    } else {
      ctx.fillStyle = pocket.isMiss
        ? "rgba(51, 41, 88, 0.72)"
        : "rgba(124, 58, 237, 0.46)";
    }
    ctx.fill();
    ctx.lineWidth = isWinningTarget ? 3.5 : 2;
    ctx.strokeStyle = isWinningTarget
      ? "#FEF08A"
      : pocket.isMiss
        ? "rgba(196, 181, 253, 0.42)"
        : skin.accentColor;
    ctx.stroke();

    ctx.fillStyle = isWinningTarget ? "#FFFFFF" : "#FEF3C7";
    ctx.font = "700 18px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      shortenLabel(pocket.label),
      pocket.x + pocket.width / 2,
      pocket.y + pocket.height * 0.66,
      pocket.width - 10,
    );

    ctx.fillStyle = pocket.isMiss ? "#C4B5FD" : skin.accentColor;
    ctx.font = "800 14px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillText(
      pocket.isMiss ? "福气" : "好礼",
      pocket.x + pocket.width / 2,
      pocket.y + pocket.height * 0.34,
    );
  }

  // Ball trail
  for (const pt of snapshot.trail) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, snapshot.ballRadius * (0.45 + pt.alpha * 0.45), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(250, 204, 21, ${(pt.alpha * 0.38).toFixed(3)})`;
    ctx.fill();
  }

  // Sparks
  for (const spark of snapshot.sparks) {
    const life = 1 - spark.ageSec / spark.maxAgeSec;
    ctx.beginPath();
    ctx.arc(spark.x, spark.y, 4.5 * life, 0, Math.PI * 2);
    ctx.fillStyle = spark.color;
    ctx.globalAlpha = Math.max(0, life);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Pinball orb
  const idleBobY =
    snapshot.phase === "idle" ? Math.sin(snapshot.clockSec * 3.6) * 5 : 0;
  const bx = snapshot.ballX;
  const by = snapshot.ballY + idleBobY;
  const br = snapshot.ballRadius;
  const ballImg = images.get("ballImage");

  if (
    ballImg &&
    (ballImg.naturalWidth ?? 0) > 0 &&
    (ballImg.naturalHeight ?? 0) > 0
  ) {
    ctx.drawImage(ballImg as CanvasImageSource, bx - br, by - br, br * 2, br * 2);
  } else {
    const orbGrad = ctx.createRadialGradient(bx - 7, by - 7, 3, bx, by, br);
    orbGrad.addColorStop(0, "#FEF08A");
    orbGrad.addColorStop(0.5, "#E11D48");
    orbGrad.addColorStop(1, "#881337");
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = orbGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FDE047";
    ctx.stroke();
  }

  ctx.restore();
}
