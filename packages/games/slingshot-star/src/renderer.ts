import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { SlingshotStarSkinConfig } from "./manifest.js";
import {
  GRAVITY_PX_S2,
  GROUND_Y,
  SLING_ANCHOR_X,
  SLING_ANCHOR_Y,
  TOWER_PLATFORM_LEFT,
  TOWER_PLATFORM_RIGHT,
  type SlingshotStarSimulation,
} from "./simulation.js";

function drawStarPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function renderSlingshotStar(
  ctx: CanvasRenderingContext2D,
  sim: SlingshotStarSimulation,
  skin: SlingshotStarSkinConfig,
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
    overlayColor: "rgba(6, 9, 24, 0.34)",
  });

  ctx.save();

  // Subtle cosmic starfield accents
  ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
  for (let i = 0; i < 18; i += 1) {
    const sx = ((i * 137) % 690) + 30;
    const sy = ((i * 89) % 420) + 95;
    const sr = i % 3 === 0 ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wave indicator badge
  drawRoundedRectPath(ctx, 290, 92, 170, 38, 19);
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();
  ctx.fillStyle = "#E0F2FE";
  ctx.font = "800 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`第 ${sim.wave} 波 · 星塔`, 375, 111);

  // Cosmic floor & neon tower deck
  const floorGrad = ctx.createLinearGradient(0, GROUND_Y, 0, 900);
  floorGrad.addColorStop(0, skin.themePrimary);
  floorGrad.addColorStop(0.2, "#1E1B4B");
  floorGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, GROUND_Y, 750, 900 - GROUND_Y);

  // Neon horizon rail
  ctx.strokeStyle = skin.accentColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(750, GROUND_Y);
  ctx.stroke();

  // Tower platform glow pad
  drawRoundedRectPath(
    ctx,
    TOWER_PLATFORM_LEFT,
    GROUND_Y - 6,
    TOWER_PLATFORM_RIGHT - TOWER_PLATFORM_LEFT,
    14,
    7,
  );
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  // Slingshot base pedestal & fork
  const forkLeftX = SLING_ANCHOR_X - 18;
  const forkRightX = SLING_ANCHOR_X + 18;
  const forkY = SLING_ANCHOR_Y;

  if (isDrawableImage(propImg)) {
    ctx.drawImage(propImg, SLING_ANCHOR_X - 66, SLING_ANCHOR_Y - 26, 132, 166);
  } else {
    ctx.strokeStyle = skin.themePrimary;
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(SLING_ANCHOR_X, GROUND_Y);
    ctx.lineTo(SLING_ANCHOR_X, SLING_ANCHOR_Y + 58);
    ctx.lineTo(forkLeftX, forkY);
    ctx.moveTo(SLING_ANCHOR_X, SLING_ANCHOR_Y + 58);
    ctx.lineTo(forkRightX, forkY);
    ctx.stroke();
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Elastic energy band & trajectory preview when ready/aiming
  const orbReady = sim.reloadCooldown <= 0 && sim.phase === "playing";
  const pouchX = sim.aiming ? sim.pullX : SLING_ANCHOR_X;
  const pouchY = sim.aiming ? sim.pullY : SLING_ANCHOR_Y;

  if (orbReady) {
    // Back elastic band
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(forkLeftX, forkY);
    ctx.lineTo(pouchX, pouchY);
    ctx.lineTo(forkRightX, forkY);
    ctx.stroke();

    // Parabolic aim dots
    if (sim.aiming) {
      ctx.fillStyle = skin.accentColor;
      for (let i = 1; i <= 11; i += 1) {
        const t = i * 0.055;
        const px = SLING_ANCHOR_X + sim.launchVx * t;
        const py =
          SLING_ANCHOR_Y + sim.launchVy * t + 0.5 * GRAVITY_PX_S2 * t * t;
        if (py > GROUND_Y || px > 740) break;
        ctx.save();
        ctx.globalAlpha = Math.max(0.18, 1 - i * 0.075);
        ctx.beginPath();
        ctx.arc(px, py, 6 - i * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Loaded plasma orb in slingshot pouch
    const readyGrad = ctx.createRadialGradient(
      pouchX - 5,
      pouchY - 5,
      3,
      pouchX,
      pouchY,
      20,
    );
    readyGrad.addColorStop(0, "#FFFFFF");
    readyGrad.addColorStop(0.45, skin.accentColor);
    readyGrad.addColorStop(1, skin.themePrimary);
    ctx.beginPath();
    ctx.arc(pouchX, pouchY, 19, 0, Math.PI * 2);
    ctx.fillStyle = readyGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
  }

  // Crystal tower blocks
  for (const block of sim.blocks) {
    if (block.broken) continue;
    ctx.save();
    ctx.translate(block.x, block.y);
    ctx.rotate(block.angle);
    drawRoundedRectPath(
      ctx,
      -block.width / 2,
      -block.height / 2,
      block.width,
      block.height,
      6,
    );
    const bGrad = ctx.createLinearGradient(
      -block.width / 2,
      -block.height / 2,
      block.width / 2,
      block.height / 2,
    );
    bGrad.addColorStop(0, "#E0E7FF");
    bGrad.addColorStop(0.35, block.color);
    bGrad.addColorStop(1, "#1E1B4B");
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.restore();
  }

  // Glowing Star Cores
  for (const core of sim.cores) {
    if (core.collected) continue;
    ctx.save();
    ctx.translate(core.x, core.y);
    ctx.rotate(core.angle);
    // Outer aura
    ctx.beginPath();
    ctx.arc(0, 0, core.radius + 7, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(253, 224, 71, 0.25)";
    ctx.fill();
    // Core orb
    const cGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, core.radius);
    cGrad.addColorStop(0, "#FEF9C3");
    cGrad.addColorStop(0.55, "#FACC15");
    cGrad.addColorStop(1, "#EA580C");
    ctx.beginPath();
    ctx.arc(0, 0, core.radius, 0, Math.PI * 2);
    ctx.fillStyle = cGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    // Inner 5-point star
    drawStarPolygon(ctx, 0, 0, 12, 5.5);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();
  }

  // Active flying plasma orbs
  for (const orb of sim.orbs) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.radius + 6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(34, 211, 238, 0.26)";
    ctx.fill();
    const oGrad = ctx.createRadialGradient(
      orb.x - 5,
      orb.y - 5,
      3,
      orb.x,
      orb.y,
      orb.radius,
    );
    oGrad.addColorStop(0, "#FFFFFF");
    oGrad.addColorStop(0.45, skin.accentColor);
    oGrad.addColorStop(1, skin.themePrimary);
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
    ctx.fillStyle = oGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    ctx.restore();
  }

  particles?.render(ctx);

  // Score popups
  for (const p of sim.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(6, 9, 24, 0.88)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Wave clear banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 185, 360, 380, 74, 24);
    ctx.fillStyle = "rgba(6, 9, 24, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = "#FDE047";
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 397);
  }

  // Footer guidance
  ctx.fillStyle = "rgba(226, 232, 240, 0.82)";
  ctx.font = "700 19px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("向左下拉弓蓄力松手发射 · 轻点或空格自动瞄准星核", 375, 842);

  ctx.restore();
}
