import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { GolfPuttSkinConfig } from "./manifest.js";
import {
  BALL_RADIUS,
  CUP_RADIUS,
  GOLF_LOGICAL_HEIGHT,
  GOLF_LOGICAL_WIDTH,
  GREEN_BOTTOM,
  GREEN_LEFT,
  GREEN_RIGHT,
  GREEN_TOP,
  TEE_X,
  TEE_Y,
  type GolfAimGuide,
  type GolfPuttState,
} from "./simulation.js";

export interface GolfPuttRenderOptions {
  readonly particles?: ParticleSystem;
  readonly images?: ReadonlyMap<string, AssetImageLike>;
  readonly clockSec?: number;
}

function computeAimPreviewPoints(
  ballX: number,
  ballY: number,
  aim: GolfAimGuide,
): readonly { readonly x: number; readonly y: number }[] {
  const totalDist = 110 + aim.power * 340;
  const stepDist = 26;
  const minX = GREEN_LEFT + BALL_RADIUS;
  const maxX = GREEN_RIGHT - BALL_RADIUS;
  const minY = GREEN_TOP + BALL_RADIUS;
  const maxY = GREEN_BOTTOM - BALL_RADIUS;

  const pts: { x: number; y: number }[] = [];
  let px = ballX;
  let py = ballY;
  let dx = aim.dirX;
  let dy = aim.dirY;
  let traveled = 0;

  while (traveled < totalDist && pts.length < 18) {
    px += dx * stepDist;
    py += dy * stepDist;
    if (px < minX) {
      px = minX + (minX - px);
      dx = Math.abs(dx);
    } else if (px > maxX) {
      px = maxX - (px - maxX);
      dx = -Math.abs(dx);
    }
    if (py < minY) {
      py = minY + (minY - py);
      dy = Math.abs(dy);
    } else if (py > maxY) {
      py = maxY - (py - maxY);
      dy = -Math.abs(dy);
    }
    pts.push({ x: px, y: py });
    traveled += stepDist;
  }
  return pts;
}

function drawGolfBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  angle: number,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;

  // Ground contact shadow
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 6, radius * 0.94, radius * 0.78, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(2, 24, 12, 0.42)";
  ctx.fill();

  // White dimpled ball body
  ctx.translate(x, y);
  const grad = ctx.createRadialGradient(
    -radius * 0.34,
    -radius * 0.34,
    radius * 0.1,
    0,
    0,
    radius,
  );
  grad.addColorStop(0, "#FFFFFF");
  grad.addColorStop(0.68, "#F1F5F9");
  grad.addColorStop(1, "#94A3B8");
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#CBD5E1";
  ctx.stroke();

  // Subtle rotating dimple cluster
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(148, 163, 184, 0.48)";
  const dimples: readonly [number, number][] = [
    [-6, -5],
    [5, -7],
    [7, 3],
    [-4, 7],
    [0, 0],
  ];
  for (const [dx, dy] of dimples) {
    ctx.beginPath();
    ctx.arc(dx * (radius / 20), dy * (radius / 20), 2.1 * (radius / 20), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function renderGolfPutt(
  ctx: CanvasRenderingContext2D,
  s: GolfPuttState,
  skin: GolfPuttSkinConfig,
  options: GolfPuttRenderOptions = {},
): void {
  const { particles, images } = options;
  const clockSec = options.clockSec ?? s.elapsedSec;
  const w = GOLF_LOGICAL_WIDTH;
  const h = GOLF_LOGICAL_HEIGHT;

  ctx.clearRect(0, 0, w, h);

  // Backdrop: transparent over GamePageFrame bgImage unless empty, or draw loaded bgImage
  const bgImg = images?.get("bgImage");
  if (skin.bgImage.trim().length === 0) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  } else if (isDrawableImage(bgImg)) {
    // Keep subtle translucency harmonious with host page bg while supporting standalone canvas
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.drawImage(bgImg, 0, 0, w, h);
    ctx.restore();
  }

  const outerX = GREEN_LEFT - 18;
  const outerY = GREEN_TOP - 18;
  const outerW = GREEN_RIGHT - GREEN_LEFT + 36;
  const outerH = GREEN_BOTTOM - GREEN_TOP + 36;
  const greenW = GREEN_RIGHT - GREEN_LEFT;
  const greenH = GREEN_BOTTOM - GREEN_TOP;

  ctx.save();

  // Outer cushioned rail cabinet shadow & wood/emerald frame
  drawRoundedRectPath(ctx, outerX, outerY, outerW, outerH, 42);
  const railGrad = ctx.createLinearGradient(0, outerY, 0, outerY + outerH);
  railGrad.addColorStop(0, skin.themeBgTop);
  railGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = railGrad;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Clip inner putting green for mowed turf stripes
  ctx.save();
  drawRoundedRectPath(ctx, GREEN_LEFT, GREEN_TOP, greenW, greenH, 28);
  ctx.clip();

  const turfGrad = ctx.createLinearGradient(0, GREEN_TOP, 0, GREEN_BOTTOM);
  turfGrad.addColorStop(0, skin.themePrimary);
  turfGrad.addColorStop(0.55, skin.themeBgTop);
  turfGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = turfGrad;
  ctx.fillRect(GREEN_LEFT, GREEN_TOP, greenW, greenH);

  // Mown horizontal grass stripes
  const stripeH = 54;
  for (let y = GREEN_TOP; y < GREEN_BOTTOM; y += stripeH) {
    const idx = Math.floor((y - GREEN_TOP) / stripeH);
    ctx.fillStyle =
      idx % 2 === 0
        ? "rgba(255, 255, 255, 0.08)"
        : "rgba(0, 0, 0, 0.09)";
    ctx.fillRect(GREEN_LEFT, y, greenW, stripeH);
  }

  // Subtle green apron contour rings around cup & tee
  ctx.beginPath();
  ctx.arc(s.holeX, s.holeY, 96, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fill();

  // Inner cushion bevel glow
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 10;
  drawRoundedRectPath(
    ctx,
    GREEN_LEFT + 2,
    GREEN_TOP + 2,
    greenW - 4,
    greenH - 4,
    26,
  );
  ctx.stroke();
  ctx.restore();

  // Crisp inner rail edge
  drawRoundedRectPath(ctx, GREEN_LEFT, GREEN_TOP, greenW, greenH, 28);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(254, 240, 138, 0.42)";
  ctx.stroke();

  // Tee mat & brass tee markers
  drawRoundedRectPath(ctx, TEE_X - 78, TEE_Y - 22, 156, 44, 14);
  ctx.fillStyle = "rgba(5, 46, 22, 0.56)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(250, 204, 21, 0.42)";
  ctx.stroke();

  ctx.fillStyle = skin.accentColor;
  ctx.beginPath();
  ctx.arc(TEE_X - 56, TEE_Y, 6, 0, Math.PI * 2);
  ctx.arc(TEE_X + 56, TEE_Y, 6, 0, Math.PI * 2);
  ctx.fill();

  // Cup glow aura
  const pulse = 0.5 + 0.5 * Math.sin(clockSec * 5.2);
  ctx.beginPath();
  ctx.arc(s.holeX, s.holeY, CUP_RADIUS + 10 + pulse * 5, 0, Math.PI * 2);
  ctx.strokeStyle = skin.accentColor;
  ctx.globalAlpha = 0.25 + pulse * 0.25;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Recessed cup hole
  const cupGrad = ctx.createRadialGradient(
    s.holeX + 4,
    s.holeY + 4,
    4,
    s.holeX,
    s.holeY,
    CUP_RADIUS,
  );
  cupGrad.addColorStop(0, "#020617");
  cupGrad.addColorStop(0.75, "#052E16");
  cupGrad.addColorStop(1, "#1E293B");
  ctx.beginPath();
  ctx.arc(s.holeX, s.holeY, CUP_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = cupGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#F8FAFC";
  ctx.stroke();

  // Angled bank deflector wedges (combo >= 2)
  for (const def of s.deflectors) {
    const flash = def.hitFlashSec > 0 ? Math.min(1, def.hitFlashSec / 0.28) : 0;
    ctx.save();
    ctx.translate(def.x, def.y);
    ctx.rotate(def.angle);
    if (flash > 0) {
      drawRoundedRectPath(
        ctx,
        -def.width / 2 - 6,
        -def.height / 2 - 6,
        def.width + 12,
        def.height + 12,
        14,
      );
      ctx.fillStyle = skin.accentColor;
      ctx.globalAlpha = 0.48 * flash;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    drawRoundedRectPath(
      ctx,
      -def.width / 2,
      -def.height / 2,
      def.width,
      def.height,
      10,
    );
    ctx.fillStyle = flash > 0 ? "#FEF08A" : "#0F172A";
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();

    // Inner metallic stripe
    drawRoundedRectPath(
      ctx,
      -def.width / 2 + 8,
      -3,
      def.width - 16,
      6,
      3,
    );
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
    ctx.restore();
  }

  // Metallic cylindrical elastic bumpers with hit glow flash
  for (const b of s.bumpers) {
    const flash = b.hitFlashSec > 0 ? Math.min(1, b.hitFlashSec / 0.28) : 0;
    ctx.save();
    if (flash > 0) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 12 * flash + 4, 0, Math.PI * 2);
      ctx.fillStyle = skin.accentColor;
      ctx.globalAlpha = 0.42 * flash;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Contact shadow
    ctx.beginPath();
    ctx.arc(b.x + 4, b.y + 6, b.radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(2, 24, 12, 0.42)";
    ctx.fill();

    // Outer metallic ring
    const bGrad = ctx.createRadialGradient(
      b.x - b.radius * 0.3,
      b.y - b.radius * 0.3,
      4,
      b.x,
      b.y,
      b.radius,
    );
    bGrad.addColorStop(0, flash > 0 ? "#FEF9C3" : "#FDE68A");
    bGrad.addColorStop(0.55, flash > 0 ? skin.accentColor : "#D97706");
    bGrad.addColorStop(1, "#78350F");
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = flash > 0 ? "#FFFFFF" : skin.accentColor;
    ctx.stroke();

    // Inner hub cap
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = skin.themeBgBottom;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.stroke();
    ctx.restore();
  }

  // Sinking ball ghost animation in old cup
  if (s.sinkEffect) {
    const t = Math.min(1, s.sinkEffect.ageSec / s.sinkEffect.maxAgeSec);
    const shrinkR = Math.max(4, BALL_RADIUS * (1 - t * 0.72));
    drawGolfBall(
      ctx,
      s.sinkEffect.x,
      s.sinkEffect.y + t * 5,
      shrinkR,
      t * 6,
      1 - t,
    );
  }

  // Ball trail when moving
  if (s.ballTrail.length > 1) {
    for (let i = 0; i < s.ballTrail.length; i += 1) {
      const pt = s.ballTrail[i]!;
      const ratio = (i + 1) / s.ballTrail.length;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, BALL_RADIUS * 0.62 * ratio, 0, Math.PI * 2);
      ctx.fillStyle = skin.accentColor;
      ctx.globalAlpha = ratio * 0.28;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Aim trajectory & power gauge
  if (!s.moving) {
    if (s.aim) {
      // Dotted reflection preview trajectory
      const previewPts = computeAimPreviewPoints(s.ballX, s.ballY, s.aim);
      for (let i = 0; i < previewPts.length; i += 1) {
        const pt = previewPts[i]!;
        const frac = i / Math.max(1, previewPts.length);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6.5 - frac * 3, 0, Math.PI * 2);
        ctx.fillStyle = skin.accentColor;
        ctx.globalAlpha = 0.9 - frac * 0.55;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Slingshot pullback band behind ball
      const pullDist = 26 + s.aim.power * 86;
      const tailX = s.ballX - s.aim.dirX * pullDist;
      const tailY = s.ballY - s.aim.dirY * pullDist;
      ctx.beginPath();
      ctx.moveTo(s.ballX, s.ballY);
      ctx.lineTo(tailX, tailY);
      ctx.lineWidth = 5;
      ctx.strokeStyle = skin.accentColor;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tailX, tailY, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = skin.accentColor;
      ctx.stroke();

      // Power gauge bar under tee
      const barW = 240;
      const barH = 16;
      const barX = TEE_X - barW / 2;
      const barY = GREEN_BOTTOM - 34;
      drawRoundedRectPath(ctx, barX, barY, barW, barH, 8);
      ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
      ctx.stroke();

      const fillW = Math.max(14, (barW - 4) * s.aim.power);
      drawRoundedRectPath(ctx, barX + 2, barY + 2, fillW, barH - 4, 6);
      const pGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      pGrad.addColorStop(0, skin.themePrimary);
      pGrad.addColorStop(0.6, skin.accentColor);
      pGrad.addColorStop(1, "#F97316");
      ctx.fillStyle = pGrad;
      ctx.fill();
    } else {
      // Subtle ready aim hint line toward hole
      ctx.save();
      ctx.strokeStyle = "rgba(254, 240, 138, 0.45)";
      ctx.lineWidth = 3.5;
      ctx.setLineDash([10, 12]);
      ctx.beginPath();
      ctx.moveTo(s.ballX, s.ballY);
      ctx.lineTo(s.holeX, s.holeY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // Active golf ball
  drawGolfBall(ctx, s.ballX, s.ballY, BALL_RADIUS, s.ballAngle);

  // Flagstick & animated pennant drawn over cup/ball for depth
  const wave = Math.sin(clockSec * 6.5) * 6;
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(s.holeX - 2.5, s.holeY - 102, 5, 100);
  ctx.beginPath();
  ctx.arc(s.holeX, s.holeY - 104, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(s.holeX + 2.5, s.holeY - 100);
  ctx.quadraticCurveTo(
    s.holeX + 34,
    s.holeY - 92 + wave,
    s.holeX + 60,
    s.holeY - 78 + wave * 0.7,
  );
  ctx.lineTo(s.holeX + 2.5, s.holeY - 58);
  ctx.closePath();
  ctx.fillStyle = "#EF4444";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Confetti & bumper spark particles
  particles?.render(ctx);

  // Floating score popups
  for (const p of s.popups) {
    const t = p.ageSec / p.maxAgeSec;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, p.x - 84, p.y - 19, 168, 36, 18);
    ctx.fillStyle = "rgba(5, 46, 22, 0.86)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.font = "900 21px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = p.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Celebratory hole-in-one / bank-shot banner
  if (s.bannerTimer > 0 && s.bannerText) {
    const bannerAlpha = Math.min(1, s.bannerTimer * 2.5);
    ctx.save();
    ctx.globalAlpha = bannerAlpha;
    drawRoundedRectPath(ctx, 205, 368, 340, 70, 24);
    ctx.fillStyle = "rgba(5, 46, 22, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.bannerText, 375, 403);
    ctx.restore();
  }

  ctx.restore();
}
