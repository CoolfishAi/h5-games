import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { GoldMinerSkinConfig } from "./manifest.js";
import type { GoldMinerSnapshot, OreKind } from "./simulation.js";

export type GoldMinerBackdropMode = "transparent" | "gradient";

export function resolveGoldMinerBackdropMode(
  skin: GoldMinerSkinConfig,
): GoldMinerBackdropMode {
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

function drawOreFallback(
  ctx: CanvasRenderingContext2D,
  kind: OreKind,
  radius: number,
): void {
  if (kind === "gold") {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(-8, -10, 4, 0, 0, radius);
    g.addColorStop(0, "#FEF9C3");
    g.addColorStop(0.55, "#F59E0B");
    g.addColorStop(1, "#92400E");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FDE047";
    ctx.stroke();
  } else if (kind === "diamond") {
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(radius * 0.9, -radius * 0.15);
    ctx.lineTo(0, radius);
    ctx.lineTo(-radius * 0.9, -radius * 0.15);
    ctx.closePath();
    const d = ctx.createLinearGradient(-radius, -radius, radius, radius);
    d.addColorStop(0, "#E0F2FE");
    d.addColorStop(0.5, "#38BDF8");
    d.addColorStop(1, "#0369A1");
    ctx.fillStyle = d;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#BAE6FD";
    ctx.stroke();
  } else {
    drawRoundedRectPath(
      ctx,
      -radius * 0.85,
      -radius * 0.85,
      radius * 1.7,
      radius * 1.7,
      10,
    );
    ctx.fillStyle = "#B91C1C";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FACC15";
    ctx.stroke();
    ctx.fillStyle = "#FEF9C3";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TNT", 0, 1);
  }
}

export interface GoldMinerRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: GoldMinerSnapshot;
  readonly skin: GoldMinerSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderGoldMinerCanvas(args: GoldMinerRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveGoldMinerBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.36) * 14;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 70) * mag,
      Math.cos(snapshot.elapsedSec * 58) * mag * 0.65,
    );
  }

  // Mine winch rig at top
  drawRoundedRectPath(
    ctx,
    snapshot.pivotX - 78,
    snapshot.pivotY - 46,
    156,
    54,
    22,
  );
  ctx.fillStyle = "rgba(69, 26, 3, 0.9)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Winch axle
  ctx.beginPath();
  ctx.arc(snapshot.pivotX, snapshot.pivotY, 16, 0, Math.PI * 2);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FEF08A";
  ctx.stroke();

  // Aim sightline while swinging
  if (snapshot.status === "running" && snapshot.hookState === "swinging") {
    ctx.save();
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(snapshot.hookX, snapshot.hookY);
    ctx.lineTo(
      snapshot.pivotX + Math.sin(snapshot.hookAngle) * 320,
      snapshot.pivotY + Math.cos(snapshot.hookAngle) * 320,
    );
    ctx.strokeStyle = "rgba(253, 224, 71, 0.34)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Ore items
  for (const item of snapshot.items) {
    ctx.save();
    ctx.translate(item.x, item.y);
    const key =
      item.kind === "diamond"
        ? "diamondImage"
        : item.kind === "hazard"
          ? "hazardImage"
          : "goldImage";
    const img = images.get(key);
    const size = item.radius * 2.15;
    if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
      ctx.drawImage(img as CanvasImageSource, -size / 2, -size / 2, size, size);
    } else {
      drawOreFallback(ctx, item.kind, item.radius);
    }
    ctx.restore();
  }

  // Rope cable
  ctx.beginPath();
  ctx.moveTo(snapshot.pivotX, snapshot.pivotY);
  ctx.lineTo(snapshot.hookX, snapshot.hookY);
  ctx.strokeStyle = "#FDE68A";
  ctx.lineWidth = 5;
  ctx.stroke();

  // Hook claw
  ctx.save();
  ctx.translate(snapshot.hookX, snapshot.hookY);
  ctx.rotate(-snapshot.hookAngle);
  const hookImg = images.get("hookImage");
  if (
    hookImg &&
    (hookImg.naturalWidth ?? 0) > 0 &&
    (hookImg.naturalHeight ?? 0) > 0
  ) {
    ctx.drawImage(hookImg as CanvasImageSource, -34, -14, 68, 68);
  } else {
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-24, 6);
    ctx.quadraticCurveTo(-18, 30, 0, 22);
    ctx.quadraticCurveTo(18, 30, 24, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
  }
  ctx.restore();

  // Sparks
  for (const s of snapshot.sparks) {
    const life = Math.max(0, 1 - s.ageSec / s.maxAgeSec);
    ctx.globalAlpha = life;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5.5 * life, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const y = p.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 66, y - 20, 132, 38, 19);
    ctx.fillStyle = "rgba(28, 25, 23, 0.82)";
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
