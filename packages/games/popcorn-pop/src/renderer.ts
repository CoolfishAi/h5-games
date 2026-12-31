import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { PopcornPopSkinConfig } from "./manifest.js";
import type { PopcornKernel, PopcornPopState } from "./simulation.js";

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

function drawKernel(ctx: CanvasRenderingContext2D, kernel: PopcornKernel): void {
  ctx.save();
  ctx.translate(kernel.x, kernel.y);
  ctx.rotate(kernel.rotation);

  const r = kernel.radius;

  if (kernel.kind === "burnt") {
    // Smoky danger halo
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(239, 68, 68, 0.24)";
    ctx.fill();

    // Charred jagged kernel
    const lobes: readonly [number, number, number][] = [
      [-r * 0.36, -r * 0.22, r * 0.45],
      [r * 0.34, -r * 0.26, r * 0.42],
      [0, r * 0.25, r * 0.48],
      [-r * 0.15, 0, r * 0.52],
    ];
    for (const [lx, ly, lr] of lobes) {
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fillStyle = "#1E293B";
      ctx.fill();
      ctx.strokeStyle = "#EF4444";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Smoke wisp
    ctx.beginPath();
    ctx.arc(-8, -r * 0.85, 9, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
    ctx.fill();
  } else {
    const isCaramel = kernel.kind === "caramel";
    if (isCaramel) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(253, 224, 71, 0.28)";
      ctx.fill();
    }

    const outerColor = isCaramel ? "#F59E0B" : "#FEF3C7";
    const coreColor = isCaramel ? "#FDE047" : "#FACC15";
    const strokeColor = isCaramel ? "#B45309" : "#D97706";

    const lobes: readonly [number, number, number][] = [
      [-r * 0.42, -r * 0.18, r * 0.48],
      [r * 0.42, -r * 0.18, r * 0.48],
      [0, -r * 0.46, r * 0.5],
      [-r * 0.26, r * 0.34, r * 0.46],
      [r * 0.26, r * 0.34, r * 0.46],
    ];
    for (const [lx, ly, lr] of lobes) {
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fillStyle = outerColor;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Warm buttery center puff
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = coreColor;
    ctx.fill();

    // Specular shine
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 0.28, r * 0.2, r * 0.11, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFBEB";
    ctx.fill();
  }

  ctx.restore();
}

function drawPopcornBox(
  ctx: CanvasRenderingContext2D,
  state: PopcornPopState,
  skin: PopcornPopSkinConfig,
  boxImg?: AssetImageLike,
): void {
  ctx.save();
  const squashY = 1 - state.boxRecoil * 0.1;
  const stretchX = 1 + state.boxRecoil * 0.08;
  ctx.translate(375, 810);
  ctx.scale(stretchX, squashY);

  if (boxImg) {
    ctx.drawImage(boxImg as CanvasImageSource, -92, -96, 184, 152);
  } else {
    // Classic striped cinema popcorn tub
    ctx.beginPath();
    ctx.moveTo(-78, -62);
    ctx.lineTo(78, -62);
    ctx.lineTo(58, 52);
    ctx.lineTo(-58, 52);
    ctx.closePath();
    ctx.fillStyle = "#FFFBEB";
    ctx.fill();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Vertical stripes tinted with themePrimary
    ctx.fillStyle = skin.themePrimary;
    for (const sx of [-52, -16, 20, 52]) {
      ctx.fillRect(sx - 9, -58, 18, 106);
    }
  }

  // Rim highlight band
  drawRoundedRect(ctx, -84, -72, 168, 22, 10);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.restore();
}

export function renderPopcornPop(
  ctx: CanvasRenderingContext2D,
  state: PopcornPopState,
  skin: PopcornPopSkinConfig,
  boxImg?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = state.shakeTimer * 24;
    ctx.translate(
      Math.sin(state.elapsedSec * 70) * mag,
      Math.cos(state.elapsedSec * 65) * mag * 0.6,
    );
  }

  // Cinema stage border panel
  drawRoundedRect(ctx, 28, 22, 694, 856, 30);
  ctx.fillStyle = "rgba(31, 8, 10, 0.44)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Top marquee header
  drawRoundedRect(ctx, 56, 40, 638, 76, 22);
  ctx.fillStyle = skin.themeBgBottom;
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Marquee chase bulbs
  for (let i = 0; i < 8; i += 1) {
    const bx = 80 + i * 84;
    const bright = (Math.floor(state.elapsedSec * 5) + i) % 2 === 0;
    ctx.beginPath();
    ctx.arc(bx, 48, 5, 0, Math.PI * 2);
    ctx.fillStyle = bright ? skin.accentColor : skin.themePrimary;
    ctx.fill();
  }

  ctx.fillStyle = "#FFFBEB";
  ctx.font = "800 24px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`已爆裂 ${state.poppedCount} 颗 · 连击 ×${Math.max(1, state.combo)}`, 84, 82);

  ctx.fillStyle = "rgba(254, 240, 138, 0.86)";
  ctx.font = "600 17px sans-serif";
  ctx.fillText("轻触/滑动焦糖爆米花 · 避开焦糊玉米（空格自动爆最高）", 84, 106);

  // Swipe ribbon trail
  if (state.trail.length >= 2) {
    ctx.save();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    state.trail.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Active kernels in physics arcs
  for (const kernel of state.kernels) {
    drawKernel(ctx, kernel);
  }

  // Bottom stage deck
  drawRoundedRect(ctx, 42, 816, 666, 48, 18);
  ctx.fillStyle = skin.themeBgTop;
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Cinema popper box
  drawPopcornBox(ctx, state, skin, boxImg);

  // Burst puff particles
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating score popups
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.fillStyle = pop.color;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Center banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRect(ctx, 175, 348, 400, 74, 24);
    ctx.fillStyle = "rgba(31, 8, 10, 0.9)";
    ctx.fill();
    ctx.strokeStyle = state.bannerColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.bannerColor;
    ctx.font = "900 31px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.bannerText, 375, 396);
  }

  ctx.restore();
}
