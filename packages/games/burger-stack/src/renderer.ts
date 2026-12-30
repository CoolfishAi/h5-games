import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { BurgerStackSkinConfig } from "./manifest.js";
import type { BurgerIngredientKind, BurgerStackState, FallingItemKind } from "./simulation.js";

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

function drawIngredient(
  ctx: CanvasRenderingContext2D,
  kind: FallingItemKind,
  x: number,
  y: number,
  width: number,
  rotation = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const hw = width / 2;

  if (kind === "patty") {
    drawRoundedRect(ctx, -hw, -13, width, 26, 12);
    ctx.fillStyle = "#5C260F";
    ctx.fill();
    ctx.strokeStyle = "#2E1005";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = "#8C3B19";
    ctx.lineWidth = 4;
    for (let gx = -hw + 22; gx <= hw - 22; gx += 26) {
      ctx.beginPath();
      ctx.moveTo(gx - 6, -7);
      ctx.lineTo(gx + 6, 7);
      ctx.stroke();
    }
  } else if (kind === "cheese") {
    ctx.beginPath();
    ctx.moveTo(-hw - 4, -8);
    ctx.lineTo(hw + 4, -8);
    ctx.lineTo(hw - 4, 8);
    ctx.lineTo(22, 4);
    ctx.lineTo(8, 16);
    ctx.lineTo(-10, 4);
    ctx.lineTo(-hw + 4, 9);
    ctx.closePath();
    ctx.fillStyle = "#FACC15";
    ctx.fill();
    ctx.strokeStyle = "#CA8A04";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (kind === "lettuce") {
    ctx.beginPath();
    const waves = 6;
    for (let i = 0; i <= waves; i += 1) {
      const px = -hw - 6 + ((width + 12) * i) / waves;
      const py = i % 2 === 0 ? -9 : 7;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.quadraticCurveTo(px - 10, py - 10, px, py);
    }
    ctx.lineTo(hw + 4, 10);
    ctx.lineTo(-hw - 4, 10);
    ctx.closePath();
    ctx.fillStyle = "#22C55E";
    ctx.fill();
    ctx.strokeStyle = "#15803D";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (kind === "tomato") {
    drawRoundedRect(ctx, -hw + 6, -10, width - 12, 20, 9);
    ctx.fillStyle = "#EF4444";
    ctx.fill();
    ctx.strokeStyle = "#B91C1C";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = "#FCA5A5";
    for (let sx = -hw + 26; sx <= hw - 26; sx += 24) {
      ctx.beginPath();
      ctx.ellipse(sx, 0, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === "bun") {
    ctx.beginPath();
    ctx.moveTo(-hw, 10);
    ctx.quadraticCurveTo(-hw, -26, 0, -26);
    ctx.quadraticCurveTo(hw, -26, hw, 10);
    ctx.closePath();
    ctx.fillStyle = "#F59E0B";
    ctx.fill();
    ctx.strokeStyle = "#B45309";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#FEF3C7";
    const seeds: readonly [number, number][] = [
      [-32, -8],
      [-14, -15],
      [6, -16],
      [26, -10],
      [-4, -5],
      [18, -2],
    ];
    for (const [sx, sy] of seeds) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.5, 2.2, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Burnt coal hazard
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-24, -6);
    ctx.lineTo(-14, -22);
    ctx.lineTo(10, -24);
    ctx.lineTo(25, -8);
    ctx.lineTo(20, 18);
    ctx.lineTo(-8, 22);
    ctx.lineTo(-24, 12);
    ctx.closePath();
    ctx.fillStyle = "#1E293B";
    ctx.fill();
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = "#F97316";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(2, 2);
    ctx.lineTo(12, -6);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBurgerStackLayers(
  ctx: CanvasRenderingContext2D,
  layers: readonly BurgerIngredientKind[],
  baseX: number,
  baseY: number,
  swayOffset: number,
  topBun: boolean,
): void {
  // Bottom bun
  drawRoundedRect(ctx, baseX - 66, baseY - 22, 132, 22, 10);
  ctx.fillStyle = "#D97706";
  ctx.fill();
  ctx.strokeStyle = "#92400E";
  ctx.lineWidth = 3;
  ctx.stroke();

  layers.forEach((layer, idx) => {
    const sway = swayOffset * (idx + 1) * 0.14;
    const ly = baseY - 30 - idx * 24;
    drawIngredient(ctx, layer, baseX + sway, ly, 130, sway * 0.004);
  });

  if (topBun) {
    const sway = swayOffset * (layers.length + 1) * 0.14;
    drawIngredient(ctx, "bun", baseX + sway, baseY - 34 - layers.length * 24, 134, 0);
  }
}

export function renderBurgerStack(
  ctx: CanvasRenderingContext2D,
  state: BurgerStackState,
  skin: BurgerStackSkinConfig,
  burgerImg?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  ctx.save();
  if (state.shakeTimer > 0) {
    const mag = state.shakeTimer * 26;
    ctx.translate(
      Math.sin(state.elapsedSec * 70) * mag,
      Math.cos(state.elapsedSec * 60) * mag * 0.6,
    );
  }

  // Subtle translucent diner stage panel
  drawRoundedRect(ctx, 28, 22, 694, 856, 30);
  ctx.fillStyle = "rgba(24, 10, 4, 0.44)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Top order progress bar
  drawRoundedRect(ctx, 56, 40, 638, 74, 22);
  ctx.fillStyle = "rgba(36, 12, 4, 0.78)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (burgerImg) {
    ctx.drawImage(burgerImg as CanvasImageSource, 74, 49, 56, 56);
  } else {
    drawIngredient(ctx, "bun", 102, 78, 46, 0);
  }

  ctx.fillStyle = "#FFFBEB";
  ctx.font = "800 24px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`巨无霸已出餐 ${state.burgersServed} 份`, 144, 72);

  ctx.fillStyle = "rgba(254, 243, 199, 0.8)";
  ctx.font = "600 18px sans-serif";
  ctx.fillText("叠满 5 层食材自动出餐 +35 分", 144, 100);

  // 5-layer progress dots
  for (let i = 0; i < 5; i += 1) {
    const cx = 532 + i * 32;
    const filled = i < state.stack.length;
    ctx.beginPath();
    ctx.arc(cx, 77, 10, 0, Math.PI * 2);
    ctx.fillStyle = filled ? skin.accentColor : "rgba(255, 255, 255, 0.16)";
    ctx.fill();
    ctx.strokeStyle = filled ? skin.themePrimary : "rgba(255, 255, 255, 0.3)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Counter surface at bottom
  drawRoundedRect(ctx, 42, 796, 666, 68, 20);
  ctx.fillStyle = "rgba(124, 45, 18, 0.72)";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Falling items
  for (const item of state.items) {
    drawIngredient(ctx, item.kind, item.x, item.y, item.kind === "coal" ? 64 : 118, item.rotation);
  }

  // Served Mega Burger flyout animation
  if (state.servedFlyout) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - state.servedFlyout.timer / state.servedFlyout.duration);
    if (burgerImg) {
      ctx.drawImage(
        burgerImg as CanvasImageSource,
        state.servedFlyout.x - 68,
        state.servedFlyout.y - 120,
        136,
        136,
      );
    } else {
      drawBurgerStackLayers(
        ctx,
        state.servedFlyout.layers,
        state.servedFlyout.x,
        state.servedFlyout.y,
        0,
        true,
      );
    }
    ctx.restore();
  }

  // Plate & stacked burger layers
  const sway = Math.max(-18, Math.min(18, -state.plateVelX * 0.45)) + Math.sin(state.wobblePhase) * 1.5;
  drawBurgerStackLayers(ctx, state.stack, state.plateX, state.plateY - 6, sway, false);

  // Ceramic diner plate
  ctx.beginPath();
  ctx.ellipse(state.plateX, state.plateY + 4, state.plateWidth * 0.56, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFBEB";
  ctx.fill();
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(state.plateX, state.plateY + 2, state.plateWidth * 0.38, 9, 0, 0, Math.PI * 2);
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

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

  // Floating popups
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.fillStyle = pop.color;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Celebratory / warning banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRect(ctx, 175, 360, 400, 74, 24);
    ctx.fillStyle = "rgba(36, 12, 4, 0.88)";
    ctx.fill();
    ctx.strokeStyle = state.bannerColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.bannerColor;
    ctx.font = "900 32px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.bannerText, 375, 408);
  }

  ctx.restore();
}
