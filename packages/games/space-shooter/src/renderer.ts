import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { SpaceShooterSkinConfig } from "./manifest.js";
import type { SpaceShooterSnapshot } from "./simulation.js";

export type SpaceShooterBackdropMode = "transparent" | "gradient";

export function resolveSpaceShooterBackdropMode(
  skin: SpaceShooterSkinConfig,
): SpaceShooterBackdropMode {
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

export interface SpaceShooterRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: SpaceShooterSnapshot;
  readonly skin: SpaceShooterSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderSpaceShooterCanvas(args: SpaceShooterRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveSpaceShooterBackdropMode(skin) === "gradient") {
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
      Math.sin(snapshot.elapsedSec * 72) * mag,
      Math.cos(snapshot.elapsedSec * 54) * mag * 0.5,
    );
  }

  // Laser bolts
  ctx.save();
  ctx.shadowColor = skin.laserColor;
  ctx.shadowBlur = 14;
  for (const b of snapshot.bolts) {
    drawRoundedRectPath(ctx, b.x - 5, b.y - 20, 10, 40, 5);
    ctx.fillStyle = skin.laserColor;
    ctx.fill();
    drawRoundedRectPath(ctx, b.x - 2, b.y - 16, 4, 30, 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
  }
  ctx.restore();

  // Enemies
  for (const en of snapshot.enemies) {
    ctx.save();
    ctx.translate(en.x, en.y);
    if (en.kind === "boss") {
      const img = images.get("bossImage");
      if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
        ctx.drawImage(img as CanvasImageSource, -72, -62, 144, 124);
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, 58, 36, 0, 0, Math.PI * 2);
        ctx.fillStyle = skin.accentColor;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#FEF9C3";
        ctx.stroke();
        ctx.fillStyle = "#78350F";
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      // HP bar for 3-HP mothership
      const barW = 84;
      const ratio = Math.max(0, en.hp / en.maxHp);
      drawRoundedRectPath(ctx, -barW / 2, -66, barW, 10, 5);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fill();
      drawRoundedRectPath(ctx, -barW / 2 + 2, -64, (barW - 4) * ratio, 6, 3);
      ctx.fillStyle = "#FACC15";
      ctx.fill();
    } else {
      const img = images.get("enemyImage");
      if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
        ctx.drawImage(img as CanvasImageSource, -46, -46, 92, 92);
      } else {
        ctx.beginPath();
        ctx.moveTo(0, 34);
        ctx.lineTo(32, -22);
        ctx.lineTo(0, -10);
        ctx.lineTo(-32, -22);
        ctx.closePath();
        ctx.fillStyle = "#F43F5E";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#FECDD3";
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Particles
  for (const p of snapshot.particles) {
    const alpha = Math.max(0, 1 - p.ageSec / p.maxAgeSec);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * (0.4 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Player starfighter (blink during 800ms shield)
  const blinkHidden =
    snapshot.shieldSec > 0 && Math.floor(snapshot.shieldSec * 14) % 2 === 0;
  if (!blinkHidden) {
    ctx.save();
    ctx.translate(snapshot.shipX, snapshot.shipY);
    const shipImg = images.get("shipImage");
    if (
      shipImg &&
      (shipImg.naturalWidth ?? 0) > 0 &&
      (shipImg.naturalHeight ?? 0) > 0
    ) {
      ctx.drawImage(shipImg as CanvasImageSource, -58, -62, 116, 124);
    } else {
      ctx.shadowColor = skin.laserColor;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(0, -52);
      ctx.lineTo(44, 34);
      ctx.lineTo(12, 20);
      ctx.lineTo(0, 38);
      ctx.lineTo(-12, 20);
      ctx.lineTo(-44, 34);
      ctx.closePath();
      ctx.fillStyle = skin.themePrimary;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#E0F2FE";
      ctx.stroke();
      ctx.fillStyle = skin.accentColor;
      ctx.beginPath();
      ctx.ellipse(0, -8, 10, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (snapshot.shieldSec > 0) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.stroke();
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
