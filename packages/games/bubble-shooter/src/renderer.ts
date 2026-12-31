import {
  drawBackdrop,
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { BubbleShooterSkinConfig } from "./manifest.js";
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  BUBBLE_COLORS,
  BUBBLE_RADIUS,
  CEILING_Y,
  FLOOR_Y,
  LAUNCHER_X,
  LAUNCHER_Y,
  cellPos,
  type BubbleShooterState,
} from "./simulation.js";

export type BubbleBackdropMode = "transparent" | "gradient";

export function resolveBubbleBackdropMode(
  skin: BubbleShooterSkinConfig,
): BubbleBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

function drawBubbleOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  angle = 0,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createRadialGradient(
    -radius * 0.28,
    -radius * 0.32,
    radius * 0.1,
    0,
    0,
    radius,
  );
  grad.addColorStop(0, "#FFFFFF");
  grad.addColorStop(0.32, color);
  grad.addColorStop(1, "rgba(15, 23, 42, 0.72)");

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.stroke();

  // Specular bubble highlight
  ctx.beginPath();
  ctx.arc(-radius * 0.3, -radius * 0.32, radius * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
  ctx.fill();

  ctx.restore();
}

function drawBankAimPreview(
  ctx: CanvasRenderingContext2D,
  state: BubbleShooterState,
  skin: BubbleShooterSkinConfig,
): void {
  let x = LAUNCHER_X;
  let y = LAUNCHER_Y;
  let dx = Math.cos(state.aimAngle);
  let dy = Math.sin(state.aimAngle);
  const step = 28;
  const boundLeft = ARENA_LEFT + BUBBLE_RADIUS * 0.9;
  const boundRight = ARENA_RIGHT - BUBBLE_RADIUS * 0.9;

  ctx.save();
  for (let i = 1; i <= 18; i += 1) {
    x += dx * step;
    y += dy * step;
    if (x < boundLeft) {
      x = boundLeft + (boundLeft - x);
      dx = Math.abs(dx);
    } else if (x > boundRight) {
      x = boundRight - (x - boundRight);
      dx = -Math.abs(dx);
    }
    if (y < CEILING_Y + BUBBLE_RADIUS) break;

    ctx.globalAlpha = Math.max(0.16, 0.88 - i * 0.042);
    ctx.fillStyle = i % 2 === 0 ? skin.accentColor : "#FFFFFF";
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2.5, 6 - i * 0.18), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export interface BubbleShooterRenderArgs {
  readonly ctx: CanvasRenderingContext2D;
  readonly state: BubbleShooterState;
  readonly skin: BubbleShooterSkinConfig;
  readonly bgImage?: AssetImageLike;
  readonly particles?: ParticleSystem;
}

export function renderBubbleShooter(
  ctx: CanvasRenderingContext2D,
  state: BubbleShooterState,
  skin: BubbleShooterSkinConfig,
  bgImage?: AssetImageLike,
  particles?: ParticleSystem,
): void {
  ctx.clearRect(0, 0, 750, 900);

  const drawableBg = isDrawableImage(bgImage) ? bgImage : null;
  drawBackdrop(ctx, {
    width: 750,
    height: 900,
    topColor: skin.themeBgTop,
    bottomColor: skin.themeBgBottom,
    bgImage: drawableBg,
    overlayColor: drawableBg ? "rgba(8, 24, 48, 0.45)" : undefined,
  });

  ctx.save();

  // Neon arena frame (physical bank-shot side walls & ceiling)
  const arenaW = ARENA_RIGHT - ARENA_LEFT;
  const arenaH = FLOOR_Y - CEILING_Y;
  drawRoundedRectPath(ctx, ARENA_LEFT, CEILING_Y, arenaW, arenaH, 20);
  ctx.fillStyle = "rgba(8, 24, 48, 0.46)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();

  // Glowing ceiling rail
  drawRoundedRectPath(ctx, ARENA_LEFT - 4, CEILING_Y - 10, arenaW + 8, 14, 7);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  // Bank-shot dotted trajectory preview
  if (!state.shot) {
    drawBankAimPreview(ctx, state, skin);
  }

  // Static grid bubbles
  for (const cell of state.cells) {
    const pos = cellPos(cell.col, cell.row);
    const color = BUBBLE_COLORS[cell.colorIdx] ?? "#FFFFFF";
    drawBubbleOrb(ctx, pos.x, pos.y, BUBBLE_RADIUS - 2, color);
  }

  // Falling detached bubbles driven by Matter.js gravity
  for (const drop of state.falling) {
    const alpha = Math.max(
      0.2,
      Math.min(1, 1 - drop.ageSec / (drop.maxAgeSec * 1.1)),
    );
    const color = BUBBLE_COLORS[drop.colorIdx] ?? "#FFFFFF";
    drawBubbleOrb(ctx, drop.x, drop.y, BUBBLE_RADIUS - 4, color, drop.angle, alpha);
  }

  // Active projectile comet trail & bubble
  if (state.shot) {
    const shotColor = BUBBLE_COLORS[state.shot.colorIdx] ?? "#FFFFFF";
    for (let i = 1; i < state.shot.trail.length; i += 1) {
      const pt = state.shot.trail[i]!;
      const ratio = i / state.shot.trail.length;
      ctx.save();
      ctx.globalAlpha = ratio * 0.42;
      ctx.fillStyle = shotColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (BUBBLE_RADIUS - 6) * ratio * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawBubbleOrb(
      ctx,
      state.shot.x,
      state.shot.y,
      BUBBLE_RADIUS - 2,
      shotColor,
      state.shot.angle,
    );
  }

  // Launcher pedestal & swivel ring
  ctx.save();
  ctx.translate(LAUNCHER_X, LAUNCHER_Y);
  const padGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, 62);
  padGrad.addColorStop(0, "rgba(14, 165, 233, 0.55)");
  padGrad.addColorStop(1, "rgba(14, 165, 233, 0)");
  ctx.fillStyle = padGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(state.aimAngle + Math.PI / 2);
  drawRoundedRectPath(ctx, -14, -56, 28, 34, 8);
  ctx.fillStyle = skin.themePrimary;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();
  ctx.restore();

  // Current loaded bubble
  drawBubbleOrb(
    ctx,
    LAUNCHER_X,
    LAUNCHER_Y,
    BUBBLE_RADIUS - 1,
    BUBBLE_COLORS[state.currentColor] ?? "#FFFFFF",
  );
  ctx.beginPath();
  ctx.arc(LAUNCHER_X, LAUNCHER_Y, BUBBLE_RADIUS + 2, 0, Math.PI * 2);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Next bubble preview
  drawRoundedRectPath(ctx, 444, 796, 74, 58, 16);
  ctx.fillStyle = "rgba(8, 24, 48, 0.72)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = skin.themePrimary;
  ctx.stroke();
  drawBubbleOrb(
    ctx,
    481,
    825,
    20,
    BUBBLE_COLORS[state.nextColor] ?? "#FFFFFF",
  );

  // Particle bursts
  particles?.render(ctx);

  // Floating score popups
  for (const popup of state.popups) {
    const t = popup.ageSec / popup.maxAgeSec;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    drawRoundedRectPath(ctx, popup.x - 92, popup.y - 19, 184, 38, 19);
    ctx.fillStyle = "rgba(8, 24, 48, 0.84)";
    ctx.fill();
    ctx.font = "900 22px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = popup.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(popup.text, popup.x, popup.y);
    ctx.restore();
  }

  // Combo/clear banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 165, 438, 420, 64, 22);
    ctx.fillStyle = "rgba(8, 24, 48, 0.88)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 26px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 470);
  }

  // Bottom controls hint
  ctx.fillStyle = "rgba(224, 242, 254, 0.86)";
  ctx.font = "700 19px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("滑动瞄准松手发射 · 利用侧墙反弹切落悬空泡泡", 375, 880);

  ctx.restore();
}
