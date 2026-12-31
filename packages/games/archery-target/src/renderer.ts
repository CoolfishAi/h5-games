import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { ArcheryTargetSkinConfig } from "./manifest.js";
import type { ArcheryTargetSnapshot } from "./simulation.js";

export type ArcheryBackdropMode = "transparent" | "gradient";

export function resolveArcheryBackdropMode(
  skin: ArcheryTargetSkinConfig,
): ArcheryBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  img: AssetImageLike | undefined,
  accentColor: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (isDrawableImage(img)) {
    const rawW = Reflect.get(img, "naturalWidth");
    const rawH = Reflect.get(img, "naturalHeight");
    const natW = typeof rawW === "number" && rawW > 0 ? rawW : 59;
    const natH = typeof rawH === "number" && rawH > 0 ? rawH : 256;
    const ratio = natW / Math.max(1, natH);
    const drawW = Math.max(24, height * ratio);
    ctx.drawImage(img, -drawW / 2, -height * 0.2, drawW, height);
  } else {
    // Fallback vertical arrow
    ctx.fillStyle = "#92400E";
    ctx.fillRect(-4, 0, 8, height * 0.8);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(13, 12);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fillStyle = accentColor;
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
  readonly particles?: ParticleSystem;
}

export function renderArcheryTargetCanvas(args: ArcheryRenderArgs): void {
  const { ctx, snapshot, skin, images, particles } = args;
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
  if (snapshot.shakeSec > 0) {
    const mag = Math.min(1, snapshot.shakeSec / 0.24) * 9;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 74) * mag,
      Math.cos(snapshot.elapsedSec * 60) * mag * 0.55,
    );
  }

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

  // Target hit ring ripple pulse
  if (snapshot.hitRippleSec > 0) {
    const progress =
      1 - snapshot.hitRippleSec / Math.max(0.01, snapshot.hitRippleMaxSec);
    const alpha = Math.max(0, 1 - progress);
    const pulseRadius = 18 + progress * (targetRadius * 1.15);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = snapshot.hitRippleColor;
    ctx.lineWidth = Math.max(2, 8 * alpha);
    ctx.beginPath();
    ctx.arc(snapshot.hitRippleX, snapshot.hitRippleY, pulseRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = Math.max(1.5, 4 * alpha);
    ctx.beginPath();
    ctx.arc(
      targetX,
      targetY,
      targetRadius * (0.88 + progress * 0.32),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }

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

  // Glowing arrow flight motion trail
  if (snapshot.arrowTrail.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < snapshot.arrowTrail.length; i += 1) {
      const prev = snapshot.arrowTrail[i - 1]!;
      const cur = snapshot.arrowTrail[i]!;
      const life = Math.max(0, 1 - cur.ageSec / Math.max(0.01, cur.maxAgeSec));
      const frac = i / snapshot.arrowTrail.length;
      const alpha = life * frac;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.lineWidth = 14 * alpha + 2;
      ctx.strokeStyle = skin.accentColor;
      ctx.globalAlpha = alpha * 0.5;
      ctx.stroke();

      ctx.lineWidth = 5 * alpha + 1;
      ctx.strokeStyle = "#FFFFFF";
      ctx.globalAlpha = alpha * 0.9;
      ctx.stroke();
    }
    ctx.restore();
  }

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
      skin.accentColor,
    );
  }

  // Impact & starburst particles
  particles?.render(ctx);

  // Floating score & combo popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / Math.max(0.01, p.maxAgeSec);
    const y = p.y - t * 44;
    const pillW = Math.max(136, p.text.length * 18 + 34);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - pillW / 2, y - 20, pillW, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.84)";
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
