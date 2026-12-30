import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { JumpHopSkinConfig } from "./manifest.js";
import type { JumpHopSnapshot, JumpPlatform } from "./simulation.js";

export type JumpHopBackdropMode = "transparent" | "gradient";

export function resolveJumpHopBackdropMode(
  skin: JumpHopSkinConfig,
): JumpHopBackdropMode {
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

function drawIsometricBlock(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  plat: JumpPlatform,
  skin: JumpHopSkinConfig,
  isNextTarget: boolean,
): void {
  const rx = plat.radius;
  const ry = plat.radius * 0.56;
  const depth = 56;
  const topColor =
    plat.colorVariant === 0
      ? skin.themePrimary
      : plat.colorVariant === 1
        ? skin.platformAccent
        : skin.accentColor;
  const sideLeftColor =
    plat.colorVariant === 0
      ? "#0369A1"
      : plat.colorVariant === 1
        ? "#BE185D"
        : "#B45309";
  const sideRightColor =
    plat.colorVariant === 0
      ? "#075985"
      : plat.colorVariant === 1
        ? "#9D174D"
        : "#92400E";

  // Soft shadow
  ctx.beginPath();
  ctx.ellipse(sx, sy + depth + 10, rx * 0.96, ry * 0.92, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.fill();

  // Left side face
  ctx.beginPath();
  ctx.moveTo(sx - rx, sy);
  ctx.lineTo(sx, sy + ry);
  ctx.lineTo(sx, sy + ry + depth);
  ctx.lineTo(sx - rx, sy + depth);
  ctx.closePath();
  ctx.fillStyle = sideLeftColor;
  ctx.fill();

  // Right side face
  ctx.beginPath();
  ctx.moveTo(sx + rx, sy);
  ctx.lineTo(sx, sy + ry);
  ctx.lineTo(sx, sy + ry + depth);
  ctx.lineTo(sx + rx, sy + depth);
  ctx.closePath();
  ctx.fillStyle = sideRightColor;
  ctx.fill();

  // Top diamond face
  ctx.beginPath();
  ctx.moveTo(sx, sy - ry);
  ctx.lineTo(sx + rx, sy);
  ctx.lineTo(sx, sy + ry);
  ctx.lineTo(sx - rx, sy);
  ctx.closePath();
  ctx.fillStyle = topColor;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.stroke();

  // Center bullseye target dot on next block
  if (isNextTarget) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, 16, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#FEF08A";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx, sy, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#EF4444";
    ctx.fill();
  }
}

export interface JumpHopRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: JumpHopSnapshot;
  readonly skin: JumpHopSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderJumpHopCanvas(args: JumpHopRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h, cameraX, cameraY } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveJumpHopBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  // Draw platforms sorted back-to-front by Y
  const ordered = snapshot.platforms
    .map((plat, idx) => ({ plat, idx }))
    .sort((a, b) => a.plat.y - b.plat.y);

  for (const { plat, idx } of ordered) {
    drawIsometricBlock(
      ctx,
      plat.x - cameraX,
      plat.y - cameraY,
      plat,
      skin,
      idx === snapshot.currentPlatformIndex + 1,
    );
  }

  // Mascot position on screen
  const mx = snapshot.mascotX - cameraX;
  const groundY = snapshot.mascotY - cameraY;
  const my = groundY - snapshot.mascotArcHeight;

  // Ground shadow
  const shadowScale = Math.max(0.42, 1 - snapshot.mascotArcHeight / 260);
  ctx.beginPath();
  ctx.ellipse(mx, groundY + 4, 28 * shadowScale, 14 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
  ctx.fill();

  // Charge power gauge bar while charging
  if (snapshot.jumperPhase === "charging") {
    const barW = 136;
    const barH = 14;
    const bx = mx - barW / 2;
    const by = groundY + 34;
    drawRoundedRectPath(ctx, bx, by, barW, barH, 7);
    ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
    ctx.fill();
    drawRoundedRectPath(
      ctx,
      bx + 2,
      by + 2,
      Math.max(8, (barW - 4) * snapshot.chargeRatio),
      barH - 4,
      5,
    );
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
  }

  // Draw mascot (with squish on charge)
  const scaleX = 1 + snapshot.squish * 0.24;
  const scaleY = 1 - snapshot.squish * 0.34;
  const spriteH = 112;
  const spriteW = 96;
  const mascotImg = images.get("mascotImage");

  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(scaleX, scaleY);
  if (
    mascotImg &&
    (mascotImg.naturalWidth ?? 0) > 0 &&
    (mascotImg.naturalHeight ?? 0) > 0
  ) {
    ctx.drawImage(
      mascotImg as CanvasImageSource,
      -spriteW / 2,
      -spriteH + 8,
      spriteW,
      spriteH,
    );
  } else {
    // Cute fallback jumper pawn
    ctx.beginPath();
    ctx.ellipse(0, -34, 24, 34, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -76, 20, 0, Math.PI * 2);
    ctx.fillStyle = "#FDE047";
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const px = p.x - cameraX;
    const py = p.y - cameraY - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, px - 86, py - 20, 172, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fill();
    ctx.font = "900 21px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = p.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.text, px, py);
    ctx.restore();
  }

  ctx.restore();
}
