import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { CoinPusherSkinConfig } from "./manifest.js";
import {
  GUTTER_START_Y,
  PUSHER_HEIGHT,
  TRAY_LEFT,
  TRAY_RIGHT,
  TRAY_TOP,
  TRAY_WIN_Y,
  type CoinPusherSimulation,
  type PusherCoin,
} from "./simulation.js";

function drawCoin(
  ctx: CanvasRenderingContext2D,
  coin: PusherCoin,
  skin: CoinPusherSkinConfig,
  coinImg?: AssetImageLike,
): void {
  // Drop shadow
  ctx.beginPath();
  ctx.arc(coin.x + 3, coin.y + 5, coin.radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(3, 7, 18, 0.44)";
  ctx.fill();

  if (coin.kind === "gold" && isDrawableImage(coinImg)) {
    ctx.save();
    ctx.translate(coin.x, coin.y);
    ctx.rotate(coin.angle);
    ctx.drawImage(
      coinImg,
      -coin.radius,
      -coin.radius,
      coin.radius * 2,
      coin.radius * 2,
    );
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(coin.x, coin.y);
  ctx.rotate(coin.angle);

  const grad = ctx.createRadialGradient(
    -coin.radius * 0.3,
    -coin.radius * 0.35,
    coin.radius * 0.15,
    0,
    0,
    coin.radius,
  );
  if (coin.kind === "gift") {
    grad.addColorStop(0, "#FCE7F3");
    grad.addColorStop(0.5, "#EC4899");
    grad.addColorStop(1, "#831843");
  } else if (coin.kind === "star") {
    grad.addColorStop(0, "#FEF9C3");
    grad.addColorStop(0.55, skin.accentColor);
    grad.addColorStop(1, skin.themePrimary);
  } else {
    grad.addColorStop(0, "#FEF3C7");
    grad.addColorStop(0.6, "#F59E0B");
    grad.addColorStop(1, "#92400E");
  }

  ctx.beginPath();
  ctx.arc(0, 0, coin.radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = coin.kind === "gold" ? 2.2 : 3;
  ctx.strokeStyle = coin.kind === "gift" ? "#FDE047" : "#FEF9C3";
  ctx.stroke();

  // Inner embossed ring & symbol
  ctx.beginPath();
  ctx.arc(0, 0, coin.radius * 0.68, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = coin.kind === "gift" ? "#FFFFFF" : "#78350F";
  ctx.font = `900 ${coin.kind === "gold" ? 16 : 18}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    coin.kind === "gift" ? "礼" : coin.kind === "star" ? "★" : "¥",
    0,
    1,
  );
  ctx.restore();
}

export function renderCoinPusher(
  ctx: CanvasRenderingContext2D,
  sim: CoinPusherSimulation,
  skin: CoinPusherSkinConfig,
  coinImg?: AssetImageLike,
  bgImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  drawBackdrop(ctx, {
    width: 750,
    height: 900,
    topColor: skin.themeBgTop,
    bottomColor: skin.themeBgBottom,
    bgImage: isDrawableImage(bgImg) ? bgImg : undefined,
    overlayColor: "rgba(7, 9, 26, 0.34)",
  });

  const trayW = TRAY_RIGHT - TRAY_LEFT;

  ctx.save();
  // Outer neon arcade cabinet bezel
  drawRoundedRectPath(ctx, 64, 86, 622, 742, 34);
  const bezelGrad = ctx.createLinearGradient(64, 86, 686, 828);
  bezelGrad.addColorStop(0, "#1E293B");
  bezelGrad.addColorStop(0.5, "#0F172A");
  bezelGrad.addColorStop(1, "#07091A");
  ctx.fillStyle = bezelGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Main metallic playing tray deck
  drawRoundedRectPath(ctx, TRAY_LEFT, TRAY_TOP, trayW, TRAY_WIN_Y - TRAY_TOP + 10, 18);
  const deckGrad = ctx.createLinearGradient(0, TRAY_TOP, 0, TRAY_WIN_Y);
  deckGrad.addColorStop(0, skin.themeBgTop);
  deckGrad.addColorStop(0.55, "#1E1B4B");
  deckGrad.addColorStop(1, "#312E81");
  ctx.fillStyle = deckGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Subtle metallic grid guide lines on tray
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1.5;
  for (let y = 420; y < TRAY_WIN_Y; y += 56) {
    ctx.beginPath();
    ctx.moveTo(TRAY_LEFT + 12, y);
    ctx.lineTo(TRAY_RIGHT - 12, y);
    ctx.stroke();
  }

  // Side gutter slots (discard chutes)
  for (const gx of [68, TRAY_RIGHT + 4]) {
    drawRoundedRectPath(ctx, gx, GUTTER_START_Y, 32, TRAY_WIN_Y - GUTTER_START_Y + 6, 8);
    ctx.fillStyle = "rgba(2, 6, 23, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(244, 63, 94, 0.45)";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Glowing front payout lip + drop trough
  drawRoundedRectPath(ctx, TRAY_LEFT + 8, TRAY_WIN_Y - 6, trayW - 16, 16, 8);
  const lipGrad = ctx.createLinearGradient(TRAY_LEFT, 0, TRAY_RIGHT, 0);
  lipGrad.addColorStop(0, skin.themePrimary);
  lipGrad.addColorStop(0.5, skin.accentColor);
  lipGrad.addColorStop(1, skin.themePrimary);
  ctx.fillStyle = lipGrad;
  ctx.fill();

  drawRoundedRectPath(ctx, TRAY_LEFT + 20, TRAY_WIN_Y + 14, trayW - 40, 56, 16);
  ctx.fillStyle = "rgba(2, 6, 23, 0.86)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = skin.accentColor;
  ctx.font = "800 20px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("▲ 推落此线即得分 · 星币 +25 · 彩盒 +30 ▲", 375, TRAY_WIN_Y + 42);

  // Oscillating Neon Pusher Bar
  const pusherTop = Math.max(TRAY_TOP + 2, sim.pusherFrontY - PUSHER_HEIGHT);
  const pusherVisH = sim.pusherFrontY - pusherTop;
  drawRoundedRectPath(
    ctx,
    TRAY_LEFT + 6,
    pusherTop,
    trayW - 12,
    pusherVisH,
    14,
  );
  const pushGrad = ctx.createLinearGradient(0, pusherTop, 0, sim.pusherFrontY);
  pushGrad.addColorStop(0, "#334155");
  pushGrad.addColorStop(0.7, skin.themePrimary);
  pushGrad.addColorStop(1, skin.accentColor);
  ctx.fillStyle = pushGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FEF9C3";
  ctx.stroke();

  // Pusher neon chevron stripes
  ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
  for (let cx = TRAY_LEFT + 60; cx <= TRAY_RIGHT - 60; cx += 88) {
    ctx.beginPath();
    ctx.moveTo(cx - 16, sim.pusherFrontY - 26);
    ctx.lineTo(cx, sim.pusherFrontY - 12);
    ctx.lineTo(cx + 16, sim.pusherFrontY - 26);
    ctx.lineTo(cx + 16, sim.pusherFrontY - 18);
    ctx.lineTo(cx, sim.pusherFrontY - 4);
    ctx.lineTo(cx - 16, sim.pusherFrontY - 18);
    ctx.closePath();
    ctx.fill();
  }

  // Top drop rail & movable coin chute indicator
  drawRoundedRectPath(ctx, TRAY_LEFT + 16, 102, trayW - 32, 34, 17);
  ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
  ctx.fill();
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Aim beam guide
  ctx.save();
  ctx.strokeStyle =
    sim.chuteFlashTimer > 0 ? skin.accentColor : "rgba(253, 224, 71, 0.35)";
  ctx.lineWidth = sim.chuteFlashTimer > 0 ? 4 : 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(sim.aimX, 138);
  ctx.lineTo(sim.aimX, sim.pusherFrontY + 40);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Sliding drop nozzle
  drawRoundedRectPath(ctx, sim.aimX - 30, 96, 60, 44, 14);
  ctx.fillStyle = sim.chuteFlashTimer > 0 ? skin.accentColor : skin.themePrimary;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.fillStyle = "#0F172A";
  ctx.font = "900 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("投币", sim.aimX, 118);

  // Render active physics coins
  for (const coin of sim.coins) {
    drawCoin(ctx, coin, skin, coinImg);
  }

  particles?.render(ctx);

  // Score popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(2, 6, 23, 0.88)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Fever banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 185, 424, 380, 72, 24);
    ctx.fillStyle = "rgba(7, 9, 26, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 460);
  }

  // Footer tip
  ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
  ctx.font = "700 19px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("点击屏幕任意列投币 · 左右键移动 / 空格投币", 375, 862);

  ctx.restore();
}
