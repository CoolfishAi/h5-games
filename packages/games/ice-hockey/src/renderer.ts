import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { IceHockeySkinConfig } from "./manifest.js";
import {
  AI_MALLET_RADIUS,
  GOAL_LEFT,
  GOAL_RIGHT,
  PLAYER_MALLET_RADIUS,
  PUCK_RADIUS,
  RINK_BOTTOM,
  RINK_LEFT,
  RINK_RIGHT,
  RINK_TOP,
  type IceHockeyState,
} from "./simulation.js";

export type IceHockeyBackdropMode = "transparent" | "gradient";

export function resolveIceHockeyBackdropMode(
  skin: IceHockeySkinConfig,
): IceHockeyBackdropMode {
  return skin.bgImage.trim().length > 0 ? "transparent" : "gradient";
}

function drawMallet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rimColor: string,
  coreColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 4, y + 6, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
  ctx.fill();

  const outerGrad = ctx.createRadialGradient(
    x - radius * 0.25,
    y - radius * 0.25,
    radius * 0.1,
    x,
    y,
    radius,
  );
  outerGrad.addColorStop(0, "#FFFFFF");
  outerGrad.addColorStop(0.35, rimColor);
  outerGrad.addColorStop(1, "#0F172A");

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = outerGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = rimColor;
  ctx.stroke();

  // Inner recessed ring
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.stroke();

  // Raised center grip knob
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = coreColor;
  ctx.fill();
  ctx.restore();
}

export function renderIceHockey(
  ctx: CanvasRenderingContext2D,
  state: IceHockeyState,
  skin: IceHockeySkinConfig,
  images?: ReadonlyMap<string, AssetImageLike>,
  particles?: ParticleSystem,
): void {
  const w = 750;
  const h = 900;
  ctx.clearRect(0, 0, w, h);

  const bgImg = images?.get("bgImage");
  if (resolveIceHockeyBackdropMode(skin) === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);
  } else if (isDrawableImage(bgImg)) {
    // Host shell renders bgImage behind transparent canvas
  }

  ctx.save();

  const rinkW = RINK_RIGHT - RINK_LEFT;
  const rinkH = RINK_BOTTOM - RINK_TOP;
  const midY = (RINK_TOP + RINK_BOTTOM) / 2;

  // Ice rink surface
  ctx.save();
  drawRoundedRectPath(ctx, RINK_LEFT, RINK_TOP, rinkW, rinkH, 42);
  const iceGrad = ctx.createLinearGradient(0, RINK_TOP, 0, RINK_BOTTOM);
  iceGrad.addColorStop(0, skin.themeBgTop);
  iceGrad.addColorStop(0.5, "rgba(14, 116, 144, 0.58)");
  iceGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = iceGrad;
  ctx.fill();
  ctx.clip();

  // Subtle ice sheen bands
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.fillRect(RINK_LEFT, RINK_TOP + 120, rinkW, 85);
  ctx.fillRect(RINK_LEFT, RINK_BOTTOM - 205, rinkW, 85);

  // Center red/primary line & face-off circle
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(RINK_LEFT, midY);
  ctx.lineTo(RINK_RIGHT, midY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(375, midY, 82, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(224, 242, 254, 0.55)";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(375, midY, 10, 0, Math.PI * 2);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  // Top & bottom goal creases
  ctx.beginPath();
  ctx.arc(375, RINK_TOP, 115, 0, Math.PI);
  ctx.fillStyle = "rgba(253, 224, 71, 0.12)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(375, RINK_BOTTOM, 115, Math.PI, Math.PI * 2);
  ctx.fillStyle = "rgba(244, 63, 94, 0.12)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FB7185";
  ctx.stroke();

  // 45-degree corner bevel boards
  ctx.fillStyle = skin.themePrimary;
  const corners: readonly {
    readonly x: number;
    readonly y: number;
    readonly angle: number;
  }[] = [
    { x: RINK_LEFT + 14, y: RINK_TOP + 14, angle: -Math.PI / 4 },
    { x: RINK_RIGHT - 14, y: RINK_TOP + 14, angle: Math.PI / 4 },
    { x: RINK_LEFT + 14, y: RINK_BOTTOM - 14, angle: Math.PI / 4 },
    { x: RINK_RIGHT - 14, y: RINK_BOTTOM - 14, angle: -Math.PI / 4 },
  ];
  for (const c of corners) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    drawRoundedRectPath(ctx, -34, -8, 68, 16, 6);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // end rink clip

  // Outer rink neon border
  drawRoundedRectPath(ctx, RINK_LEFT, RINK_TOP, rinkW, rinkH, 42);
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#E0F2FE";
  ctx.stroke();

  // Top goal mouth (scoring zone)
  const goalW = GOAL_RIGHT - GOAL_LEFT;
  drawRoundedRectPath(ctx, GOAL_LEFT, RINK_TOP - 14, goalW, 18, 9);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();

  // Bottom goal mouth (player defense zone)
  drawRoundedRectPath(ctx, GOAL_LEFT, RINK_BOTTOM - 4, goalW, 18, 9);
  ctx.fillStyle = "#F43F5E";
  ctx.fill();

  // Goal posts
  const posts: readonly [number, number][] = [
    [GOAL_LEFT, RINK_TOP],
    [GOAL_RIGHT, RINK_TOP],
    [GOAL_LEFT, RINK_BOTTOM],
    [GOAL_RIGHT, RINK_BOTTOM],
  ];
  for (const [px, py] of posts) {
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.themePrimary;
    ctx.stroke();
  }

  // Impact rings
  for (const ring of state.rings) {
    const t = 1 - ring.timer / ring.maxTimer;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 24 + t * 42, 0, Math.PI * 2);
    ctx.lineWidth = 5 * (1 - t) + 1;
    ctx.strokeStyle = ring.color;
    ctx.stroke();
    ctx.restore();
  }

  // AI & player circular mallets
  drawMallet(ctx, state.aiX, state.aiY, AI_MALLET_RADIUS, "#F43F5E", "#FDA4AF");
  drawMallet(
    ctx,
    state.playerX,
    state.playerY,
    PLAYER_MALLET_RADIUS,
    skin.accentColor,
    skin.themePrimary,
  );

  // Puck
  ctx.save();
  ctx.beginPath();
  ctx.arc(state.puckX + 3, state.puckY + 5, PUCK_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fill();

  ctx.translate(state.puckX, state.puckY);
  ctx.rotate(state.puckAngle);
  const puckGrad = ctx.createRadialGradient(-6, -6, 2, 0, 0, PUCK_RADIUS);
  puckGrad.addColorStop(0, "#FFFFFF");
  puckGrad.addColorStop(0.65, "#E2E8F0");
  puckGrad.addColorStop(1, "#334155");
  ctx.beginPath();
  ctx.arc(0, 0, PUCK_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = puckGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#0F172A";
  ctx.stroke();

  // Puck neon core ring
  ctx.beginPath();
  ctx.arc(0, 0, PUCK_RADIUS * 0.48, 0, Math.PI * 2);
  ctx.strokeStyle = skin.themePrimary;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.lineTo(6, 0);
  ctx.stroke();
  ctx.restore();

  // Particles
  particles?.render(ctx);

  // Concede flash overlay
  if (state.concedeFlashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.28, state.concedeFlashTimer * 0.65);
    drawRoundedRectPath(ctx, RINK_LEFT, RINK_TOP, rinkW, rinkH, 42);
    ctx.fillStyle = "#F43F5E";
    ctx.fill();
    ctx.restore();
  }

  // Popups
  for (const p of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.timer / (p.maxTimer * 0.45)));
    ctx.font = "900 28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(8, 47, 73, 0.88)";
    ctx.lineWidth = 5;
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  // Banner
  if (state.bannerTimer > 0 && state.bannerText) {
    drawRoundedRectPath(ctx, 195, 412, 360, 68, 22);
    ctx.fillStyle = "rgba(8, 47, 73, 0.9)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
    ctx.fillStyle = skin.accentColor;
    ctx.font = "900 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.bannerText, 375, 447);
  }

  ctx.restore();
}
