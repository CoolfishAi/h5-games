import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { KnifeHitSkinConfig } from "./manifest.js";
import type { KnifeHitSnapshot } from "./simulation.js";

export type KnifeBackdropMode = "transparent" | "gradient";

export function resolveKnifeBackdropMode(
  skin: KnifeHitSkinConfig,
): KnifeBackdropMode {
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

function drawFallbackKnife(
  ctx: CanvasRenderingContext2D,
  primary: string,
  accent: string,
): void {
  // Blade pointing up
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.lineTo(13, -12);
  ctx.lineTo(8, 22);
  ctx.lineTo(-8, 22);
  ctx.lineTo(-13, -12);
  ctx.closePath();
  ctx.fillStyle = "#E2E8F0";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = primary;
  ctx.stroke();

  // Guard & handle
  ctx.fillStyle = accent;
  ctx.fillRect(-16, 18, 32, 8);
  ctx.fillStyle = primary;
  ctx.fillRect(-6, 26, 12, 34);
}

function drawKnifeSprite(
  ctx: CanvasRenderingContext2D,
  img: AssetImageLike | undefined,
  primary: string,
  accent: string,
): void {
  if (img && (img.naturalWidth ?? 0) > 0 && (img.naturalHeight ?? 0) > 0) {
    ctx.drawImage(img as CanvasImageSource, -30, -68, 60, 136);
  } else {
    drawFallbackKnife(ctx, primary, accent);
  }
}

function drawFallbackApple(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fillStyle = "#EF4444";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FEE2E2";
  ctx.stroke();
  ctx.fillStyle = "#22C55E";
  ctx.beginPath();
  ctx.ellipse(6, -24, 10, 5, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

export interface KnifeHitRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly snapshot: KnifeHitSnapshot;
  readonly skin: KnifeHitSkinConfig;
  readonly images: ReadonlyMap<string, AssetImageLike>;
}

export function renderKnifeHitCanvas(args: KnifeHitRenderArgs): void {
  const { ctx, snapshot, skin, images } = args;
  const { logicalWidth: w, logicalHeight: h, wheelX, wheelY, wheelRadius } = snapshot;

  ctx.clearRect(0, 0, w, h);

  if (resolveKnifeBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  }

  const knifeImg = images.get("knifeImage");
  const appleImg = images.get("appleImage");

  ctx.save();
  if (snapshot.shakeSec > 0) {
    const mag = (snapshot.shakeSec / 0.32) * 14;
    ctx.translate(
      Math.sin(snapshot.elapsedSec * 72) * mag,
      Math.cos(snapshot.elapsedSec * 58) * mag * 0.6,
    );
  }

  const pulseOffset = snapshot.wheelHitPulseSec > 0 ? -8 : 0;

  // Stuck knives (behind wheel rim)
  for (const localAng of snapshot.stuckAngles) {
    const worldAng = localAng + snapshot.wheelAngle;
    const dist = wheelRadius + 24;
    ctx.save();
    ctx.translate(
      wheelX + Math.cos(worldAng) * dist,
      wheelY + pulseOffset + Math.sin(worldAng) * dist,
    );
    ctx.rotate(worldAng - Math.PI * 0.5);
    drawKnifeSprite(ctx, knifeImg, skin.themePrimary, skin.accentColor);
    ctx.restore();
  }

  // Target apples on wheel rim
  for (const localAng of snapshot.appleAngles) {
    const worldAng = localAng + snapshot.wheelAngle;
    const dist = wheelRadius + 22;
    ctx.save();
    ctx.translate(
      wheelX + Math.cos(worldAng) * dist,
      wheelY + pulseOffset + Math.sin(worldAng) * dist,
    );
    ctx.rotate(worldAng + Math.PI * 0.5);
    if (
      appleImg &&
      (appleImg.naturalWidth ?? 0) > 0 &&
      (appleImg.naturalHeight ?? 0) > 0
    ) {
      ctx.drawImage(appleImg as CanvasImageSource, -28, -28, 56, 56);
    } else {
      drawFallbackApple(ctx);
    }
    ctx.restore();
  }

  // Rotating target wheel
  ctx.save();
  ctx.translate(wheelX, wheelY + pulseOffset);
  ctx.rotate(snapshot.wheelAngle);

  ctx.beginPath();
  ctx.arc(0, 0, wheelRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#1E1B4B";
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = skin.wheelAccent;
  ctx.stroke();

  // Inner neon rings
  ctx.beginPath();
  ctx.arc(0, 0, wheelRadius * 0.68, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, wheelRadius * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();

  // Crosshairs
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    const a = (Math.PI * 0.5 * i);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * wheelRadius * 0.42, Math.sin(a) * wheelRadius * 0.42);
    ctx.lineTo(Math.cos(a) * (wheelRadius - 8), Math.sin(a) * (wheelRadius - 8));
    ctx.stroke();
  }
  ctx.restore();

  // Remaining knife pips badge on left side
  ctx.save();
  for (let i = 0; i < 6; i += 1) {
    const py = 740 + i * 26;
    const active = i < snapshot.knivesLeftInStage;
    drawRoundedRectPath(ctx, 36, py, 44, 10, 5);
    ctx.fillStyle = active ? skin.accentColor : "rgba(148, 163, 184, 0.25)";
    ctx.fill();
  }
  ctx.restore();

  // Flying knife
  if (snapshot.flyingKnifeY !== null) {
    ctx.save();
    ctx.translate(snapshot.launchX, snapshot.flyingKnifeY);
    drawKnifeSprite(ctx, knifeImg, skin.themePrimary, skin.accentColor);
    ctx.restore();
  } else {
    // Ready knife at bottom
    ctx.save();
    ctx.translate(snapshot.launchX, snapshot.launchY);
    drawKnifeSprite(ctx, knifeImg, skin.themePrimary, skin.accentColor);
    ctx.restore();
  }

  // Bouncing knives
  for (const bk of snapshot.bouncingKnives) {
    const alpha = Math.max(0, 1 - bk.ageSec / bk.maxAgeSec);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(bk.x, bk.y);
    ctx.rotate(bk.rotation);
    drawKnifeSprite(ctx, knifeImg, skin.themePrimary, skin.accentColor);
    ctx.restore();
  }

  // Sparks
  for (const s of snapshot.sparks) {
    const alpha = Math.max(0, 1 - s.ageSec / s.maxAgeSec);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius * alpha, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Score popups
  for (const p of snapshot.popups) {
    const t = p.ageSec / p.maxAgeSec;
    const py = p.y - t * 44;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 78, py - 20, 156, 38, 19);
    ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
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
