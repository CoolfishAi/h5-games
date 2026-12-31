import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { IcecreamScoopSkinConfig } from "./manifest.js";
import type {
  FallingScoopKind,
  IcecreamScoopState,
  ScoopFlavorKind,
} from "./simulation.js";

const FLAVOR_PALETTE: Readonly<
  Record<ScoopFlavorKind, { readonly fill: string; readonly rim: string; readonly light: string }>
> = {
  strawberry: { fill: "#F472B6", rim: "#BE185D", light: "#FBCFE8" },
  matcha: { fill: "#4ADE80", rim: "#15803D", light: "#DCFCE7" },
  mango: { fill: "#FBBF24", rim: "#B45309", light: "#FEF3C7" },
  blueberry: { fill: "#60A5FA", rim: "#1D4ED8", light: "#DBEAFE" },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawScoopBall(
  ctx: CanvasRenderingContext2D,
  kind: FallingScoopKind,
  x: number,
  y: number,
  radius: number,
  rotation = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  if (kind === "ice") {
    // Melted ice cube hazard
    ctx.beginPath();
    ctx.arc(0, 0, radius + 8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(56, 189, 248, 0.24)";
    ctx.fill();

    drawRoundedRect(ctx, -radius * 0.85, -radius * 0.85, radius * 1.7, radius * 1.7, 10);
    ctx.fillStyle = "#BAE6FD";
    ctx.fill();
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Inner crack & melting drip
    ctx.strokeStyle = "#0284C7";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-10, -12);
    ctx.lineTo(2, 0);
    ctx.lineTo(-6, 12);
    ctx.moveTo(2, 0);
    ctx.lineTo(14, -6);
    ctx.stroke();

    ctx.fillStyle = "#7DD3FC";
    ctx.beginPath();
    ctx.arc(0, radius * 0.96, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const pal = FLAVOR_PALETTE[kind];
    // Main round scoop dome
    ctx.beginPath();
    ctx.arc(0, -2, radius, 0, Math.PI * 2);
    ctx.fillStyle = pal.fill;
    ctx.fill();
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Ruffled base skirt bumps
    const bumps = [-0.72, -0.26, 0.26, 0.72];
    for (const bx of bumps) {
      ctx.beginPath();
      ctx.arc(bx * radius, radius * 0.52, radius * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = pal.fill;
      ctx.fill();
    }

    // Specular highlight
    ctx.beginPath();
    ctx.ellipse(-radius * 0.32, -radius * 0.34, radius * 0.26, radius * 0.14, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = pal.light;
    ctx.fill();

    // Pastel sprinkles
    ctx.fillStyle = "#FFFBEB";
    ctx.fillRect(6, -12, 8, 3);
    ctx.fillStyle = "#FEF08A";
    ctx.fillRect(-10, 4, 8, 3);
  }

  ctx.restore();
}

function drawGoldenCherry(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Stem
  ctx.strokeStyle = "#FDE047";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.quadraticCurveTo(10, -34, 24, -30);
  ctx.stroke();
  // Cherry glow
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(253, 224, 71, 0.35)";
  ctx.fill();
  // Golden cherry orb
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fillStyle = "#FACC15";
  ctx.fill();
  ctx.strokeStyle = "#B45309";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-5, -5, 4, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFBEB";
  ctx.fill();
  ctx.restore();
}

function drawWaffleCone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  skin: IcecreamScoopSkinConfig,
  coneImg?: AssetImageLike,
): void {
  ctx.save();
  if (coneImg) {
    ctx.drawImage(coneImg as CanvasImageSource, x - 62, y - 22, 124, 134);
  } else {
    const hw = width * 0.36;
    ctx.beginPath();
    ctx.moveTo(x - hw, y - 8);
    ctx.lineTo(x + hw, y - 8);
    ctx.lineTo(x, y + 106);
    ctx.closePath();
    ctx.fillStyle = "#D97706";
    ctx.fill();
    ctx.strokeStyle = "#92400E";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Crosshatch wafer lines
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 18, y - 6);
      ctx.lineTo(x + i * 6, y + 72);
      ctx.stroke();
    }
  }

  // Branded paper sleeve collar using live skin colors
  drawRoundedRect(ctx, x - width * 0.42, y - 16, width * 0.84, 24, 11);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();
}

function drawStackedScoops(
  ctx: CanvasRenderingContext2D,
  scoops: readonly ScoopFlavorKind[],
  baseX: number,
  baseY: number,
  swayOffset: number,
  withCherry: boolean,
): void {
  scoops.forEach((flavor, idx) => {
    const sway = swayOffset * (idx + 1) * 0.14;
    const sy = baseY - 38 - idx * 38;
    drawScoopBall(ctx, flavor, baseX + sway, sy, 36, sway * 0.005);
  });

  if (withCherry) {
    const sway = swayOffset * (scoops.length + 1) * 0.14;
    drawGoldenCherry(ctx, baseX + sway, baseY - 46 - scoops.length * 38);
  }
}

export function renderIcecreamScoop(
  ctx: CanvasRenderingContext2D,
  state: IcecreamScoopState,
  skin: IcecreamScoopSkinConfig,
  coneImg?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = state.shakeTimer * 24;
    ctx.translate(
      Math.sin(state.elapsedSec * 72) * mag,
      Math.cos(state.elapsedSec * 64) * mag * 0.6,
    );
  }

  // Translucent themed stage card
  drawRoundedRect(ctx, 28, 22, 694, 856, 30);
  ctx.fillStyle = "rgba(40, 11, 36, 0.42)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top themed header panel
  drawRoundedRect(ctx, 56, 40, 638, 76, 22);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (coneImg) {
    ctx.drawImage(coneImg as CanvasImageSource, 74, 48, 56, 58);
  } else {
    drawScoopBall(ctx, "strawberry", 102, 78, 22, 0);
  }

  ctx.fillStyle = "#FFFBEB";
  ctx.font = "800 24px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`彩虹甜筒已出品 ${state.conesServed} 支`, 144, 73);

  ctx.fillStyle = "rgba(254, 240, 138, 0.88)";
  ctx.font = "600 18px sans-serif";
  ctx.fillText("叠满 5 球加冕金樱桃 +35 +连击", 144, 102);

  // 5-scoop progress dots
  for (let i = 0; i < 5; i += 1) {
    const cx = 532 + i * 32;
    const caughtFlavor = state.stack[i];
    ctx.beginPath();
    ctx.arc(cx, 78, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = caughtFlavor
      ? FLAVOR_PALETTE[caughtFlavor].fill
      : "rgba(255, 255, 255, 0.16)";
    ctx.fill();
    ctx.strokeStyle = caughtFlavor ? skin.accentColor : "rgba(255, 255, 255, 0.3)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Ice cream parlor counter shelf
  drawRoundedRect(ctx, 42, 804, 666, 60, 20);
  ctx.fillStyle = skin.themeBgTop;
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Falling scoops & melted ice hazards
  for (const item of state.items) {
    drawScoopBall(
      ctx,
      item.kind,
      item.x,
      item.y,
      item.kind === "ice" ? 30 : 35,
      item.rotation,
    );
  }

  // Served Mega Cherry Cone flyout
  if (state.servedFlyout) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - state.servedFlyout.timer / state.servedFlyout.duration);
    drawStackedScoops(
      ctx,
      state.servedFlyout.scoops,
      state.servedFlyout.x,
      state.servedFlyout.y,
      0,
      true,
    );
    drawWaffleCone(ctx, state.servedFlyout.x, state.servedFlyout.y + 8, 130, skin, coneImg);
    ctx.restore();
  }

  // Active waffle cone & stacked macaron scoops
  const sway =
    Math.max(-18, Math.min(18, -state.coneVelX * 0.42)) + Math.sin(state.wobblePhase) * 1.6;
  drawStackedScoops(ctx, state.stack, state.coneX, state.coneY - 6, sway, false);
  drawWaffleCone(ctx, state.coneX, state.coneY, state.coneWidth, skin, coneImg);

  // Particles
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Popups
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.fillStyle = pop.color;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Celebratory / hazard banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRect(ctx, 165, 355, 420, 76, 24);
    ctx.fillStyle = "rgba(40, 11, 36, 0.9)";
    ctx.fill();
    ctx.strokeStyle = state.bannerColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.bannerColor;
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.bannerText, 375, 405);
  }

  ctx.restore();
}
