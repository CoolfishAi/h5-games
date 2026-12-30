import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { DartWheelSkinConfig } from "./manifest.js";
import type { DartWheelSnapshot } from "./simulation.js";

export type DartWheelBackdropMode = "transparent" | "gradient";

export function resolveDartWheelBackdropMode(
  skin: DartWheelSkinConfig,
): DartWheelBackdropMode {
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

export interface DartWheelRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: DartWheelSnapshot;
  readonly skin: DartWheelSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderDartWheelCanvas(args: DartWheelRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveDartWheelBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Carnival wooden/neon balloon wall frame
  const wallX = 72;
  const wallY = 112;
  const wallW = w - 144;
  const wallH = 590;

  ctx.save();
  drawRoundedRectPath(ctx, wallX, wallY, wallW, wallH, 36);
  const boardGrad = ctx.createLinearGradient(wallX, wallY, wallX, wallY + wallH);
  boardGrad.addColorStop(0, "rgba(76, 5, 25, 0.84)");
  boardGrad.addColorStop(1, "rgba(30, 27, 75, 0.92)");
  ctx.fillStyle = boardGrad;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  drawRoundedRectPath(ctx, wallX + 12, wallY + 12, wallW - 24, wallH - 24, 28);
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.balloonAccent;
  ctx.stroke();

  // Chase bulbs along top/bottom rail
  for (let i = 0; i < 10; i += 1) {
    const bx = wallX + 38 + (i / 9) * (wallW - 76);
    const lit = Math.floor(snapshot.clockSec * 4 + i) % 2 === 0;
    ctx.beginPath();
    ctx.arc(bx, wallY + 10, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = lit ? skin.accentColor : "rgba(255,255,255,0.28)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx, wallY + wallH - 10, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = !lit ? skin.accentColor : "rgba(255,255,255,0.28)";
    ctx.fill();
  }

  // Balloons
  for (const b of snapshot.balloons) {
    const bobY = Math.sin(snapshot.clockSec * 2.5 + b.bobPhase) * 8;
    const cx = b.baseX;
    const cy = b.baseY + bobY;

    if (b.popped) {
      // Show revealed prize badge inside popped slot
      const badgeW = 136;
      const badgeH = 74;
      drawRoundedRectPath(
        ctx,
        cx - badgeW / 2,
        cy - badgeH / 2,
        badgeW,
        badgeH,
        18,
      );
      ctx.fillStyle = b.isMiss
        ? "rgba(51, 65, 85, 0.9)"
        : "rgba(254, 243, 199, 0.96)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = b.isMiss ? "#94A3B8" : skin.accentColor;
      ctx.stroke();

      ctx.fillStyle = b.isMiss ? "#E2E8F0" : "#881337";
      ctx.font = "900 18px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.isMiss ? "福气满满" : "命中好礼", cx, cy - 14);
      ctx.font = "700 16px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.fillText(shortenLabel(b.label), cx, cy + 16, badgeW - 16);
      continue;
    }

    // String
    ctx.beginPath();
    ctx.moveTo(cx, cy + b.radiusY + 6);
    ctx.quadraticCurveTo(
      cx + Math.sin(snapshot.clockSec * 3 + b.bobPhase) * 8,
      cy + b.radiusY + 26,
      cx,
      cy + b.radiusY + 42,
    );
    ctx.strokeStyle = "rgba(254, 240, 138, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Balloon body
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.ellipse(0, 0, b.radiusX, b.radiusY, 0, 0, Math.PI * 2);
    const bGrad = ctx.createRadialGradient(-18, -22, 8, 0, 0, b.radiusY);
    if (b.isMiss) {
      bGrad.addColorStop(0, "#94A3B8");
      bGrad.addColorStop(0.65, "#475569");
      bGrad.addColorStop(1, "#1E293B");
    } else {
      bGrad.addColorStop(0, "#FFF7ED");
      bGrad.addColorStop(0.28, b.color);
      bGrad.addColorStop(1, "#3B0764");
    }
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.lineWidth = b.isMiss ? 2.5 : 3;
    ctx.strokeStyle = b.isMiss
      ? "rgba(203, 213, 225, 0.55)"
      : "rgba(254, 240, 138, 0.72)";
    ctx.stroke();

    // Gloss highlight
    ctx.beginPath();
    ctx.ellipse(-20, -24, 14, 24, -0.45, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    ctx.fill();

    // Knot
    ctx.beginPath();
    ctx.moveTo(-7, b.radiusY - 1);
    ctx.lineTo(7, b.radiusY - 1);
    ctx.lineTo(0, b.radiusY + 10);
    ctx.closePath();
    ctx.fillStyle = b.isMiss ? "#334155" : b.color;
    ctx.fill();

    // Label on balloon
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 18px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.isMiss ? "福气" : "好礼", 0, -10);
    ctx.font = "700 15px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillText(shortenLabel(b.label), 0, 16, b.radiusX * 1.65);

    ctx.restore();
  }

  // Confetti burst
  for (const c of snapshot.confetti) {
    const life = Math.max(0, 1 - c.ageSec / c.maxAgeSec);
    ctx.save();
    ctx.globalAlpha = life;
    ctx.translate(c.x, c.y);
    ctx.rotate(c.ageSec * 8);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
    ctx.restore();
  }

  // Launch pedestal
  drawRoundedRectPath(ctx, w / 2 - 110, 882, 220, 62, 31);
  ctx.fillStyle = "rgba(76, 5, 25, 0.72)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Dart sprite
  const idleBob =
    snapshot.phase === "idle" ? Math.sin(snapshot.clockSec * 4) * 5 : 0;
  ctx.save();
  ctx.translate(snapshot.dartX, snapshot.dartY + idleBob);
  ctx.rotate(snapshot.dartAngle + Math.PI * 0.5);
  ctx.scale(snapshot.dartScale, snapshot.dartScale);

  const dartImg = images.get("dartImage");
  if (
    dartImg &&
    (dartImg.naturalWidth ?? 0) > 0 &&
    (dartImg.naturalHeight ?? 0) > 0
  ) {
    ctx.drawImage(dartImg as CanvasImageSource, -34, -56, 68, 112);
  } else {
    // Vector dart fallback
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.lineTo(8, -16);
    ctx.lineTo(-8, -16);
    ctx.closePath();
    ctx.fillStyle = "#E2E8F0";
    ctx.fill();

    drawRoundedRectPath(ctx, -6, -16, 12, 42, 4);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(22, 46);
    ctx.lineTo(0, 36);
    ctx.lineTo(-22, 46);
    ctx.closePath();
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}
