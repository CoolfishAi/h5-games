import type { Rect } from "./geometry.js";

export type DrawableImageLike =
  | HTMLImageElement
  | HTMLCanvasElement
  | ImageBitmap
  | OffscreenCanvas
  | (CanvasImageSource & {
      readonly naturalWidth: number;
      readonly naturalHeight: number;
    });

export interface ImageAlign {
  readonly x?: number;
  readonly y?: number;
}

export interface DrawBackdropOptions {
  readonly width: number;
  readonly height: number;
  readonly topColor: string;
  readonly bottomColor: string;
  readonly bgImage?: DrawableImageLike | null;
  readonly transparentWhenBgImage?: boolean;
  readonly overlayColor?: string;
}

export function isDrawableImage(value: unknown): value is DrawableImageLike {
  if (!value || typeof value !== "object") {
    return false;
  }
  if (
    typeof HTMLImageElement === "function" &&
    value instanceof HTMLImageElement
  ) {
    return value.complete && value.naturalWidth > 0 && value.naturalHeight > 0;
  }
  if (
    typeof HTMLCanvasElement === "function" &&
    value instanceof HTMLCanvasElement
  ) {
    return value.width > 0 && value.height > 0;
  }
  if (typeof ImageBitmap === "function" && value instanceof ImageBitmap) {
    return value.width > 0 && value.height > 0;
  }
  if (
    typeof OffscreenCanvas === "function" &&
    value instanceof OffscreenCanvas
  ) {
    return value.width > 0 && value.height > 0;
  }
  return false;
}

function resolveDrawableSize(image: DrawableImageLike): {
  readonly width: number;
  readonly height: number;
} | null {
  const natW = Reflect.get(image, "naturalWidth");
  const natH = Reflect.get(image, "naturalHeight");
  const rawW = Reflect.get(image, "width");
  const rawH = Reflect.get(image, "height");
  const width =
    typeof natW === "number" && natW > 0
      ? natW
      : typeof rawW === "number" && rawW > 0
        ? rawW
        : 0;
  const height =
    typeof natH === "number" && natH > 0
      ? natH
      : typeof rawH === "number" && rawH > 0
        ? rawH
        : 0;
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

export function drawRoundedRectPath(
  ctx: Pick<
    CanvasRenderingContext2D,
    "beginPath" | "moveTo" | "arcTo" | "closePath"
  >,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const clampedW = Math.max(0, width);
  const clampedH = Math.max(0, height);
  const r = Math.max(0, Math.min(radius, clampedW / 2, clampedH / 2));

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + clampedW, y, x + clampedW, y + clampedH, r);
  ctx.arcTo(x + clampedW, y + clampedH, x, y + clampedH, r);
  ctx.arcTo(x, y + clampedH, x, y, r);
  ctx.arcTo(x, y, x + clampedW, y, r);
  ctx.closePath();
}

export function drawImageContain(
  ctx: Pick<CanvasRenderingContext2D, "drawImage">,
  image: DrawableImageLike,
  rect: Rect,
  align: ImageAlign = {},
): boolean {
  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }
  const size = resolveDrawableSize(image);
  if (!size) {
    return false;
  }
  const scale = Math.min(rect.width / size.width, rect.height / size.height);
  const drawW = size.width * scale;
  const drawH = size.height * scale;
  const alignX = align.x ?? 0.5;
  const alignY = align.y ?? 0.5;
  const drawX = rect.x + (rect.width - drawW) * alignX;
  const drawY = rect.y + (rect.height - drawH) * alignY;
  ctx.drawImage(image, drawX, drawY, drawW, drawH);
  return true;
}

export function drawImageCover(
  ctx: Pick<CanvasRenderingContext2D, "drawImage">,
  image: DrawableImageLike,
  rect: Rect,
): boolean {
  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }
  const size = resolveDrawableSize(image);
  if (!size) {
    return false;
  }
  const scale = Math.max(rect.width / size.width, rect.height / size.height);
  const srcW = rect.width / scale;
  const srcH = rect.height / scale;
  const srcX = (size.width - srcW) / 2;
  const srcY = (size.height - srcH) / 2;
  ctx.drawImage(
    image,
    srcX,
    srcY,
    srcW,
    srcH,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
  );
  return true;
}

export function drawBackdrop(
  ctx: Pick<
    CanvasRenderingContext2D,
    "clearRect" | "createLinearGradient" | "fillRect" | "drawImage" | "fillStyle"
  >,
  options: DrawBackdropOptions,
): void {
  const { width, height, topColor, bottomColor, bgImage } = options;
  if (bgImage && options.transparentWhenBgImage === true) {
    ctx.clearRect(0, 0, width, height);
    if (options.overlayColor) {
      ctx.fillStyle = options.overlayColor;
      ctx.fillRect(0, 0, width, height);
    }
    return;
  }

  if (
    bgImage &&
    drawImageCover(ctx, bgImage, { x: 0, y: 0, width, height })
  ) {
    if (options.overlayColor) {
      ctx.fillStyle = options.overlayColor;
      ctx.fillRect(0, 0, width, height);
    }
    return;
  }

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  if (options.overlayColor) {
    ctx.fillStyle = options.overlayColor;
    ctx.fillRect(0, 0, width, height);
  }
}
