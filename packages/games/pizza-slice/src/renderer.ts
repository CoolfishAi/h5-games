import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { PizzaSliceSkinConfig } from "./manifest.js";
import {
  getChiliSparkPositions,
  hasAlignedUncutLine,
  type PizzaSliceState,
} from "./simulation.js";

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

function drawProceduralPizza(ctx: CanvasRenderingContext2D, radius: number, skin: PizzaSliceSkinConfig): void {
  // Golden wood-fired crust
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#D97706";
  ctx.fill();
  ctx.strokeStyle = "#92400E";
  ctx.lineWidth = 6;
  ctx.stroke();

  // Tomato sauce base
  ctx.beginPath();
  ctx.arc(0, 0, radius - 22, 0, Math.PI * 2);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();

  // Melted mozzarella cheese layer
  ctx.beginPath();
  ctx.arc(0, 0, radius - 30, 0, Math.PI * 2);
  ctx.fillStyle = "#FDE047";
  ctx.fill();

  // Pepperoni slices
  const pepperonis: readonly [number, number, number][] = [
    [-78, -62, 26],
    [68, -74, 24],
    [98, 22, 26],
    [-92, 48, 25],
    [10, 96, 26],
    [-12, -16, 24],
    [54, 72, 22],
    [-48, -112, 20],
  ];
  for (const [px, py, pr] of pepperonis) {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = "#B91C1C";
    ctx.fill();
    ctx.strokeStyle = "#7F1D1D";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Fresh basil leaves
  const basils: readonly [number, number, number][] = [
    [24, -46, 0.5],
    [-58, 12, -0.6],
    [48, 26, 0.9],
    [-18, 66, -0.3],
  ];
  for (const [bx, by, rot] of basils) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#16A34A";
    ctx.fill();
    ctx.restore();
  }
}

export function renderPizzaSlice(
  ctx: CanvasRenderingContext2D,
  state: PizzaSliceState,
  skin: PizzaSliceSkinConfig,
  pizzaImg?: AssetImageLike,
): void {
  ctx.clearRect(0, 0, 750, 900);

  // Top oven status strip
  drawRoundedRect(ctx, 64, 34, 622, 74, 22);
  ctx.fillStyle = "rgba(36, 9, 5, 0.82)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const remainingCuts = state.cuts.filter((c) => !c.sliced).length;
  ctx.fillStyle = "#FFFBEB";
  ctx.font = "800 24px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`已切出窑烤披萨 ${state.pizzasServed} 份`, 94, 68);
  ctx.fillStyle = "rgba(254, 240, 138, 0.88)";
  ctx.font = "600 18px sans-serif";
  ctx.fillText(`剩余刀口 ${remainingCuts}/${state.cuts.length} · 轻点/划切黄金虚线`, 94, 96);

  // Wooden pizza peel board
  ctx.save();
  ctx.translate(state.centerX, state.centerY);

  // Board handle at bottom
  drawRoundedRect(ctx, -38, state.pizzaRadius + 14, 76, 118, 22);
  ctx.fillStyle = "#78350F";
  ctx.fill();
  ctx.strokeStyle = "#451A03";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, state.pizzaRadius + 96, 12, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(36, 9, 5, 0.85)";
  ctx.fill();

  // Round wooden board
  ctx.beginPath();
  ctx.arc(0, 0, state.pizzaRadius + 34, 0, Math.PI * 2);
  ctx.fillStyle = "#92400E";
  ctx.fill();
  ctx.strokeStyle = "#451A03";
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, state.pizzaRadius + 22, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(254, 243, 199, 0.25)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Rotating hot pizza
  const serveScale = state.serveTimer > 0 ? 1 + (0.42 - state.serveTimer) * 0.28 : 1;
  ctx.save();
  ctx.scale(serveScale, serveScale);
  ctx.rotate(state.pizzaAngle);

  if (pizzaImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, state.pizzaRadius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(
      pizzaImg as CanvasImageSource,
      -state.pizzaRadius,
      -state.pizzaRadius,
      state.pizzaRadius * 2,
      state.pizzaRadius * 2,
    );
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, state.pizzaRadius, 0, Math.PI * 2);
    ctx.strokeStyle = "#D97706";
    ctx.lineWidth = 8;
    ctx.stroke();
  } else {
    drawProceduralPizza(ctx, state.pizzaRadius, skin);
  }

  // Draw dashed uncut & crisp sliced diameter lines
  for (const cut of state.cuts) {
    const dx = Math.cos(cut.angleOffset) * (state.pizzaRadius + 8);
    const dy = Math.sin(cut.angleOffset) * (state.pizzaRadius + 8);
    if (cut.sliced) {
      ctx.strokeStyle = "rgba(36, 9, 5, 0.88)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 251, 235, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
      ctx.stroke();
    } else {
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 6;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Glowing node markers on crust rim
      for (const sign of [-1, 1] as const) {
        ctx.beginPath();
        ctx.arc(dx * sign, dy * sign, 11, 0, Math.PI * 2);
        ctx.fillStyle = skin.accentColor;
        ctx.fill();
        ctx.strokeStyle = "#FFFBEB";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Fixed vertical golden cutter rail markers
  const aligned = hasAlignedUncutLine(state);
  ctx.strokeStyle = aligned ? "#FFFBEB" : "rgba(250, 204, 21, 0.42)";
  ctx.lineWidth = aligned ? 5 : 3;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(0, -state.pizzaRadius - 56);
  ctx.lineTo(0, state.pizzaRadius + 56);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const sign of [-1, 1] as const) {
    const ty = sign * (state.pizzaRadius + 46);
    ctx.beginPath();
    ctx.moveTo(0, ty - sign * 18);
    ctx.lineTo(-14, ty + sign * 8);
    ctx.lineTo(14, ty + sign * 8);
    ctx.closePath();
    ctx.fillStyle = aligned ? skin.accentColor : skin.themePrimary;
    ctx.fill();
    ctx.strokeStyle = "#FFFBEB";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Steel blade slash effects
  for (const sl of state.slashes) {
    const alpha = Math.max(0, sl.life / sl.maxLife);
    const len = state.pizzaRadius + 42;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#FFFBEB";
    ctx.lineWidth = 10 * alpha + 3;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(sl.angle) * len, -Math.sin(sl.angle) * len);
    ctx.lineTo(Math.cos(sl.angle) * len, Math.sin(sl.angle) * len);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  // Orbiting chili hazard sparks
  const sparks = getChiliSparkPositions(state);
  for (const sp of sparks) {
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(239, 68, 68, 0.35)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fillStyle = "#EF4444";
    ctx.fill();
    ctx.strokeStyle = "#FEF08A";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#FFFBEB";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("辣", 0, 6);
    ctx.restore();
  }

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

  // Hazard scorch flash
  if (state.hazardTimer > 0) {
    ctx.fillStyle = `rgba(220, 38, 38, ${(state.hazardTimer * 0.45).toFixed(2)})`;
    ctx.fillRect(0, 0, 750, 900);
  }

  // Bottom quick cue strip
  drawRoundedRect(ctx, 130, 814, 490, 52, 26);
  ctx.fillStyle = "rgba(36, 9, 5, 0.78)";
  ctx.fill();
  ctx.strokeStyle = aligned ? skin.accentColor : "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = aligned ? skin.accentColor : "#FEF3C7";
  ctx.font = "800 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(aligned ? "黄金虚线已对齐 · 立刻轻点或按空格切分！" : "点击/划切虚线，或等虚线对准中轴落刀", 375, 848);

  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRect(ctx, 175, 130, 400, 68, 22);
    ctx.fillStyle = "rgba(36, 9, 5, 0.88)";
    ctx.fill();
    ctx.strokeStyle = state.bannerColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = state.bannerColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.bannerText, 375, 175);
  }
}
