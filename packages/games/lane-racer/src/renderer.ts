import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { LaneRacerSkinConfig } from "./manifest.js";
import type { LaneRacerSnapshot } from "./simulation.js";

export type LaneRacerBackdropMode = "transparent" | "gradient";

export function resolveLaneRacerBackdropMode(
  skin: LaneRacerSkinConfig,
): LaneRacerBackdropMode {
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

export interface LaneRacerRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: LaneRacerSnapshot;
  readonly skin: LaneRacerSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderLaneRacerCanvas(args: LaneRacerRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;
  const roadLeft = 95;
  const roadWidth = w - roadLeft * 2;
  const laneWidth = roadWidth / 3;

  ctx.clearRect(0, 0, w, h);

  if (resolveLaneRacerBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.34) * 14;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 68) * mag,
      Math.cos(snapshot.elapsedSec * 52) * mag * 0.4,
    );
  }

  // Asphalt lane overlay
  ctx.fillStyle = "rgba(2, 6, 23, 0.56)";
  ctx.fillRect(roadLeft, 0, roadWidth, h);

  // Outer neon curbs
  ctx.fillStyle = skin.themePrimary;
  ctx.fillRect(roadLeft - 8, 0, 8, h);
  ctx.fillRect(roadLeft + roadWidth, 0, 8, h);

  // Moving dashed lane dividers
  ctx.fillStyle = "rgba(226, 232, 240, 0.48)";
  for (let d = 1; d <= 2; d += 1) {
    const lx = roadLeft + laneWidth * d - 4;
    for (let y = snapshot.roadOffset - 120; y < h + 120; y += 120) {
      drawRoundedRectPath(ctx, lx, y, 8, 56, 4);
      ctx.fill();
    }
  }

  // Road entities
  for (const ent of snapshot.entities) {
    const ex = roadLeft + laneWidth * (ent.lane + 0.5);
    ctx.save();
    ctx.translate(ex, ent.y);
    if (ent.kind === "coin") {
      const img = images.get("coinImage");
      if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
        ctx.drawImage(img as CanvasImageSource, -36, -36, 72, 72);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, Math.PI * 2);
        ctx.fillStyle = skin.accentColor;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#B45309";
        ctx.stroke();
        ctx.fillStyle = "#78350F";
        ctx.font = "900 26px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("¥", 0, 2);
      }
    } else if (ent.kind === "nitro") {
      ctx.shadowColor = skin.themePrimary;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(14, -8);
      ctx.lineTo(34, 0);
      ctx.lineTo(14, 10);
      ctx.lineTo(0, 34);
      ctx.lineTo(-14, 10);
      ctx.lineTo(-34, 0);
      ctx.lineTo(-14, -8);
      ctx.closePath();
      ctx.fillStyle = "#38BDF8";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#FEF08A";
      ctx.stroke();
    } else {
      const img = images.get("coneImage");
      if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
        ctx.drawImage(img as CanvasImageSource, -40, -40, 80, 80);
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -32);
        ctx.lineTo(28, 28);
        ctx.lineTo(-28, 28);
        ctx.closePath();
        ctx.fillStyle = "#F97316";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(-16, 4, 32, 8);
      }
    }
    ctx.restore();
  }

  // Player car (with blink during invincibility)
  const blinkHidden =
    snapshot.invincibleSec > 0 &&
    Math.floor(snapshot.invincibleSec * 14) % 2 === 0;
  if (!blinkHidden) {
    ctx.save();
    ctx.translate(snapshot.carX, snapshot.carY);
    const carImg = images.get("carImage");
    if (carImg && (carImg.naturalWidth ?? 0) > 0 && (carImg.naturalHeight ?? 0) > 0) {
      ctx.drawImage(carImg as CanvasImageSource, -58, -82, 116, 164);
    } else {
      ctx.shadowColor = skin.themePrimary;
      ctx.shadowBlur = 22;
      drawRoundedRectPath(ctx, -38, -62, 76, 124, 22);
      ctx.fillStyle = skin.themePrimary;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#E0F2FE";
      ctx.stroke();
      drawRoundedRectPath(ctx, -26, -32, 52, 42, 10);
      ctx.fillStyle = "#0F172A";
      ctx.fill();
      ctx.fillStyle = skin.accentColor;
      ctx.fillRect(-26, -60, 16, 8);
      ctx.fillRect(10, -60, 16, 8);
    }
    ctx.restore();
  }

  // Score popups
  for (const pop of snapshot.popups) {
    const t = pop.ageSec / pop.maxAgeSec;
    const y = pop.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, pop.x - 56, y - 18, 112, 36, 18);
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.fill();
    ctx.font = "900 20px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = pop.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pop.text, pop.x, y);
    ctx.restore();
  }

  ctx.restore();
}
