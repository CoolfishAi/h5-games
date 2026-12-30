import type { AssetImageLike } from "@h5-games/canvas-kit";
import type { ScratchPhaseState, ScratchRect } from "./coverage.js";
import type { ScratchSkinConfig } from "./manifest.js";
import {
  CARD_FONT_FAMILY,
  FOIL_CORNER_RADIUS,
  clearLogicalCanvas,
  mixHexColor,
  traceRoundedRect,
} from "./ticket-renderer.js";

export interface ScratchStroke {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly radius: number;
}

export interface RenderFoilLayerParams {
  readonly ctx: CanvasRenderingContext2D;
  readonly skin: ScratchSkinConfig;
  readonly state: ScratchPhaseState;
  readonly foilRect: ScratchRect;
  readonly strokes: readonly ScratchStroke[];
  readonly foilImage?: AssetImageLike;
}

function isDrawableFoilImage(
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

export function computeCoverFitRect(
  srcWidth: number,
  srcHeight: number,
  dstRect: ScratchRect,
): ScratchRect | null {
  if (srcWidth <= 0 || srcHeight <= 0 || dstRect.width <= 0 || dstRect.height <= 0) {
    return null;
  }
  const scale = Math.max(dstRect.width / srcWidth, dstRect.height / srcHeight);
  const drawW = srcWidth * scale;
  const drawH = srcHeight * scale;
  return {
    x: dstRect.x + (dstRect.width - drawW) / 2,
    y: dstRect.y + (dstRect.height - drawH) / 2,
    width: drawW,
    height: drawH,
  };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  rect: ScratchRect,
): void {
  const fitted = computeCoverFitRect(image.naturalWidth, image.naturalHeight, rect);
  if (!fitted) {
    return;
  }
  ctx.drawImage(image, fitted.x, fitted.y, fitted.width, fitted.height);
}

function drawGradientFoilFallback(
  ctx: CanvasRenderingContext2D,
  skin: ScratchSkinConfig,
  foilRect: ScratchRect,
): void {
  const sheen = ctx.createLinearGradient(
    foilRect.x,
    foilRect.y,
    foilRect.x + foilRect.width,
    foilRect.y + foilRect.height,
  );
  sheen.addColorStop(0, mixHexColor(skin.foilColor, "#FFFFFF", 0.35));
  sheen.addColorStop(0.32, skin.foilColor);
  sheen.addColorStop(0.55, mixHexColor(skin.foilColor, "#FFFFFF", 0.45));
  sheen.addColorStop(0.82, mixHexColor(skin.foilColor, "#334155", 0.24));
  sheen.addColorStop(1, mixHexColor(skin.foilColor, "#FFFFFF", 0.25));
  ctx.fillStyle = sheen;
  ctx.fillRect(foilRect.x, foilRect.y, foilRect.width, foilRect.height);

  // Diagonal metallic stripes
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
  ctx.lineWidth = 18;
  for (
    let offset = -foilRect.height;
    offset < foilRect.width + foilRect.height;
    offset += 48
  ) {
    ctx.beginPath();
    ctx.moveTo(foilRect.x + offset, foilRect.y + foilRect.height);
    ctx.lineTo(foilRect.x + offset + foilRect.height, foilRect.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderFoilLayer(params: RenderFoilLayerParams): void {
  const { ctx, skin, state, foilRect, strokes, foilImage } = params;
  clearLogicalCanvas(ctx);

  if (state.kind === "revealed") {
    return;
  }

  ctx.save();
  traceRoundedRect(
    ctx,
    foilRect.x,
    foilRect.y,
    foilRect.width,
    foilRect.height,
    FOIL_CORNER_RADIUS,
  );
  ctx.clip();

  const hasFoilImage = isDrawableFoilImage(foilImage);
  if (hasFoilImage) {
    drawCoverImage(ctx, foilImage, foilRect);
  } else {
    drawGradientFoilFallback(ctx, skin, foilRect);
  }

  traceRoundedRect(
    ctx,
    foilRect.x + 2,
    foilRect.y + 2,
    foilRect.width - 4,
    foilRect.height - 4,
    FOIL_CORNER_RADIUS - 2,
  );
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.stroke();

  const centerX = foilRect.x + foilRect.width / 2;
  const centerY = foilRect.y + foilRect.height / 2;
  const mainLabel =
    state.kind === "requesting" ? "正在出票，请稍候..." : skin.foilText;
  const hintLabel =
    state.kind === "requesting"
      ? "正在锁定您的幸运结果"
      : state.kind === "scratching"
        ? "手指左右涂抹即可刮开"
        : "轻触或滑动涂层开启好运";

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (hasFoilImage) {
    const pillW = Math.min(foilRect.width - 56, 404);
    const pillH = 104;
    traceRoundedRect(
      ctx,
      centerX - pillW / 2,
      centerY - pillH / 2 + 4,
      pillW,
      pillH,
      20,
    );
    ctx.fillStyle = "rgba(18, 12, 8, 0.42)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 224, 130, 0.48)";
    ctx.stroke();

    ctx.font = `900 36px ${CARD_FONT_FAMILY}`;
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillText(mainLabel, centerX, centerY - 10.5, pillW - 32);
    ctx.fillStyle = "#FFFDF5";
    ctx.fillText(mainLabel, centerX, centerY - 12, pillW - 32);

    ctx.font = `600 20px ${CARD_FONT_FAMILY}`;
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillText(hintLabel, centerX, centerY + 31.5, pillW - 32);
    ctx.fillStyle = "#FDE68A";
    ctx.fillText(hintLabel, centerX, centerY + 30, pillW - 32);
  } else {
    ctx.font = `900 38px ${CARD_FONT_FAMILY}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.fillText(mainLabel, centerX, centerY - 12, foilRect.width - 48);
    ctx.fillStyle = "#334155";
    ctx.fillText(mainLabel, centerX, centerY - 14, foilRect.width - 48);

    ctx.font = `600 21px ${CARD_FONT_FAMILY}`;
    ctx.fillStyle = "#475569";
    ctx.fillText(hintLabel, centerX, centerY + 34, foilRect.width - 48);
  }
  ctx.restore();

  if (state.kind === "scratching") {
    for (const stroke of strokes) {
      eraseFoilStroke(
        ctx,
        foilRect,
        stroke.x0,
        stroke.y0,
        stroke.x1,
        stroke.y1,
        stroke.radius,
      );
    }
  }
}

export function eraseFoilStroke(
  ctx: CanvasRenderingContext2D,
  foilRect: ScratchRect,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): void {
  ctx.save();
  traceRoundedRect(
    ctx,
    foilRect.x,
    foilRect.y,
    foilRect.width,
    foilRect.height,
    FOIL_CORNER_RADIUS,
  );
  ctx.clip();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000000";
  ctx.strokeStyle = "#000000";

  if (x0 === x1 && y0 === y1) {
    ctx.beginPath();
    ctx.arc(x0, y0, radius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = radius * 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}
