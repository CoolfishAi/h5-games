export type ViewportFit = "contain" | "cover";

export interface ViewportScalerOptions {
  readonly logicalWidth?: number;
  readonly logicalHeight?: number;
  readonly maxDpr?: number;
  readonly fit?: ViewportFit;
}

export interface ViewportRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface LogicalPoint {
  readonly x: number;
  readonly y: number;
}

export interface ViewportTransform {
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly dpr: number;
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly backingWidth: number;
  readonly backingHeight: number;
}

export interface CanvasLike {
  width: number;
  height: number;
  readonly style?: {
    width: string;
    height: string;
  };
}

export interface CanvasTransformTarget {
  setTransform(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
  ): void;
}

const DEFAULT_LOGICAL_WIDTH = 750;
const DEFAULT_LOGICAL_HEIGHT = 1334;
const DEFAULT_MAX_DPR = 3;

function readDefaultDpr(): number {
  if (typeof window !== "undefined" && Number.isFinite(window.devicePixelRatio)) {
    return window.devicePixelRatio;
  }
  return 1;
}

export class ViewportScaler {
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly maxDpr: number;
  readonly fit: ViewportFit;

  constructor(options: ViewportScalerOptions = {}) {
    const logicalWidth = options.logicalWidth ?? DEFAULT_LOGICAL_WIDTH;
    const logicalHeight = options.logicalHeight ?? DEFAULT_LOGICAL_HEIGHT;
    const maxDpr = options.maxDpr ?? DEFAULT_MAX_DPR;

    if (!Number.isFinite(logicalWidth) || logicalWidth <= 0) {
      throw new RangeError("logicalWidth must be a positive finite number");
    }
    if (!Number.isFinite(logicalHeight) || logicalHeight <= 0) {
      throw new RangeError("logicalHeight must be a positive finite number");
    }
    if (!Number.isFinite(maxDpr) || maxDpr <= 0) {
      throw new RangeError("maxDpr must be a positive finite number");
    }

    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;
    this.maxDpr = maxDpr;
    this.fit = options.fit ?? "contain";
  }

  computeTransform(
    cssWidth: number,
    cssHeight: number,
    dpr: number = readDefaultDpr(),
  ): ViewportTransform {
    const safeCssWidth = Number.isFinite(cssWidth) && cssWidth > 0 ? cssWidth : 1;
    const safeCssHeight =
      Number.isFinite(cssHeight) && cssHeight > 0 ? cssHeight : 1;
    const clampedDpr = Math.min(
      this.maxDpr,
      Math.max(1, Number.isFinite(dpr) ? dpr : 1),
    );

    const scaleX = safeCssWidth / this.logicalWidth;
    const scaleY = safeCssHeight / this.logicalHeight;
    const scale =
      this.fit === "cover"
        ? Math.max(scaleX, scaleY)
        : Math.min(scaleX, scaleY);

    const offsetX = (safeCssWidth - this.logicalWidth * scale) / 2;
    const offsetY = (safeCssHeight - this.logicalHeight * scale) / 2;

    return {
      logicalWidth: this.logicalWidth,
      logicalHeight: this.logicalHeight,
      cssWidth: safeCssWidth,
      cssHeight: safeCssHeight,
      dpr: clampedDpr,
      scale,
      offsetX,
      offsetY,
      backingWidth: Math.max(1, Math.round(safeCssWidth * clampedDpr)),
      backingHeight: Math.max(1, Math.round(safeCssHeight * clampedDpr)),
    };
  }

  applyToCanvas(
    canvas: CanvasLike,
    ctx: CanvasTransformTarget,
    cssWidth: number,
    cssHeight: number,
    dpr?: number,
  ): ViewportTransform {
    const transform = this.computeTransform(cssWidth, cssHeight, dpr);
    canvas.width = transform.backingWidth;
    canvas.height = transform.backingHeight;
    if (canvas.style) {
      canvas.style.width = `${transform.cssWidth}px`;
      canvas.style.height = `${transform.cssHeight}px`;
    }
    const backingScale = transform.scale * transform.dpr;
    ctx.setTransform(
      backingScale,
      0,
      0,
      backingScale,
      transform.offsetX * transform.dpr,
      transform.offsetY * transform.dpr,
    );
    return transform;
  }

  toLogicalPoint(
    clientX: number,
    clientY: number,
    rect: ViewportRect,
  ): LogicalPoint {
    const transform = this.computeTransform(rect.width, rect.height, 1);
    const cssX = clientX - rect.left;
    const cssY = clientY - rect.top;
    return {
      x: (cssX - transform.offsetX) / transform.scale,
      y: (cssY - transform.offsetY) / transform.scale,
    };
  }
}
