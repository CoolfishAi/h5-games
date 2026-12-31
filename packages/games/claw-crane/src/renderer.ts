import {
  drawRoundedRectPath,
  isDrawableImage,
  type AssetImageLike,
  type DrawableImageLike,
  type ParticleSystem,
} from "@h5-games/canvas-kit";
import type { ClawCraneSkinConfig } from "./manifest.js";
import type { ClawCraneState, PlushItem } from "./simulation.js";

export interface ClawScorePopup {
  x: number;
  y: number;
  text: string;
  color: string;
  ageSec: number;
  maxAgeSec: number;
}

export interface ContainRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function resolveClawCraneBackdropMode(
  skin: ClawCraneSkinConfig,
): "transparent" | "gradient" {
  return (skin.bgImage ?? "").trim().length > 0 ? "transparent" : "gradient";
}

export function computeContainRect(
  srcWidth: number,
  srcHeight: number,
  boxWidth: number,
  boxHeight: number,
): ContainRect {
  if (srcWidth <= 0 || srcHeight <= 0 || boxWidth <= 0 || boxHeight <= 0) {
    return {
      x: -boxWidth / 2,
      y: -boxHeight / 2,
      width: boxWidth,
      height: boxHeight,
    };
  }
  const scale = Math.min(boxWidth / srcWidth, boxHeight / srcHeight);
  const width = srcWidth * scale;
  const height = srcHeight * scale;
  return { x: -width / 2, y: -height / 2, width, height };
}

function readImageDimensions(
  image: DrawableImageLike,
): { readonly width: number; readonly height: number } {
  if ("naturalWidth" in image && "naturalHeight" in image) {
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  return { width: image.width, height: image.height };
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  if (typeof ctx.arcTo === "function") {
    drawRoundedRectPath(ctx, x, y, w, h, r);
    return;
  }
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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

function drawPlushVector(
  ctx: CanvasRenderingContext2D,
  plush: PlushItem,
): void {
  const r = plush.radius * 0.84;
  ctx.beginPath();
  ctx.arc(0, 6, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
  ctx.fill();

  const color =
    plush.kind === "koi"
      ? "#F97316"
      : plush.kind === "bear"
        ? "#B45309"
        : "#FACC15";
  const rim = plush.kind === "koi" ? "#FEF08A" : "#FFFBEB";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = rim;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#1E293B";
  ctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(
    plush.kind === "koi" ? "锦鲤" : plush.kind === "bear" ? "萌熊" : "星星",
    0,
    2,
  );
}

function drawPlush(
  ctx: CanvasRenderingContext2D,
  plush: PlushItem,
  images: ReadonlyMap<string, AssetImageLike>,
  clockSec: number,
  bob: boolean,
): void {
  const dy = bob ? Math.sin(clockSec * 2.4 + plush.bobPhase) * 2.5 : 0;
  ctx.save();
  ctx.translate(plush.x, plush.y + dy);

  // Soft pit floor shadow stays horizontal under tilted plushie
  if (bob) {
    ctx.beginPath();
    ctx.ellipse(0, plush.radius * 0.78, plush.radius * 0.72, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(30, 58, 138, 0.24)";
    ctx.fill();
  }

  const key =
    plush.kind === "koi"
      ? "plushKoiImage"
      : plush.kind === "bear"
        ? "plushBearImage"
        : "plushStarImage";
  const sprite = images.get(key);

  ctx.save();
  ctx.rotate(plush.angle ?? 0);
  if (isDrawableImage(sprite)) {
    const dims = readImageDimensions(sprite);
    const fitted = computeContainRect(
      dims.width,
      dims.height,
      plush.radius * 2.25,
      plush.radius * 2.25,
    );
    ctx.drawImage(sprite, fitted.x, fitted.y, fitted.width, fitted.height);
  } else {
    drawPlushVector(ctx, plush);
  }
  ctx.restore();

  // Value pill tag under high-value koi
  if (plush.kind === "koi" && bob) {
    ctx.fillStyle = "rgba(220, 38, 38, 0.9)";
    traceRoundedRect(ctx, -30, plush.radius * 0.56, 60, 22, 11);
    ctx.fill();
    ctx.fillStyle = "#FEF08A";
    ctx.font = '800 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("VIP", 0, plush.radius * 0.56 + 11);
  }

  ctx.restore();
}

function drawClawAssembly(
  ctx: CanvasRenderingContext2D,
  state: ClawCraneState,
  skin: ClawCraneSkinConfig,
  clawImg: AssetImageLike | undefined,
): void {
  const { railY, minX, maxX } = state.config;
  const cx = state.clawX;
  const cy = state.clawY;

  // Horizontal steel gantry rail inside glass cabinet
  ctx.save();
  const railGrad = ctx.createLinearGradient(0, railY - 20, 0, railY - 4);
  railGrad.addColorStop(0, "#E2E8F0");
  railGrad.addColorStop(0.5, "#94A3B8");
  railGrad.addColorStop(1, "#475569");
  ctx.fillStyle = railGrad;
  traceRoundedRect(ctx, minX - 65, railY - 20, maxX - minX + 130, 14, 7);
  ctx.fill();

  // Trolley carriage
  ctx.fillStyle = skin.themePrimary;
  traceRoundedRect(ctx, cx - 34, railY - 26, 68, 28, 10);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = skin.accentColor;
  ctx.stroke();

  // Vertical steel cable
  ctx.beginPath();
  ctx.moveTo(cx, railY + 2);
  ctx.lineTo(cx, cy);
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#CBD5E1";
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#475569";
  ctx.stroke();

  // Subtle vertical aiming guide beam during sweeping
  if (state.status === "running" && state.clawPhase === "sweeping") {
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 54);
    ctx.lineTo(cx, state.config.floorY);
    ctx.stroke();
    ctx.restore();
  }

  // Articulated claw prongs
  ctx.translate(cx, cy);
  if (isDrawableImage(clawImg)) {
    const dims = readImageDimensions(clawImg);
    const fitted = computeContainRect(dims.width, dims.height, 116, 116);
    ctx.drawImage(clawImg, fitted.x, fitted.y + 24, fitted.width, fitted.height);
  } else {
    const spread = 0.22 + state.clawOpenRatio * 0.56;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Left prong
    ctx.save();
    ctx.rotate(spread);
    ctx.beginPath();
    ctx.moveTo(-8, 10);
    ctx.lineTo(-34, 44);
    ctx.lineTo(-14, 72);
    ctx.stroke();
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // Right prong
    ctx.save();
    ctx.rotate(-spread);
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.lineTo(34, 44);
    ctx.lineTo(14, 72);
    ctx.stroke();
    ctx.strokeStyle = "#F8FAFC";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // Center hub joint
    ctx.beginPath();
    ctx.arc(0, 10, 18, 0, Math.PI * 2);
    ctx.fillStyle = skin.accentColor;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#1E293B";
    ctx.stroke();
  }

  ctx.restore();
}

export interface RenderClawCraneParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly state: ClawCraneState;
  readonly skin: ClawCraneSkinConfig;
  readonly popups: readonly ClawScorePopup[];
  readonly images: ReadonlyMap<string, AssetImageLike>;
  readonly clockSec: number;
  readonly particles?: ParticleSystem;
}

export function renderClawCraneCanvas(params: RenderClawCraneParams): void {
  const { ctx, state, skin, popups, images, clockSec, particles } = params;
  const { logicalWidth, logicalHeight } = state.config;
  const backdropMode = resolveClawCraneBackdropMode(skin);

  // Full physical canvas clear + edge-to-edge fallback gradient when bgImage is empty
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (backdropMode === "gradient") {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height);
    bgGrad.addColorStop(0, skin.themeBgTop);
    bgGrad.addColorStop(1, skin.themeBgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, logicalWidth, logicalHeight);
  ctx.clip();

  // Fallback cabinet glass frame only when bgImage is empty
  if (backdropMode === "gradient") {
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    traceRoundedRect(ctx, 76, 178, logicalWidth - 152, 640, 26);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = skin.accentColor;
    ctx.stroke();
  }

  // Pit plushies (sorted by Y for depth)
  const sortedPlushies = [...state.plushies].sort((a, b) => a.y - b.y);
  for (const plush of sortedPlushies) {
    drawPlush(ctx, plush, images, clockSec, true);
  }

  // Grabbed plushie moves with claw
  if (state.grabbedPlush) {
    drawPlush(ctx, state.grabbedPlush, images, clockSec, false);
  }

  // Claw gantry + prongs
  drawClawAssembly(ctx, state, skin, images.get("clawImage"));

  // Catch / miss particles
  particles?.render(ctx);

  // Floating popups
  for (const popup of popups) {
    const t = Math.min(1, popup.ageSec / popup.maxAgeSec);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.translate(popup.x, popup.y - t * 80);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '900 36px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(15, 23, 42, 0.78)";
    ctx.strokeText(popup.text, 0, 0);
    ctx.fillStyle = popup.color;
    ctx.fillText(popup.text, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}
