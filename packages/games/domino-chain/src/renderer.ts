import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { DominoChainSkinConfig } from "./manifest.js";
import {
  LAUNCHER_X,
  type DominoChainSimulation,
  type DominoPiece,
} from "./simulation.js";

function drawDominoPiece(
  ctx: CanvasRenderingContext2D,
  piece: DominoPiece,
  skin: DominoChainSkinConfig,
  propImg?: AssetImageLike,
): void {
  ctx.save();
  ctx.translate(piece.x, piece.y);
  ctx.rotate(piece.angle);

  const hw = piece.width / 2;
  const hh = piece.height / 2;

  if (piece.kind === "prize") {
    drawRoundedRectPath(ctx, -hw, -hh, piece.width, piece.height, 8);
    const pGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
    pGrad.addColorStop(0, "#FEF9C3");
    pGrad.addColorStop(0.5, skin.accentColor);
    pGrad.addColorStop(1, "#B45309");
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    ctx.fillStyle = "#78350F";
    ctx.font = "900 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("奖", 0, 1);
    ctx.restore();
    return;
  }

  if (isDrawableImage(propImg)) {
    ctx.drawImage(propImg, -hw - 4, -hh - 2, piece.width + 8, piece.height + 4);
    if (piece.toppled) {
      drawRoundedRectPath(ctx, -hw, -hh, piece.width, piece.height, 4);
      ctx.fillStyle = "rgba(250, 204, 21, 0.25)";
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  drawRoundedRectPath(ctx, -hw, -hh, piece.width, piece.height, 4);
  ctx.fillStyle = piece.toppled ? skin.accentColor : "#FFFBEB";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = piece.toppled ? "#FFFFFF" : piece.color;
  ctx.stroke();

  // Center divider line & pips
  ctx.beginPath();
  ctx.moveTo(-hw + 3, 0);
  ctx.lineTo(hw - 3, 0);
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = skin.themePrimary;
  ctx.beginPath();
  ctx.arc(0, -hh * 0.48, 2.5, 0, Math.PI * 2);
  ctx.arc(0, hh * 0.48, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function renderDominoChain(
  ctx: CanvasRenderingContext2D,
  sim: DominoChainSimulation,
  skin: DominoChainSkinConfig,
  propImg?: AssetImageLike,
  bgImg?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  drawBackdrop(ctx, {
    width: 750,
    height: 900,
    topColor: skin.themeBgTop,
    bottomColor: skin.themeBgBottom,
    bgImage: isDrawableImage(bgImg) ? bgImg : undefined,
    overlayColor: "rgba(14, 7, 20, 0.34)",
  });

  ctx.save();

  // Stage header pill
  drawRoundedRectPath(ctx, 215, 56, 320, 38, 19);
  ctx.fillStyle = "rgba(14, 7, 20, 0.82)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();
  ctx.fillStyle = "#FFF1F2";
  ctx.font = "800 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`第 ${sim.wave} 关 · ${sim.stageName}`, 375, 75);

  // Render platforms & sloped ramps
  for (const plat of sim.platforms) {
    ctx.save();
    ctx.translate(plat.x, plat.y);
    ctx.rotate(plat.angle);

    drawRoundedRectPath(
      ctx,
      -plat.width / 2,
      -plat.height / 2,
      plat.width,
      plat.height,
      8,
    );
    const platGrad = ctx.createLinearGradient(0, -plat.height / 2, 0, plat.height / 2);
    platGrad.addColorStop(0, "#475569");
    platGrad.addColorStop(0.5, "#1E293B");
    platGrad.addColorStop(1, "#0F172A");
    ctx.fillStyle = platGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();

    // Top highlight rail
    ctx.beginPath();
    ctx.moveTo(-plat.width / 2 + 8, -plat.height / 2 + 2);
    ctx.lineTo(plat.width / 2 - 8, -plat.height / 2 + 2);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Launcher pedestal & elastic aim trajectory
  ctx.beginPath();
  ctx.arc(LAUNCHER_X, sim.launchY, 28, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(14, 7, 20, 0.72)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = sim.strikeCooldown > 0 ? "rgba(255,255,255,0.28)" : skin.accentColor;
  ctx.stroke();

  if (sim.aiming) {
    // Draw pull line
    ctx.beginPath();
    ctx.moveTo(LAUNCHER_X, sim.launchY);
    ctx.lineTo(sim.pullX, sim.pullY);
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Dotted parabolic arc preview
    ctx.fillStyle = skin.accentColor;
    for (let i = 1; i <= 9; i += 1) {
      const t = i * 0.055;
      const px = LAUNCHER_X + sim.aimVx * t;
      const py = sim.launchY + sim.aimVy * t + 0.5 * 1000 * t * t;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.5, 6 - i * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ready striker preview orb
  if (sim.strikeCooldown <= 0) {
    const ox = sim.aiming ? sim.pullX : LAUNCHER_X;
    const oy = sim.aiming ? sim.pullY : sim.launchY;
    const orbGrad = ctx.createRadialGradient(ox - 5, oy - 5, 3, ox, oy, 18);
    orbGrad.addColorStop(0, "#FFFFFF");
    orbGrad.addColorStop(0.5, skin.themePrimary);
    orbGrad.addColorStop(1, "#881337");
    ctx.beginPath();
    ctx.arc(ox, oy, 18, 0, Math.PI * 2);
    ctx.fillStyle = orbGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
  }

  // Render domino tiles & golden prize blocks
  for (const piece of sim.pieces) {
    if (piece.y > 960) continue;
    drawDominoPiece(ctx, piece, skin, propImg);
  }

  // Render active flying striker balls
  for (const ball of sim.strikers) {
    const bGrad = ctx.createRadialGradient(
      ball.x - 5,
      ball.y - 5,
      3,
      ball.x,
      ball.y,
      ball.radius,
    );
    bGrad.addColorStop(0, "#FEF9C3");
    bGrad.addColorStop(0.45, skin.themePrimary);
    bGrad.addColorStop(1, "#4C0519");
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
  }

  particles?.render(ctx);

  // Floating score popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 25px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(14, 7, 20, 0.92)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Wave clear banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 165, 210, 420, 74, 24);
    ctx.fillStyle = "rgba(14, 7, 20, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 247);
  }

  // Footer guidance
  ctx.fillStyle = "rgba(255, 241, 242, 0.82)";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("轻点屏幕/空格精准发射 · 拖拽可微调角度推倒金砖", 375, 854);

  ctx.restore();
}
