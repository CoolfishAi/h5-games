import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { SkiSlalomSkinConfig } from "./manifest.js";
import {
  SKIER_Y,
  type SkiGate,
  type SkiHazard,
  type SkiSlalomState,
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

function drawGate(
  ctx: CanvasRenderingContext2D,
  gate: SkiGate,
  skin: SkiSlalomSkinConfig,
): void {
  const leftX = gate.x - gate.width / 2;
  const rightX = gate.x + gate.width / 2;
  const color = gate.color === "red" ? skin.accentColor : skin.themePrimary;

  ctx.save();
  if (gate.passed) ctx.globalAlpha = 0.45;

  // Glowing snow pass-through ribbon between poles
  const ribbonGrad = ctx.createLinearGradient(leftX, gate.y, rightX, gate.y);
  ribbonGrad.addColorStop(0, color);
  ribbonGrad.addColorStop(0.5, gate.passed ? "#4ADE80" : "rgba(255, 255, 255, 0.55)");
  ribbonGrad.addColorStop(1, color);
  ctx.fillStyle = ribbonGrad;
  ctx.globalAlpha = gate.passed ? 0.55 : 0.28;
  ctx.fillRect(leftX, gate.y - 8, gate.width, 16);

  ctx.globalAlpha = gate.passed ? 0.5 : 1;
  for (const px of [leftX, rightX]) {
    // Pole shadow
    ctx.fillStyle = "rgba(7, 22, 38, 0.28)";
    ctx.beginPath();
    ctx.ellipse(px + 6, gate.y + 4, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Slalom pole
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px, gate.y + 2);
    ctx.lineTo(px, gate.y - 54);
    ctx.stroke();

    // Glowing pennant flag
    const dir = px === leftX ? 1 : -1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(px, gate.y - 52);
    ctx.lineTo(px + dir * 28, gate.y - 42);
    ctx.lineTo(px, gate.y - 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Top beacon dot
    ctx.fillStyle = "#FEF08A";
    ctx.beginPath();
    ctx.arc(px, gate.y - 55, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHazard(ctx: CanvasRenderingContext2D, hz: SkiHazard): void {
  ctx.save();
  ctx.translate(hz.x, hz.y);
  if (hz.hit) ctx.globalAlpha = 0.4;

  // Ground shadow
  ctx.fillStyle = "rgba(12, 74, 110, 0.34)";
  ctx.beginPath();
  ctx.ellipse(4, 18, hz.radius * 0.95, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hz.kind === "pine") {
    // Trunk
    ctx.fillStyle = "#78350F";
    ctx.fillRect(-6, 6, 12, 16);
    // Layered alpine pine foliage
    const tiers = [
      { y: -42, w: 22, h: 24, c: "#15803D" },
      { y: -24, w: 32, h: 26, c: "#166534" },
      { y: -6, w: 40, h: 26, c: "#14532D" },
    ];
    for (const t of tiers) {
      ctx.beginPath();
      ctx.moveTo(0, t.y);
      ctx.lineTo(-t.w, t.y + t.h);
      ctx.lineTo(t.w, t.y + t.h);
      ctx.closePath();
      ctx.fillStyle = t.c;
      ctx.fill();
      // Snow cap highlight
      ctx.beginPath();
      ctx.moveTo(0, t.y);
      ctx.lineTo(-t.w * 0.48, t.y + t.h * 0.44);
      ctx.lineTo(t.w * 0.48, t.y + t.h * 0.44);
      ctx.closePath();
      ctx.fillStyle = "#E0F2FE";
      ctx.fill();
    }
  } else {
    // Rolling snowball
    const grad = ctx.createRadialGradient(-7, -8, 4, 0, 0, hz.radius);
    grad.addColorStop(0, "#FFFFFF");
    grad.addColorStop(0.68, "#BAE6FD");
    grad.addColorStop(1, "#38BDF8");
    ctx.beginPath();
    ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
  }
  ctx.restore();
}

function drawSkier(
  ctx: CanvasRenderingContext2D,
  state: SkiSlalomState,
  skin: SkiSlalomSkinConfig,
  img?: AssetImageLike,
): void {
  ctx.save();
  if (state.invulnTimer > 0 && Math.floor(state.invulnTimer * 16) % 2 === 0) {
    ctx.globalAlpha = 0.5;
  }
  ctx.translate(state.skierX, SKIER_Y);
  const lean = Math.max(-0.34, Math.min(0.34, state.skierVx / 950));

  // Shadow
  ctx.fillStyle = "rgba(7, 22, 38, 0.34)";
  ctx.beginPath();
  ctx.ellipse(0, 26, 36, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(lean);

  if (img) {
    ctx.drawImage(img as CanvasImageSource, -52, -56, 104, 104);
  } else {
    // Twin carving skis
    drawRoundedRectPath(ctx, -20, -24, 9, 58, 4);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    drawRoundedRectPath(ctx, 11, -24, 9, 58, 4);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();

    // Ski jacket body
    drawRoundedRectPath(ctx, -18, -22, 36, 38, 14);
    ctx.fillStyle = skin.themePrimary;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#F8FAFC";
    ctx.stroke();

    // Helmet & neon goggles
    ctx.beginPath();
    ctx.arc(0, -34, 18, 0, Math.PI * 2);
    ctx.fillStyle = "#F8FAFC";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.themeBgTop;
    ctx.stroke();

    drawRoundedRectPath(ctx, -13, -40, 26, 11, 5);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
  }
  ctx.restore();
}

export function renderSkiSlalom(
  ctx: CanvasRenderingContext2D,
  state: SkiSlalomState,
  skin: SkiSlalomSkinConfig,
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

  // Alpine piste gradient tinted by active skin tokens
  const slopeGrad = ctx.createLinearGradient(0, 0, 0, 900);
  slopeGrad.addColorStop(0, skin.themeBgTop);
  slopeGrad.addColorStop(0.22, "rgba(186, 230, 253, 0.72)");
  slopeGrad.addColorStop(0.75, "rgba(240, 249, 255, 0.86)");
  slopeGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = slopeGrad;
  ctx.fillRect(0, 0, 750, 900);

  // Subtle scrolling piste speed bands & edge markers
  const bandOffset = state.scrollY % 150;
  ctx.fillStyle = "rgba(14, 165, 233, 0.08)";
  for (let y = bandOffset - 150; y < 960; y += 150) {
    ctx.fillRect(46, y, 658, 52);
  }

  // Side safety snow banks
  ctx.fillStyle = "rgba(12, 74, 110, 0.36)";
  ctx.fillRect(0, 0, 42, 900);
  ctx.fillRect(708, 0, 42, 900);
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(42, 0);
  ctx.lineTo(42, 900);
  ctx.moveTo(708, 0);
  ctx.lineTo(708, 900);
  ctx.stroke();

  // Carved twin ski tracks
  if (state.trail.length >= 2) {
    for (const offset of [-14, 14]) {
      for (let i = 1; i < state.trail.length; i += 1) {
        const prev = state.trail[i - 1]!;
        const curr = state.trail[i]!;
        ctx.save();
        ctx.globalAlpha = Math.max(0, curr.alpha * 0.55);
        ctx.strokeStyle = skin.themePrimary;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(prev.x + offset, prev.y);
        ctx.lineTo(curr.x + offset, curr.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Gates & hazards
  for (const gate of state.gates) drawGate(ctx, gate, skin);
  for (const hz of state.hazards) drawHazard(ctx, hz);

  // Skier
  drawSkier(ctx, state, skin, img);

  // Ambient falling snow streaks
  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  for (let i = 0; i < 18; i += 1) {
    const sx = (i * 97 + Math.sin(state.elapsedSec * 1.4 + i) * 28 + 750) % 750;
    const sy = ((i * 113 + state.scrollY * 0.55) % 900 + 900) % 900;
    ctx.beginPath();
    ctx.arc(sx, sy, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  // Snow spray & burst particles
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.timer / p.maxTimer);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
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
    ctx.strokeStyle = "rgba(7, 22, 38, 0.88)";
    ctx.lineWidth = 5;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 165, 215, 420, 68, 22);
    ctx.fillStyle = "rgba(7, 22, 38, 0.84)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 250);
  }

  // Bottom hint
  ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
  ctx.font = "700 20px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("左右滑动 / 方向键操控雪板 · 穿越红蓝旗门夺高分", 375, 848);

  ctx.restore();
}
