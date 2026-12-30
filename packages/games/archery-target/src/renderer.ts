import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { ArcheryTargetSkinConfig } from "./manifest.js";
import type { ArcheryTargetSnapshot } from "./simulation.js";

export type ArcheryBackdropMode = "transparent" | "gradient";

export function resolveArcheryBackdropMode(
  skin: ArcheryTargetSkinConfig,
): ArcheryBackdropMode {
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

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  img: AssetImageLike | undefined,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
    const ratio = (img.naturalWidth ?? 59) / Math.max(1, img.naturalHeight ?? 256);
    const drawW = Math.max(24, height * ratio);
    ctx.drawImage(
      img as CanvasImageSource,
      -drawW / 2,
      -height * 0.2,
      drawW,
      height,
    );
  } else {
    // Fallback vertical arrow
    ctx.fillStyle = "#92400E";
    ctx.fillRect(-4, 0, 8, height * 0.8);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(13, 12);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fillStyle = "#FACC15";
    ctx.fill();
    ctx.fillStyle = "#DC2626";
    ctx.fillRect(-10, height * 0.62, 20, 22);
  }
  ctx.restore();
}

export interface ArcheryRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: ArcheryTargetSnapshot;
  readonly skin: ArcheryTargetSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderArcheryTargetCanvas(args: ArcheryRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h, targetX, targetY, targetRadius } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveArcheryBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  // Guide rail behind moving target
  drawRoundedRectPath(ctx, 110, targetY - 6, w - 220, 12, 6);
  ctx.fillStyle = "rgba(120, 53, 15, 0.55)";
  ctx.fill();

  // Wooden tripod legs behind target
  ctx.strokeStyle = "#78350F";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(targetX - 36, targetY + 60);
  ctx.lineTo(targetX - 72, targetY + 158);
  ctx.moveTo(targetX + 36, targetY + 60);
  ctx.lineTo(targetX + 72, targetY + 158);
  ctx.stroke();

  // Concentric archery rings
  const rings: readonly { readonly r: number; readonly color: string }[] = [
    { r: targetRadius, color: skin.targetRingColor },
    { r: targetRadius * 0.78, color: "#FFFFFF" },
    { r: targetRadius * 0.58, color: "#2563EB" },
    { r: targetRadius * 0.36, color: skin.targetRingColor },
    { r: targetRadius * 0.22, color: skin.accentColor },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(targetX, targetY, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.color;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(targetX, targetY, targetRadius, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#78350F";
  ctx.stroke();

  // Stuck arrows moving with target
  for (const stuck of snapshot.stuckArrows) {
    const sx = targetX + stuck.offsetX;
    const sy = targetY + stuck.offsetY;
    const quiver = stuck.ageSec < 0.3 ? Math.sin(stuck.ageSec * 45) * 4 : 0;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#1E293B";
    ctx.fill();
    ctx.strokeStyle = "#92400E";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(quiver, 46);
    ctx.stroke();
    ctx.fillStyle = "#DC2626";
    ctx.fillRect(quiver - 7, 36, 14, 14);
    ctx.restore();
  }

  // Subtle vertical sightline reticle
  ctx.save();
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = "rgba(254, 240, 138, 0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(snapshot.arrowX, targetY + targetRadius + 16);
  ctx.lineTo(snapshot.arrowX, 752);
  ctx.stroke();
  ctx.restore();

  // Bow limbs at bottom
  ctx.save();
  ctx.strokeStyle = "#92400E";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(375, 920, 165, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  ctx.strokeStyle = "#FEF3C7";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(234, 832);
  ctx.lineTo(375, snapshot.arrowPhase === "nocked" ? 866 : 832);
  ctx.lineTo(516, 832);
  ctx.stroke();
  ctx.restore();

  // Active nocked or flying arrow
  if (snapshot.arrowPhase === "nocked" || snapshot.arrowPhase === "flying") {
    drawArrow(
      ctx,
      snapshot.arrowX,
      snapshot.arrowY,
      148,
      images.get("arrowImage"),
    );
  }

  // Popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const y = p.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 86, y - 20, 172, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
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
