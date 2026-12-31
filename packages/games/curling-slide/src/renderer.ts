import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { CurlingSlideSkinConfig } from "./manifest.js";
import {
  BULLSEYE_RADIUS,
  HOUSE_X,
  HOUSE_Y,
  INNER_RING_RADIUS,
  LAUNCH_X,
  LAUNCH_Y,
  OUTER_RING_RADIUS,
  RINK_BOTTOM,
  RINK_LEFT,
  RINK_RIGHT,
  RINK_TOP,
  type CurlingSlideSimulation,
  type CurlingStone,
} from "./simulation.js";

function drawStone(
  ctx: CanvasRenderingContext2D,
  stone: CurlingStone,
  skin: CurlingSlideSkinConfig,
  stoneImg?: AssetImageLike,
): void {
  // Ice shadow
  ctx.beginPath();
  ctx.arc(stone.x + 3, stone.y + 6, stone.radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(7, 23, 38, 0.34)";
  ctx.fill();

  if (isDrawableImage(stoneImg)) {
    ctx.save();
    ctx.translate(stone.x, stone.y);
    ctx.rotate(stone.angle);
    ctx.drawImage(
      stoneImg,
      -stone.radius - 2,
      -stone.radius - 2,
      (stone.radius + 2) * 2,
      (stone.radius + 2) * 2,
    );
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  const grad = ctx.createRadialGradient(-5, -5, 3, 0, 0, stone.radius);
  grad.addColorStop(0, "#E2E8F0");
  grad.addColorStop(0.7, "#64748B");
  grad.addColorStop(1, "#1E293B");
  ctx.beginPath();
  ctx.arc(0, 0, stone.radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle =
    stone.team === "accent" ? skin.accentColor : skin.themePrimary;
  ctx.stroke();

  // Top handle bar
  drawRoundedRectPath(ctx, -10, -4, 20, 8, 4);
  ctx.fillStyle =
    stone.team === "accent" ? skin.accentColor : skin.themePrimary;
  ctx.fill();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function renderCurlingSlide(
  ctx: CanvasRenderingContext2D,
  sim: CurlingSlideSimulation,
  skin: CurlingSlideSkinConfig,
  stoneImg?: AssetImageLike,
  bgImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  drawBackdrop(ctx, {
    width: 750,
    height: 900,
    topColor: skin.themeBgTop,
    bottomColor: skin.themeBgBottom,
    bgImage: isDrawableImage(bgImg) ? bgImg : undefined,
    overlayColor: "rgba(7, 23, 38, 0.28)",
  });

  const rinkW = RINK_RIGHT - RINK_LEFT;
  const rinkH = RINK_BOTTOM - RINK_TOP;

  ctx.save();

  // Ice sheet surface
  drawRoundedRectPath(ctx, RINK_LEFT, RINK_TOP, rinkW, rinkH, 28);
  const iceGrad = ctx.createLinearGradient(0, RINK_TOP, 0, RINK_BOTTOM);
  iceGrad.addColorStop(0, "#E0F2FE");
  iceGrad.addColorStop(0.5, "#F0F9FF");
  iceGrad.addColorStop(1, "#BAE6FD");
  ctx.fillStyle = iceGrad;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Lane markings: center line, tee line, hog line
  ctx.strokeStyle = "rgba(2, 132, 199, 0.26)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(HOUSE_X, RINK_TOP + 16);
  ctx.lineTo(HOUSE_X, RINK_BOTTOM - 16);
  ctx.moveTo(RINK_LEFT + 14, HOUSE_Y);
  ctx.lineTo(RINK_RIGHT - 14, HOUSE_Y);
  ctx.stroke();

  // Hog line
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(RINK_LEFT + 14, 610);
  ctx.lineTo(RINK_RIGHT - 14, 610);
  ctx.stroke();

  // Concentric House Target Rings
  const rings: readonly { readonly r: number; readonly color: string; readonly label: string }[] = [
    { r: OUTER_RING_RADIUS, color: skin.themePrimary, label: "+12" },
    { r: INNER_RING_RADIUS, color: "#FFFFFF", label: "+25" },
    { r: BULLSEYE_RADIUS, color: skin.accentColor, label: "+40" },
  ];
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(HOUSE_X, HOUSE_Y, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.16)";
    ctx.stroke();
  }
  // Inner crisp bullseye dot
  ctx.beginPath();
  ctx.arc(HOUSE_X, HOUSE_Y, 12, 0, Math.PI * 2);
  ctx.fillStyle = "#FEF08A";
  ctx.fill();

  // Ring point hints
  ctx.fillStyle = "#0F172A";
  ctx.font = "800 15px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("+12", HOUSE_X, HOUSE_Y - 112);
  ctx.fillText("+25", HOUSE_X, HOUSE_Y - 60);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText("+40", HOUSE_X, HOUSE_Y + 22);

  // Aim trajectory guide when ready or charging
  if (
    sim.activeStone &&
    (sim.turnState === "ready" || sim.turnState === "charging")
  ) {
    ctx.save();
    ctx.strokeStyle = skin.themePrimary;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(LAUNCH_X, LAUNCH_Y - 24);
    ctx.lineTo(LAUNCH_X + sim.aimOffsetX, HOUSE_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Sweeping broom shimmer ahead of active stone
  if (sim.activeStone && sim.turnState === "sliding" && sim.sweepTimer > 0) {
    const broomY = sim.activeStone.y - 38;
    const sway = Math.sin(sim.elapsedSec * 45) * 26;
    ctx.save();
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(sim.activeStone.x - 36 + sway, broomY);
    ctx.lineTo(sim.activeStone.x + 36 + sway, broomY);
    ctx.stroke();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // Resting & active granite stones
  for (const stone of sim.restingStones) {
    drawStone(ctx, stone, skin, stoneImg);
  }
  if (sim.activeStone) {
    drawStone(ctx, sim.activeStone, skin, stoneImg);
  }

  particles?.render(ctx);

  // Power Meter Bar (bottom of ice sheet)
  if (sim.turnState === "ready" || sim.turnState === "charging") {
    drawRoundedRectPath(ctx, 185, 796, 380, 24, 12);
    ctx.fillStyle = "rgba(7, 23, 38, 0.84)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();

    // Sweet-spot marker around power 0.54
    ctx.fillStyle = "rgba(250, 204, 21, 0.35)";
    ctx.fillRect(189 + 372 * 0.45, 799, 372 * 0.18, 18);

    const fillW = Math.max(12, 372 * sim.chargePower);
    drawRoundedRectPath(ctx, 189, 800, fillW, 16, 8);
    const pGrad = ctx.createLinearGradient(189, 0, 561, 0);
    pGrad.addColorStop(0, skin.themePrimary);
    pGrad.addColorStop(0.55, "#FACC15");
    pGrad.addColorStop(1, skin.accentColor);
    ctx.fillStyle = pGrad;
    ctx.fill();
  } else if (sim.turnState === "sliding") {
    drawRoundedRectPath(ctx, 215, 792, 320, 34, 17);
    ctx.fillStyle =
      sim.sweepTimer > 0 ? skin.accentColor : skin.themePrimary;
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      sim.sweepTimer > 0 ? "✦ 极速刷冰滑行中! ✦" : "连续点击屏幕刷冰滑更远!",
      375,
      809,
    );
  }

  // Score popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(7, 23, 38, 0.88)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 185, 420, 380, 70, 22);
    ctx.fillStyle = "rgba(7, 23, 38, 0.88)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FEF08A";
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 455);
  }

  ctx.fillStyle = "rgba(224, 242, 254, 0.86)";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("按住蓄力拖动瞄准松手推壶 · 滑行时点击刷冰降摩擦", 375, 874);

  ctx.restore();
}
