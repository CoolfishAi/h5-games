import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { SkateboardJumpSkinConfig } from "./manifest.js";
import {
  SKATE_GROUND_Y,
  type LightningCan,
  type SkateObstacle,
  type SkateboardJumpState,
} from "./simulation.js";

function drawRoundedRectPath(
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

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  obs: SkateObstacle,
  skin: SkateboardJumpSkinConfig,
): void {
  const baseY = SKATE_GROUND_Y;
  ctx.save();
  if (obs.hit) ctx.globalAlpha = 0.45;
  if (obs.kind === "cone") {
    // Neon traffic cone
    ctx.beginPath();
    ctx.moveTo(obs.x, baseY - obs.h);
    ctx.lineTo(obs.x - obs.w / 2, baseY - 6);
    ctx.lineTo(obs.x + obs.w / 2, baseY - 6);
    ctx.closePath();
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFF7ED";
    ctx.stroke();

    // Reflective stripe
    ctx.fillStyle = "#FEF08A";
    ctx.fillRect(obs.x - 11, baseY - obs.h * 0.56, 22, 9);
    drawRoundedRectPath(ctx, obs.x - obs.w / 2 - 4, baseY - 10, obs.w + 8, 10, 4);
    ctx.fillStyle = "#1E293B";
    ctx.fill();
  } else {
    // Neon skatepark grind rail
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(obs.x - obs.w / 2, baseY - obs.h + 6);
    ctx.lineTo(obs.x + obs.w / 2, baseY - obs.h + 6);
    ctx.stroke();

    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(obs.x - obs.w / 2 + 12, baseY - obs.h + 10);
    ctx.lineTo(obs.x - obs.w / 2 + 12, baseY);
    ctx.moveTo(obs.x + obs.w / 2 - 12, baseY - obs.h + 10);
    ctx.lineTo(obs.x + obs.w / 2 - 12, baseY);
    ctx.stroke();

    // Caution bar accent
    ctx.fillStyle = skin.themePrimary;
    ctx.fillRect(obs.x - obs.w / 2 + 10, baseY - obs.h * 0.45, obs.w - 20, 8);
  }
  ctx.restore();
}

function drawLightningCan(
  ctx: CanvasRenderingContext2D,
  can: LightningCan,
  skin: SkateboardJumpSkinConfig,
): void {
  ctx.save();
  ctx.translate(can.x, can.y);
  // Glow halo
  const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, 32);
  halo.addColorStop(0, "rgba(250, 204, 21, 0.55)");
  halo.addColorStop(1, "rgba(250, 204, 21, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fill();

  // Can body
  drawRoundedRectPath(ctx, -16, -22, 32, 44, 9);
  const bodyGrad = ctx.createLinearGradient(-16, -22, 16, 22);
  bodyGrad.addColorStop(0, "#FEF08A");
  bodyGrad.addColorStop(0.55, skin.accentColor);
  bodyGrad.addColorStop(1, skin.themePrimary);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  // Lightning bolt emblem
  ctx.fillStyle = "#1E1B4B";
  ctx.beginPath();
  ctx.moveTo(3, -13);
  ctx.lineTo(-7, 2);
  ctx.lineTo(0, 2);
  ctx.lineTo(-4, 14);
  ctx.lineTo(8, -2);
  ctx.lineTo(1, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSkater(
  ctx: CanvasRenderingContext2D,
  state: SkateboardJumpState,
  skin: SkateboardJumpSkinConfig,
  img?: AssetImageLike,
): void {
  // Ground shadow scales with height
  const heightAbove = Math.max(0, SKATE_GROUND_Y - state.skaterY);
  const shadowScale = Math.max(0.35, 1 - heightAbove / 320);
  ctx.save();
  ctx.fillStyle = "rgba(2, 6, 23, 0.45)";
  ctx.beginPath();
  ctx.ellipse(state.skaterX, SKATE_GROUND_Y + 4, 44 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  if (state.invulnTimer > 0 && Math.floor(state.invulnTimer * 16) % 2 === 0) {
    ctx.globalAlpha = 0.5;
  }
  ctx.translate(state.skaterX, state.skaterY - 46);
  if (state.spinning) {
    ctx.rotate(state.spinAngle);
    // Spin energy ring
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 1.45);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (state.skaterY < SKATE_GROUND_Y) {
    const tilt = Math.max(-0.28, Math.min(0.24, state.skaterVy / 2400));
    ctx.rotate(tilt);
  }

  if (img) {
    ctx.drawImage(img as CanvasImageSource, -54, -56, 108, 108);
  } else {
    // Skateboard deck + wheels
    drawRoundedRectPath(ctx, -40, 26, 80, 12, 6);
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();

    ctx.fillStyle = "#F8FAFC";
    ctx.beginPath();
    ctx.arc(-22, 41, 7, 0, Math.PI * 2);
    ctx.arc(22, 41, 7, 0, Math.PI * 2);
    ctx.fill();

    // Stylized neon street skater
    drawRoundedRectPath(ctx, -18, -14, 36, 38, 14);
    ctx.fillStyle = "#38BDF8";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#F8FAFC";
    ctx.stroke();

    // Helmet & visor
    ctx.beginPath();
    ctx.arc(0, -28, 19, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#1E1B4B";
    ctx.stroke();
    drawRoundedRectPath(ctx, 2, -34, 16, 10, 4);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
  }
  ctx.restore();
}

export function renderSkateboardJump(
  ctx: CanvasRenderingContext2D,
  state: SkateboardJumpState,
  skin: SkateboardJumpSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = 10 * (state.shakeTimer / 0.34);
    const sx = Math.sin(state.elapsedSec * 90) * mag;
    const sy = Math.cos(state.elapsedSec * 75) * mag * 0.6;
    ctx.translate(sx, sy);
  }

  // Translucent neon sunset panel so stage bg blends seamlessly
  const skyGrad = ctx.createLinearGradient(0, 80, 0, SKATE_GROUND_Y);
  skyGrad.addColorStop(0, "rgba(76, 29, 149, 0.42)");
  skyGrad.addColorStop(0.65, "rgba(249, 115, 22, 0.24)");
  skyGrad.addColorStop(1, "rgba(15, 23, 42, 0.72)");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 750, 900);

  // Synthwave sunset disc
  const sunGrad = ctx.createLinearGradient(375, 200, 375, 420);
  sunGrad.addColorStop(0, skin.accentColor);
  sunGrad.addColorStop(1, skin.themePrimary);
  ctx.save();
  ctx.globalAlpha = 0.36;
  ctx.beginPath();
  ctx.arc(540, 310, 108, 0, Math.PI * 2);
  ctx.fillStyle = sunGrad;
  ctx.fill();
  ctx.restore();

  // Parallax city blocks
  const cityOffset = (state.scrollX * 0.22) % 240;
  ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
  for (let x = -cityOffset - 120; x < 860; x += 120) {
    const h = 110 + ((Math.round((x + cityOffset) / 120) * 47) & 63);
    ctx.fillRect(x, SKATE_GROUND_Y - h, 92, h);
  }

  // Skatepark track deck at y = 720
  const trackGrad = ctx.createLinearGradient(0, SKATE_GROUND_Y, 0, 900);
  trackGrad.addColorStop(0, "#1E293B");
  trackGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = trackGrad;
  ctx.fillRect(0, SKATE_GROUND_Y, 750, 900 - SKATE_GROUND_Y);

  // Neon rail horizon glow
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, SKATE_GROUND_Y);
  ctx.lineTo(750, SKATE_GROUND_Y);
  ctx.stroke();

  // Moving track dashes
  const dashOffset = state.scrollX % 96;
  ctx.fillStyle = skin.themePrimary;
  for (let x = -dashOffset; x < 820; x += 96) {
    ctx.fillRect(x, SKATE_GROUND_Y + 26, 48, 8);
  }

  // Obstacles & cans
  for (const obs of state.obstacles) drawObstacle(ctx, obs, skin);
  for (const can of state.cans) drawLightningCan(ctx, can, skin);

  // Skater
  drawSkater(ctx, state, skin, img);

  // Sparks
  for (const sp of state.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.timer / sp.maxTimer);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating popups
  for (const p of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 185, 220, 380, 68, 22);
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 255);
  }

  // Bottom control hint
  ctx.fillStyle = "rgba(241, 245, 249, 0.72)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("轻触屏幕 / 空格起跳 · 空中再按触发二段翻板", 375, 842);

  ctx.restore();
}
