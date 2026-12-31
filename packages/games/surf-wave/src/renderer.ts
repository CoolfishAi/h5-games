import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { SurfWaveSkinConfig } from "./manifest.js";
import {
  SURFER_X,
  WAVE_TOP_Y,
  type SurfCoral,
  type SurfRamp,
  type SurfShell,
  type SurfWaveState,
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

function drawShell(
  ctx: CanvasRenderingContext2D,
  sh: SurfShell,
  skin: SurfWaveSkinConfig,
): void {
  ctx.save();
  ctx.translate(sh.x, sh.y);

  // Shimmer halo
  const halo = ctx.createRadialGradient(0, 0, 5, 0, 0, 32);
  halo.addColorStop(0, "rgba(253, 224, 71, 0.58)");
  halo.addColorStop(1, "rgba(253, 224, 71, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fill();

  // Golden scallop shell fan
  ctx.beginPath();
  ctx.arc(0, 4, 21, Math.PI * 1.08, Math.PI * 1.92);
  ctx.lineTo(8, 18);
  ctx.lineTo(-8, 18);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, -18, 0, 18);
  grad.addColorStop(0, "#FEF9C3");
  grad.addColorStop(0.6, skin.accentColor);
  grad.addColorStop(1, "#D97706");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  // Shell ribs
  ctx.strokeStyle = "rgba(180, 83, 9, 0.55)";
  ctx.lineWidth = 1.6;
  for (const dx of [-9, 0, 9]) {
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(dx, -11);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRamp(
  ctx: CanvasRenderingContext2D,
  ramp: SurfRamp,
  skin: SurfWaveSkinConfig,
): void {
  ctx.save();
  ctx.translate(ramp.x, ramp.y);
  if (ramp.triggered) ctx.globalAlpha = 0.45;

  // Glow ring under buoy
  const halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 44);
  halo.addColorStop(0, "rgba(253, 224, 71, 0.48)");
  halo.addColorStop(1, "rgba(6, 182, 212, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();

  // Wedge ramp buoy
  ctx.beginPath();
  ctx.moveTo(-34, 16);
  ctx.lineTo(30, -18);
  ctx.lineTo(34, 16);
  ctx.closePath();
  const rampGrad = ctx.createLinearGradient(-34, 16, 30, -18);
  rampGrad.addColorStop(0, skin.themePrimary);
  rampGrad.addColorStop(1, skin.accentColor);
  ctx.fillStyle = rampGrad;
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();

  // Upward chevrons
  ctx.strokeStyle = "#062030";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-6, 8);
  ctx.lineTo(8, 0);
  ctx.lineTo(14, 10);
  ctx.stroke();
  ctx.restore();
}

function drawCoral(ctx: CanvasRenderingContext2D, coral: SurfCoral): void {
  ctx.save();
  ctx.translate(coral.x, coral.y);
  if (coral.hit) ctx.globalAlpha = 0.4;

  // Water foam ring around rock
  ctx.strokeStyle = "rgba(224, 242, 254, 0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 14, 34, 10, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Jagged volcanic reef rock + bright coral tips
  ctx.beginPath();
  ctx.moveTo(-28, 14);
  ctx.lineTo(-18, -16);
  ctx.lineTo(-3, -26);
  ctx.lineTo(14, -18);
  ctx.lineTo(28, 14);
  ctx.closePath();
  ctx.fillStyle = "#334155";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  // Coral branches
  ctx.fillStyle = "#F43F5E";
  ctx.beginPath();
  ctx.arc(-10, -14, 9, 0, Math.PI * 2);
  ctx.arc(4, -20, 10, 0, Math.PI * 2);
  ctx.arc(14, -8, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSurfer(
  ctx: CanvasRenderingContext2D,
  state: SurfWaveState,
  skin: SurfWaveSkinConfig,
  img?: AssetImageLike,
): void {
  const shadowScale = Math.max(0.45, 1 - state.airLift / 160);
  ctx.save();
  ctx.fillStyle = "rgba(6, 32, 48, 0.42)";
  ctx.beginPath();
  ctx.ellipse(SURFER_X, state.surferY + 24, 42 * shadowScale, 11 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  if (state.invulnTimer > 0 && Math.floor(state.invulnTimer * 16) % 2 === 0) {
    ctx.globalAlpha = 0.5;
  }
  ctx.translate(SURFER_X, state.surferY - state.airLift);

  if (state.trickTimer > 0) {
    ctx.rotate(state.trickAngle);
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 1.45);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else {
    const tilt = Math.max(-0.28, Math.min(0.28, state.surferVy / 1200));
    ctx.rotate(tilt);
  }

  if (img) {
    ctx.drawImage(img as CanvasImageSource, -56, -54, 112, 108);
  } else {
    // Surfboard hull
    ctx.beginPath();
    ctx.ellipse(0, 16, 46, 11, -0.06, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    // Stripe
    ctx.strokeStyle = skin.themePrimary;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-34, 18);
    ctx.lineTo(36, 14);
    ctx.stroke();

    // Surfer silhouette
    drawRoundedRectPath(ctx, -14, -22, 28, 34, 12);
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(2, -34, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#FED7AA";
    ctx.fill();
    // Sunglasses
    drawRoundedRectPath(ctx, 2, -39, 13, 7, 3);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
  }
  ctx.restore();
}

export function renderSurfWave(
  ctx: CanvasRenderingContext2D,
  state: SurfWaveState,
  skin: SurfWaveSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = 10 * (state.shakeTimer / 0.34);
    ctx.translate(
      Math.sin(state.elapsedSec * 92) * mag,
      Math.cos(state.elapsedSec * 78) * mag * 0.6,
    );
  }

  // Tropical coastal sky & barrel wave backdrop tinted by skin
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 900);
  skyGrad.addColorStop(0, skin.themeBgTop);
  skyGrad.addColorStop(0.28, skin.themePrimary);
  skyGrad.addColorStop(0.75, "rgba(14, 116, 144, 0.9)");
  skyGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 750, 900);

  // Tropical sun glow
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = skin.accentColor;
  ctx.beginPath();
  ctx.arc(580, 145, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Curling turquoise barrel crest at top of wave
  const crestPhase = state.scrollX * 0.015;
  ctx.beginPath();
  ctx.moveTo(0, WAVE_TOP_Y - 10);
  for (let x = 0; x <= 760; x += 25) {
    const y = WAVE_TOP_Y - 36 + Math.sin(x * 0.02 + crestPhase) * 16;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(750, 780);
  ctx.lineTo(0, 780);
  ctx.closePath();
  const waveGrad = ctx.createLinearGradient(0, WAVE_TOP_Y - 40, 0, 780);
  waveGrad.addColorStop(0, "#67E8F9");
  waveGrad.addColorStop(0.25, skin.themePrimary);
  waveGrad.addColorStop(0.78, skin.themeBgTop);
  waveGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = waveGrad;
  ctx.fill();

  // White foaming crest curls
  ctx.strokeStyle = "rgba(240, 253, 250, 0.88)";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let x = 0; x <= 760; x += 20) {
    const y = WAVE_TOP_Y - 34 + Math.sin(x * 0.02 + crestPhase) * 16;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Scrolling water speed streaks across wave face
  ctx.strokeStyle = "rgba(207, 250, 254, 0.25)";
  ctx.lineWidth = 3;
  const streakOffset = state.scrollX % 180;
  for (let row = 0; row < 4; row += 1) {
    const ry = 335 + row * 105;
    for (let x = -streakOffset; x < 860; x += 180) {
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.quadraticCurveTo(x + 42, ry - 9, x + 84, ry);
      ctx.stroke();
    }
  }

  // Bottom churning sea foam border
  ctx.fillStyle = "rgba(236, 254, 255, 0.22)";
  ctx.fillRect(0, 758, 750, 142);

  // Entities
  for (const coral of state.corals) drawCoral(ctx, coral);
  for (const ramp of state.ramps) drawRamp(ctx, ramp, skin);
  for (const sh of state.shells) drawShell(ctx, sh, skin);

  // Surfer
  drawSurfer(ctx, state, skin, img);

  // Water spray & sparkle particles
  for (const sp of state.sprays) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sp.timer / sp.maxTimer);
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Score popups
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, pop.timer / (pop.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(6, 32, 48, 0.88)";
    ctx.lineWidth = 5;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 175, 195, 400, 68, 22);
    ctx.fillStyle = "rgba(6, 32, 48, 0.84)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 230);
  }

  // Bottom hint
  ctx.fillStyle = "rgba(236, 254, 255, 0.86)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("上下滑动 / 方向键切浪 · 拾取金贝壳冲上浮标跳台", 375, 845);

  ctx.restore();
}
