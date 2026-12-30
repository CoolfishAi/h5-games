import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { FishingJoySkinConfig } from "./manifest.js";
import type { FishingJoySnapshot, FishKind } from "./simulation.js";

export type FishingJoyBackdropMode = "transparent" | "gradient";

export function resolveFishingJoyBackdropMode(
  skin: FishingJoySkinConfig,
): FishingJoyBackdropMode {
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

function drawFishFallback(
  ctx: CanvasRenderingContext2D,
  kind: FishKind,
  radius: number,
): void {
  if (kind === "puffer") {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#F59E0B";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#EF4444";
    ctx.stroke();
    ctx.fillStyle = "#451A03";
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("×", 0, 2);
    return;
  }

  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.15, radius * 0.68, 0, 0, Math.PI * 2);
  ctx.fillStyle = kind === "koi" ? "#FACC15" : "#FB923C";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = kind === "koi" ? "#FEF9C3" : "#FFFFFF";
  ctx.stroke();

  // Tail fin
  ctx.beginPath();
  ctx.moveTo(-radius * 1.05, 0);
  ctx.lineTo(-radius * 1.55, -radius * 0.52);
  ctx.lineTo(-radius * 1.55, radius * 0.52);
  ctx.closePath();
  ctx.fillStyle = kind === "koi" ? "#F59E0B" : "#EA580C";
  ctx.fill();

  // Eye
  ctx.beginPath();
  ctx.arc(radius * 0.55, -radius * 0.14, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#0F172A";
  ctx.fill();
}

export interface FishingJoyRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: FishingJoySnapshot;
  readonly skin: FishingJoySkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderFishingJoyCanvas(args: FishingJoyRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveFishingJoyBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.32) * 12;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 65) * mag,
      Math.cos(snapshot.elapsedSec * 52) * mag * 0.65,
    );
  }

  // Swimming fish
  for (const fish of snapshot.fishes) {
    ctx.save();
    ctx.translate(fish.x, fish.y);
    if (fish.vx < 0) {
      ctx.scale(-1, 1);
    }
    const key =
      fish.kind === "koi"
        ? "koiImage"
        : fish.kind === "puffer"
          ? "pufferImage"
          : "fishImage";
    const img = images.get(key);
    const size = fish.radius * 2.3;
    if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
      ctx.drawImage(img as CanvasImageSource, -size / 2, -size / 2, size, size);
    } else {
      drawFishFallback(ctx, fish.kind, fish.radius);
    }
    ctx.restore();
  }

  // Expanding bubble nets
  for (const net of snapshot.nets) {
    const t = net.ageSec / net.maxAgeSec;
    const r = net.radius * (0.42 + t * 0.68);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(net.x, net.y, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(56, 189, 248, 0.24)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = skin.netColor;
    ctx.stroke();

    // Inner mesh rings
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(net.x, net.y, r * 0.68, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#E0F2FE";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(net.x, net.y, r * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Cannon projectiles
  for (const shot of snapshot.shots) {
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = skin.netColor;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#E0F2FE";
    ctx.stroke();
  }

  // Bubbles
  for (const b of snapshot.bubbles) {
    const alpha = Math.max(0, 1 - b.ageSec / b.maxAgeSec);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(224, 242, 254, 0.45)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#BAE6FD";
    ctx.stroke();
    ctx.restore();
  }

  // Bubble cannon turret at bottom center
  ctx.save();
  ctx.translate(snapshot.cannonX, snapshot.cannonY);
  ctx.beginPath();
  ctx.arc(0, 14, 52, Math.PI, 0);
  ctx.fillStyle = "rgba(8, 47, 73, 0.9)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  ctx.rotate(snapshot.cannonAngle + Math.PI * 0.5);
  drawRoundedRectPath(ctx, -16, -64, 32, 62, 12);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#E0F2FE";
  ctx.stroke();

  drawRoundedRectPath(ctx, -20, -72, 40, 16, 8);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();
  ctx.restore();

  // Score popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const y = p.y - t * 46;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 68, y - 20, 136, 38, 19);
    ctx.fillStyle = "rgba(8, 47, 73, 0.85)";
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
