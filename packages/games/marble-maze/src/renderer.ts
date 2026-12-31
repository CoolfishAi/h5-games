import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { MarbleMazeSkinConfig } from "./manifest.js";
import {
  BOARD_BOTTOM,
  BOARD_LEFT,
  BOARD_RIGHT,
  BOARD_TOP,
  GOAL_RADIUS,
  MARBLE_RADIUS,
  type MarbleMazeSimulation,
} from "./simulation.js";

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rotation: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = rotation + (i * Math.PI) / 5 - Math.PI / 2;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function renderMarbleMaze(
  ctx: CanvasRenderingContext2D,
  sim: MarbleMazeSimulation,
  skin: MarbleMazeSkinConfig,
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
    overlayColor: "rgba(20, 10, 5, 0.32)",
  });

  const boardW = BOARD_RIGHT - BOARD_LEFT;
  const boardH = BOARD_BOTTOM - BOARD_TOP;

  ctx.save();

  // Outer carved walnut frame with brass inlay
  drawRoundedRectPath(ctx, BOARD_LEFT - 20, BOARD_TOP - 20, boardW + 40, boardH + 40, 28);
  const frameGrad = ctx.createLinearGradient(BOARD_LEFT - 20, BOARD_TOP - 20, BOARD_RIGHT + 20, BOARD_BOTTOM + 20);
  frameGrad.addColorStop(0, "#78350F");
  frameGrad.addColorStop(0.5, skin.themeBgTop);
  frameGrad.addColorStop(1, "#1C110A");
  ctx.fillStyle = frameGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Inner labyrinth wooden deck
  drawRoundedRectPath(ctx, BOARD_LEFT, BOARD_TOP, boardW, boardH, 16);
  const deckGrad = ctx.createLinearGradient(BOARD_LEFT, BOARD_TOP, BOARD_RIGHT, BOARD_BOTTOM);
  deckGrad.addColorStop(0, "#5C3317");
  deckGrad.addColorStop(0.5, "#42210B");
  deckGrad.addColorStop(1, "#2A1507");
  ctx.fillStyle = deckGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Subtle wood plank grain lines
  ctx.strokeStyle = "rgba(255, 226, 173, 0.07)";
  ctx.lineWidth = 1.5;
  for (let x = BOARD_LEFT + 44; x < BOARD_RIGHT; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, BOARD_TOP + 8);
    ctx.lineTo(x, BOARD_BOTTOM - 8);
    ctx.stroke();
  }

  // Board stage tag
  drawRoundedRectPath(ctx, 250, 52, 250, 34, 17);
  ctx.fillStyle = "rgba(20, 10, 5, 0.78)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();
  ctx.fillStyle = "#FEF3C7";
  ctx.font = "800 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`第 ${sim.boardsCleared + 1} 盘 · ${sim.boardName}`, 375, 69);

  // Glowing emerald target goal hole
  const pulse = 0.5 + 0.5 * Math.sin(sim.goalPulsePhase);
  ctx.beginPath();
  ctx.arc(sim.goalX, sim.goalY, GOAL_RADIUS + 8 + pulse * 6, 0, Math.PI * 2);
  ctx.strokeStyle = skin.accentColor;
  ctx.globalAlpha = 0.35 + pulse * 0.35;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.globalAlpha = 1;

  const holeGrad = ctx.createRadialGradient(
    sim.goalX,
    sim.goalY,
    4,
    sim.goalX,
    sim.goalY,
    GOAL_RADIUS,
  );
  holeGrad.addColorStop(0, "#020617");
  holeGrad.addColorStop(0.65, "#064E3B");
  holeGrad.addColorStop(1, skin.accentColor);
  ctx.beginPath();
  ctx.arc(sim.goalX, sim.goalY, GOAL_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = holeGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#A7F3D0";
  ctx.stroke();

  ctx.fillStyle = "#ECFDF5";
  ctx.font = "900 15px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("终点", sim.goalX, sim.goalY + 1);

  // Labyrinth interior brass-trimmed wooden walls
  for (const wall of sim.walls) {
    ctx.save();
    ctx.translate(wall.x, wall.y);
    ctx.rotate(wall.angle);

    // Wall drop shadow shifted by tilt
    drawRoundedRectPath(
      ctx,
      -wall.width / 2 + 4,
      -wall.height / 2 + 6,
      wall.width,
      wall.height,
      8,
    );
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.fill();

    drawRoundedRectPath(ctx, -wall.width / 2, -wall.height / 2, wall.width, wall.height, 8);
    const wGrad = ctx.createLinearGradient(0, -wall.height / 2, 0, wall.height / 2);
    wGrad.addColorStop(0, "#F59E0B");
    wGrad.addColorStop(0.45, skin.themePrimary);
    wGrad.addColorStop(1, "#78350F");
    ctx.fillStyle = wGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FEF3C7";
    ctx.stroke();
    ctx.restore();
  }

  // Elastic brass bumper pins
  for (const bumper of sim.bumpers) {
    const lit = bumper.flashTimer > 0;
    ctx.beginPath();
    ctx.arc(bumper.x + 3, bumper.y + 5, bumper.radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.44)";
    ctx.fill();

    if (lit) {
      ctx.beginPath();
      ctx.arc(bumper.x, bumper.y, bumper.radius + 9, 0, Math.PI * 2);
      ctx.strokeStyle = skin.accentColor;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    const bGrad = ctx.createRadialGradient(
      bumper.x - bumper.radius * 0.3,
      bumper.y - bumper.radius * 0.35,
      3,
      bumper.x,
      bumper.y,
      bumper.radius,
    );
    bGrad.addColorStop(0, "#FEF9C3");
    bGrad.addColorStop(0.55, lit ? skin.accentColor : skin.themePrimary);
    bGrad.addColorStop(1, "#78350F");
    ctx.beginPath();
    ctx.arc(bumper.x, bumper.y, bumper.radius, 0, Math.PI * 2);
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#FFFBEB";
    ctx.stroke();
  }

  // Golden stars
  for (const star of sim.stars) {
    if (star.collected) continue;
    const scale = 1 + 0.1 * Math.sin(star.pulsePhase);
    ctx.save();
    drawFivePointStar(
      ctx,
      star.x,
      star.y,
      star.radius * scale,
      star.radius * 0.48 * scale,
      star.pulsePhase * 0.25,
    );
    ctx.fillStyle = "#FACC15";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#FEF9C3";
    ctx.stroke();
    ctx.restore();
  }

  // Glass marble with tilt-offset drop shadow
  const shadowOffX = 4 + sim.tiltX * 5;
  const shadowOffY = 6 + sim.tiltY * 5;
  ctx.beginPath();
  ctx.arc(sim.marbleX + shadowOffX, sim.marbleY + shadowOffY, MARBLE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.fill();

  if (isDrawableImage(propImg)) {
    ctx.save();
    ctx.translate(sim.marbleX, sim.marbleY);
    ctx.rotate(sim.marbleAngle);
    ctx.drawImage(
      propImg,
      -MARBLE_RADIUS * 1.15,
      -MARBLE_RADIUS * 1.15,
      MARBLE_RADIUS * 2.3,
      MARBLE_RADIUS * 2.3,
    );
    ctx.restore();
  } else {
    const mGrad = ctx.createRadialGradient(
      sim.marbleX - 6,
      sim.marbleY - 7,
      3,
      sim.marbleX,
      sim.marbleY,
      MARBLE_RADIUS,
    );
    mGrad.addColorStop(0, "#FFFFFF");
    mGrad.addColorStop(0.4, skin.accentColor);
    mGrad.addColorStop(1, "#065F46");
    ctx.beginPath();
    ctx.arc(sim.marbleX, sim.marbleY, MARBLE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = mGrad;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#ECFDF5";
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
    ctx.strokeStyle = "rgba(20, 10, 5, 0.9)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Board clear banner
  if (sim.bannerTimer > 0 && sim.bannerText) {
    drawRoundedRectPath(ctx, 170, 412, 410, 74, 24);
    ctx.fillStyle = "rgba(20, 10, 5, 0.9)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sim.bannerText, 375, 449);
  }

  // Gravity tilt compass bubble bar at bottom
  const gaugeX = 122;
  const gaugeY = 852;
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, 26, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(20, 10, 5, 0.85)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(gaugeX + sim.tiltX * 14, gaugeY + sim.tiltY * 14, 8, 0, Math.PI * 2);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  ctx.fillStyle = "rgba(254, 243, 199, 0.84)";
  ctx.font = "700 18px sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("拖拽或点击倾斜木台 · 方向键控球吃星进洞", 162, 852);

  ctx.restore();
}
