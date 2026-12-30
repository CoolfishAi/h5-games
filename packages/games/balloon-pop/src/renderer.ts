import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { BalloonPopSkinConfig } from "./manifest.js";
import type { BalloonKind, BalloonPopSnapshot } from "./simulation.js";

export type BalloonBackdropMode = "transparent" | "gradient";

export function resolveBalloonBackdropMode(
  skin: BalloonPopSkinConfig,
): BalloonBackdropMode {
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

function drawFallbackBalloon(
  ctx: CanvasRenderingContext2D,
  kind: BalloonKind,
  radius: number,
  primary: string,
  accent: string,
): void {
  // String for safe balloons
  if (kind !== "hazard") {
    ctx.beginPath();
    ctx.moveTo(0, radius * 1.05);
    ctx.quadraticCurveTo(8, radius * 1.4, -4, radius * 1.8);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 0.88, radius, 0, 0, Math.PI * 2);
  if (kind === "star") {
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#F59E0B";
    ctx.stroke();
    ctx.fillStyle = "#92400E";
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★", 0, 2);
  } else if (kind === "hazard") {
    ctx.fillStyle = "#1F2937";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#EF4444";
    ctx.stroke();
    ctx.fillStyle = "#FACC15";
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⚡", 0, 2);
  } else {
    ctx.fillStyle = primary;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#FBCFE8";
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-radius * 0.28, -radius * 0.3, radius * 0.16, radius * 0.26, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
    ctx.fill();
  }
}

export interface BalloonPopRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: BalloonPopSnapshot;
  readonly skin: BalloonPopSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderBalloonPopCanvas(args: BalloonPopRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveBalloonBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.3) * 12;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 70) * mag,
      Math.cos(snapshot.elapsedSec * 54) * mag * 0.6,
    );
  }

  // Confetti bursts
  for (const c of snapshot.confetti) {
    const alpha = Math.max(0, 1 - c.ageSec / c.maxAgeSec);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rotation);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.66);
    ctx.restore();
  }

  // Active balloons
  for (const b of snapshot.balloons) {
    ctx.save();
    ctx.translate(b.x, b.y);
    const key =
      b.kind === "star"
        ? "starBalloonImage"
        : b.kind === "hazard"
          ? "hazardBalloonImage"
          : "balloonImage";
    const img = images.get(key);
    const size = b.radius * 2.25;
    if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
      ctx.drawImage(img as CanvasImageSource, -size / 2, -size / 2, size, size);
    } else {
      drawFallbackBalloon(ctx, b.kind, b.radius, skin.themePrimary, skin.accentColor);
    }
    ctx.restore();
  }

  // Score popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const py = p.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 68, py - 20, 136, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fill();
    ctx.font = "900 21px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = p.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.text, p.x, py);
    ctx.restore();
  }

  ctx.restore();
}
