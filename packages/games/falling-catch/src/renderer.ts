import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { FallingCatchSkinConfig } from "./manifest.js";
import type { FallingItem, SimulationState } from "./simulation.js";

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  ageSec: number;
  maxAgeSec: number;
}

export function createBlankScorePopup(): ScorePopup {
  return {
    x: 0,
    y: 0,
    text: "",
    color: "#FFE066",
    ageSec: 0,
    maxAgeSec: 0.72,
  };
}

export function resetScorePopup(popup: ScorePopup): void {
  popup.x = 0;
  popup.y = 0;
  popup.text = "";
  popup.color = "#FFE066";
  popup.ageSec = 0;
  popup.maxAgeSec = 0.72;
}

interface AmbientSparkle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly phase: number;
  readonly speed: number;
}

const AMBIENT_SPARKLES: readonly AmbientSparkle[] = Array.from(
  { length: 28 },
  (_, index) => ({
    x: ((index * 137.5) % 710) + 20,
    y: ((index * 193.7) % 940) + 30,
    radius: 2 + (index % 4) * 1.4,
    phase: index * 0.7,
    speed: 0.9 + (index % 5) * 0.35,
  }),
);

function isDrawableImage(
  image: AssetImageLike | undefined,
): image is HTMLImageElement {
  return (
    typeof HTMLImageElement !== "undefined" &&
    image instanceof HTMLImageElement &&
    image.complete &&
    image.naturalWidth > 0 &&
    image.naturalHeight > 0
  );
}

export interface ContainRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function computeContainRect(
  srcWidth: number,
  srcHeight: number,
  boxWidth: number,
  boxHeight: number,
): ContainRect {
  if (srcWidth <= 0 || srcHeight <= 0 || boxWidth <= 0 || boxHeight <= 0) {
    return { x: -boxWidth / 2, y: -boxHeight / 2, width: boxWidth, height: boxHeight };
  }
  const scale = Math.min(boxWidth / srcWidth, boxHeight / srcHeight);
  const width = srcWidth * scale;
  const height = srcHeight * scale;
  return {
    x: -width / 2,
    y: -height / 2,
    width,
    height,
  };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  targetWidth: number,
  targetHeight: number,
): void {
  const imgW = image.naturalWidth;
  const imgH = image.naturalHeight;
  if (imgW <= 0 || imgH <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return;
  }
  const scale = Math.max(targetWidth / imgW, targetHeight / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const drawX = (targetWidth - drawW) / 2;
  const drawY = (targetHeight - drawH) / 2;
  ctx.drawImage(image, drawX, drawY, drawW, drawH);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawGoodItemVector(
  ctx: CanvasRenderingContext2D,
  item: FallingItem,
  skin: FallingCatchSkinConfig,
): void {
  const halfW = item.width / 2;
  const halfH = item.height / 2;

  ctx.shadowColor = "rgba(0, 0, 0, 0.32)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;

  // Main festive envelope / gift body
  drawRoundedRectPath(ctx, -halfW, -halfH, item.width, item.height, 14);
  const bodyGrad = ctx.createLinearGradient(-halfW, -halfH, halfW, halfH);
  bodyGrad.addColorStop(0, skin.themePrimary);
  bodyGrad.addColorStop(1, "#7F1D1D");
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FFD166";
  ctx.stroke();

  ctx.shadowColor = "transparent";

  // Golden top flap arc
  ctx.beginPath();
  ctx.moveTo(-halfW + 4, -halfH + 18);
  ctx.quadraticCurveTo(0, -halfH + 42, halfW - 4, -halfH + 18);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FFE599";
  ctx.stroke();

  // Center gold emblem coin
  ctx.beginPath();
  ctx.arc(0, 6, 22, 0, Math.PI * 2);
  ctx.fillStyle = "#FFD166";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#FFF8DC";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#7F1D1D";
  const fontSize = [...skin.goodItemLabel].length > 1 ? 15 : 22;
  ctx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(skin.goodItemLabel, 0, 7);
}

function drawBonusItemVector(
  ctx: CanvasRenderingContext2D,
  item: FallingItem,
  skin: FallingCatchSkinConfig,
  clockSec: number,
): void {
  const pulse = 1 + Math.sin(clockSec * 9 + item.id) * 0.08;
  const radius = Math.min(item.width, item.height) * 0.46;

  // Radiant golden halo
  const halo = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius * 1.45);
  halo.addColorStop(0, "rgba(255, 224, 102, 0.72)");
  halo.addColorStop(1, "rgba(255, 224, 102, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.45 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Scalloped golden medallion
  ctx.save();
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  const spikes = 12;
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? radius : radius * 0.84;
    const theta = (i * Math.PI) / spikes;
    const sx = Math.cos(theta) * r;
    const sy = Math.sin(theta) * r;
    if (i === 0) {
      ctx.moveTo(sx, sy);
    } else {
      ctx.lineTo(sx, sy);
    }
  }
  ctx.closePath();

  const goldGrad = ctx.createRadialGradient(-8, -10, 4, 0, 0, radius);
  goldGrad.addColorStop(0, "#FFFBEB");
  goldGrad.addColorStop(0.45, "#FFD166");
  goldGrad.addColorStop(1, "#D97706");
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#FFF8DC";
  ctx.stroke();

  // Label
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#78350F";
  const fontSize = [...skin.bonusItemLabel].length > 2 ? 15 : 20;
  ctx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(skin.bonusItemLabel, 0, 1);
  ctx.restore();
}

function drawHazardItemVector(
  ctx: CanvasRenderingContext2D,
  item: FallingItem,
  skin: FallingCatchSkinConfig,
  clockSec: number,
): void {
  const radius = Math.min(item.width, item.height) * 0.42;

  // Warning ring glow
  const ringAlpha = 0.35 + 0.25 * Math.sin(clockSec * 12 + item.id);
  ctx.beginPath();
  ctx.arc(0, 0, radius + 9, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(239, 68, 68, ${ringAlpha.toFixed(2)})`;
  ctx.fill();

  // Fuse stem & spark
  ctx.beginPath();
  ctx.moveTo(4, -radius + 2);
  ctx.quadraticCurveTo(16, -radius - 16, 24, -radius - 8);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#D4D4D8";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(25, -radius - 8, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#FB923C";
  ctx.fill();

  // Dark charcoal bomb orb
  const orbGrad = ctx.createRadialGradient(-10, -10, 4, 0, 0, radius);
  orbGrad.addColorStop(0, "#52525B");
  orbGrad.addColorStop(0.65, "#18181B");
  orbGrad.addColorStop(1, "#09090B");
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = orbGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#EF4444";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FCA5A5";
  const fontSize = [...skin.hazardItemLabel].length > 1 ? 16 : 22;
  ctx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(skin.hazardItemLabel, 0, 2);
}

function drawCatcher(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  skin: FallingCatchSkinConfig,
  bounceScale: number,
  catcherImg: AssetImageLike | undefined,
): void {
  const { catcherWidth, catcherHeight, catcherY } = state.config;
  const cx = state.catcherX;

  ctx.save();
  ctx.translate(cx, catcherY);
  ctx.scale(bounceScale, 2 - bounceScale);

  // Soft stage shadow beneath catcher
  ctx.beginPath();
  ctx.ellipse(0, catcherHeight * 0.55, catcherWidth * 0.48, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fill();

  if (isDrawableImage(catcherImg)) {
    const fitted = computeContainRect(
      catcherImg.naturalWidth,
      catcherImg.naturalHeight,
      catcherWidth * 1.18,
      catcherHeight * 2.05,
    );
    ctx.drawImage(
      catcherImg,
      fitted.x,
      fitted.y - 6,
      fitted.width,
      fitted.height,
    );
    ctx.restore();
    return;
  }

  // Stylized gilded festive bowl / treasure tray
  const halfW = catcherWidth / 2;
  const halfH = catcherHeight / 2;

  ctx.beginPath();
  ctx.moveTo(-halfW, -halfH + 10);
  ctx.lineTo(halfW, -halfH + 10);
  ctx.quadraticCurveTo(halfW - 10, halfH + 6, halfW * 0.64, halfH);
  ctx.lineTo(-halfW * 0.64, halfH);
  ctx.quadraticCurveTo(-halfW + 10, halfH + 6, -halfW, -halfH + 10);
  ctx.closePath();

  const bowlGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
  bowlGrad.addColorStop(0, skin.themePrimary);
  bowlGrad.addColorStop(1, "#450A0A");
  ctx.fillStyle = bowlGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#FFD166";
  ctx.stroke();

  // Golden upper lip rim
  drawRoundedRectPath(ctx, -halfW - 6, -halfH + 2, catcherWidth + 12, 20, 10);
  const rimGrad = ctx.createLinearGradient(0, -halfH, 0, -halfH + 22);
  rimGrad.addColorStop(0, "#FFF8DC");
  rimGrad.addColorStop(0.5, "#FFD166");
  rimGrad.addColorStop(1, "#B45309");
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Center nameplate text
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFBEB";
  ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(skin.catcherLabel, 0, 11);

  ctx.restore();
}

export interface RenderFallingCatchParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly state: SimulationState;
  readonly skin: FallingCatchSkinConfig;
  readonly popups: readonly ScorePopup[];
  readonly images: ReadonlyMap<string, AssetImageLike>;
  readonly clockSec: number;
  readonly catcherBounceSec: number;
  readonly flashKind: "none" | "bonus" | "hazard";
  readonly flashAlpha: number;
}

export function renderFallingCatchCanvas(params: RenderFallingCatchParams): void {
  const {
    ctx,
    state,
    skin,
    popups,
    images,
    clockSec,
    catcherBounceSec,
    flashKind,
    flashAlpha,
  } = params;
  const { logicalWidth, logicalHeight } = state.config;

  // Clear full backing canvas (including letterbox strips) and clip to logical playfield
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, logicalWidth, logicalHeight);
  ctx.clip();

  // Sky gradient backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, logicalHeight);
  bgGrad.addColorStop(0, skin.themeBgTop);
  bgGrad.addColorStop(1, skin.themeBgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  const bgImage = images.get("bgImage");
  const hasBgImage = isDrawableImage(bgImage);
  if (hasBgImage) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    drawCoverImage(ctx, bgImage, logicalWidth, logicalHeight);
    ctx.restore();

    // Light top/bottom vignette for HUD and catcher contrast
    const topVignette = ctx.createLinearGradient(0, 0, 0, 180);
    topVignette.addColorStop(0, "rgba(0, 0, 0, 0.22)");
    topVignette.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = topVignette;
    ctx.fillRect(0, 0, logicalWidth, 180);

    const bottomVignette = ctx.createLinearGradient(
      0,
      logicalHeight - 210,
      0,
      logicalHeight,
    );
    bottomVignette.addColorStop(0, "rgba(0, 0, 0, 0)");
    bottomVignette.addColorStop(1, "rgba(0, 0, 0, 0.28)");
    ctx.fillStyle = bottomVignette;
    ctx.fillRect(0, logicalHeight - 210, logicalWidth, 210);
  }

  // Subtle decorative festive moon / glow orb in upper background (fallback only)
  if (!hasBgImage) {
    const moonGrad = ctx.createRadialGradient(
      logicalWidth * 0.78,
      210,
      18,
      logicalWidth * 0.78,
      210,
      170,
    );
    moonGrad.addColorStop(0, "rgba(255, 241, 184, 0.28)");
    moonGrad.addColorStop(0.45, "rgba(255, 209, 102, 0.12)");
    moonGrad.addColorStop(1, "rgba(255, 209, 102, 0)");
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(logicalWidth * 0.78, 210, 170, 0, Math.PI * 2);
    ctx.fill();
  }

  // Twinkling ambient sparkles
  for (const sparkle of AMBIENT_SPARKLES) {
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(clockSec * sparkle.speed + sparkle.phase));
    const y = (sparkle.y + clockSec * 14 * sparkle.speed) % (logicalHeight - 120);
    ctx.beginPath();
    ctx.arc(sparkle.x, y, sparkle.radius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 232, 163, ${twinkle.toFixed(2)})`;
    ctx.fill();
  }

  // Soft stage horizon floor band (fallback only; bgImage uses light bottom vignette)
  if (!hasBgImage) {
    const floorGrad = ctx.createLinearGradient(0, logicalHeight - 170, 0, logicalHeight);
    floorGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
    floorGrad.addColorStop(1, "rgba(0, 0, 0, 0.48)");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, logicalHeight - 170, logicalWidth, 170);
  }

  // Subtle dashed catcher lane guide
  ctx.save();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.16)";
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(40, state.config.catcherY + 42);
  ctx.lineTo(logicalWidth - 40, state.config.catcherY + 42);
  ctx.stroke();
  ctx.restore();

  // Falling items
  for (const item of state.items) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rotation);

    const imageKey =
      item.kind === "good"
        ? "goodItemImage"
        : item.kind === "bonus"
          ? "bonusItemImage"
          : "hazardItemImage";
    const sprite = images.get(imageKey);

    if (isDrawableImage(sprite)) {
      const fitted = computeContainRect(
        sprite.naturalWidth,
        sprite.naturalHeight,
        item.width * 1.24,
        item.height * 1.24,
      );
      ctx.drawImage(sprite, fitted.x, fitted.y, fitted.width, fitted.height);
    } else if (item.kind === "good") {
      drawGoodItemVector(ctx, item, skin);
    } else if (item.kind === "bonus") {
      drawBonusItemVector(ctx, item, skin, clockSec);
    } else {
      drawHazardItemVector(ctx, item, skin, clockSec);
    }

    ctx.restore();
  }

  // Catcher
  const bounceScale =
    catcherBounceSec > 0 ? 1 + Math.sin(catcherBounceSec * Math.PI * 5) * 0.08 : 1;
  drawCatcher(ctx, state, skin, bounceScale, images.get("catcherImage"));

  // Floating score popups
  for (const popup of popups) {
    const t = Math.min(1, popup.ageSec / popup.maxAgeSec);
    const alpha = 1 - t;
    const scale = 0.85 + Math.sin(Math.min(1, t * 2.5) * Math.PI * 0.5) * 0.35;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(popup.x, popup.y - t * 88);
    ctx.scale(scale, scale);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '900 38px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(24, 24, 27, 0.72)";
    ctx.strokeText(popup.text, 0, 0);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, 0, 0);
    ctx.restore();
  }

  // Combo streak pill badge
  if (state.status === "running" && state.combo >= 2) {
    ctx.save();
    const badgeX = logicalWidth - 122;
    const badgeY = 192;
    drawRoundedRectPath(ctx, badgeX - 88, badgeY - 26, 176, 52, 26);
    ctx.fillStyle = "rgba(255, 209, 102, 0.92)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFF8DC";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#7F1D1D";
    ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`${state.combo} 连击!`, badgeX, badgeY + 1);
    ctx.restore();
  }

  // Edge impact flash
  if (flashKind !== "none" && flashAlpha > 0.01) {
    ctx.save();
    ctx.strokeStyle =
      flashKind === "hazard"
        ? `rgba(239, 68, 68, ${flashAlpha.toFixed(2)})`
        : `rgba(255, 215, 102, ${flashAlpha.toFixed(2)})`;
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, logicalWidth - 22, logicalHeight - 22);
    ctx.restore();
  }

  ctx.restore();
}
