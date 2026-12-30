import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { FruitSliceSkinConfig } from "./manifest.js";
import type { FruitSliceSnapshot, FruitTargetKind } from "./simulation.js";

export type FruitSliceBackdropMode = "transparent" | "gradient";

export function resolveFruitSliceBackdropMode(
  skin: FruitSliceSkinConfig,
): FruitSliceBackdropMode {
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

function drawFallbackSprite(
  ctx: CanvasRenderingContext2D,
  kind: FruitTargetKind,
  radius: number,
): void {
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  if (kind === "fruit") {
    ctx.fillStyle = "#F43F5E";
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#16A34A";
    ctx.stroke();
  } else if (kind === "bonus") {
    ctx.fillStyle = "#FACC15";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#D97706";
    ctx.stroke();
  } else {
    ctx.fillStyle = "#1F2937";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#EF4444";
    ctx.stroke();
    ctx.fillStyle = "#EF4444";
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("×", 0, 2);
  }
}

export interface FruitSliceRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: FruitSliceSnapshot;
  readonly skin: FruitSliceSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderFruitSliceCanvas(args: FruitSliceRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveFruitSliceBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.35) * 14;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 65) * mag,
      Math.cos(snapshot.elapsedSec * 52) * mag * 0.6,
    );
  }

  // Juice droplets
  for (const d of snapshot.droplets) {
    const alpha = Math.max(0, 1 - d.ageSec / d.maxAgeSec);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius * (0.4 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fillStyle = d.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Sliced halves
  for (const half of snapshot.halves) {
    const alpha = Math.max(0, 1 - half.ageSec / half.maxAgeSec);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(half.x, half.y);
    ctx.rotate(half.rotation);
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      half.radius * 0.85,
      half.side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
      half.side < 0 ? Math.PI * 1.5 : Math.PI * 0.5,
    );
    ctx.closePath();
    ctx.fillStyle = half.kind === "bonus" ? "#FDE047" : "#FB7185";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = half.kind === "bonus" ? "#CA8A04" : "#15803D";
    ctx.stroke();
    ctx.restore();
  }

  // Active targets
  for (const target of snapshot.targets) {
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.rotate(target.rotation);
    const key =
      target.kind === "bonus"
        ? "bonusFruitImage"
        : target.kind === "bomb"
          ? "bombImage"
          : "fruitImage";
    const img = images.get(key);
    const size = target.radius * 2.15;
    if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
      ctx.drawImage(img as CanvasImageSource, -size / 2, -size / 2, size, size);
    } else {
      drawFallbackSprite(ctx, target.kind, target.radius);
    }
    ctx.restore();
  }

  // Luminous blade trail
  if (snapshot.blade.length >= 2) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i < snapshot.blade.length; i += 1) {
      const prev = snapshot.blade[i - 1]!;
      const cur = snapshot.blade[i]!;
      const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y);
      if (dist > 320) continue;
      const life = Math.max(0, 1 - cur.ageSec / 0.22);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.lineWidth = 14 * life;
      ctx.strokeStyle = skin.bladeColor;
      ctx.globalAlpha = life * 0.55;
      ctx.stroke();

      ctx.lineWidth = 5 * life;
      ctx.strokeStyle = "#FFFFFF";
      ctx.globalAlpha = life * 0.95;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Score popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const y = p.y - t * 48;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 62, y - 20, 124, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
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
