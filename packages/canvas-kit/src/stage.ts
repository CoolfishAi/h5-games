import {
  ViewportScaler,
  type LogicalPoint,
  type ViewportFit,
  type ViewportTransform,
} from "./viewport.js";

export interface CanvasStageOptions {
  readonly container: HTMLElement;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly maxDpr?: number;
  readonly fit?: ViewportFit;
  readonly ariaLabel?: string;
  readonly onResize?: (transform: ViewportTransform) => void;
  readonly onPointerDown?: (point: LogicalPoint, event: PointerEvent) => void;
  readonly onPointerMove?: (point: LogicalPoint, event: PointerEvent) => void;
  readonly onPointerUp?: (point: LogicalPoint, event: PointerEvent) => void;
  readonly onPointerCancel?: (point: LogicalPoint, event: PointerEvent) => void;
  readonly onKeyDown?: (event: KeyboardEvent) => void;
  readonly onKeyUp?: (event: KeyboardEvent) => void;
}

export interface CanvasStageHandle {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly scaler: ViewportScaler;
  getTransform(): ViewportTransform;
  syncSize(): ViewportTransform;
  applyTransform(): ViewportTransform;
  clientToLogical(clientX: number, clientY: number): LogicalPoint;
  destroy(): void;
}

const EDITABLE_OR_INTERACTIVE_TAGS: ReadonlySet<string> = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") {
    return false;
  }
  const tagName = Reflect.get(target, "tagName");
  if (
    typeof tagName === "string" &&
    EDITABLE_OR_INTERACTIVE_TAGS.has(tagName.toUpperCase())
  ) {
    return true;
  }
  if (Reflect.get(target, "isContentEditable") === true) {
    return true;
  }
  const getAttr = Reflect.get(target, "getAttribute");
  if (
    typeof getAttr === "function" &&
    String(getAttr.call(target, "role") ?? "").toLowerCase() === "button"
  ) {
    return true;
  }
  const closest = Reflect.get(target, "closest");
  if (
    typeof closest === "function" &&
    closest.call(
      target,
      "button,a,[role='button'],input,textarea,select,[contenteditable]",
    )
  ) {
    return true;
  }
  return false;
}

function readSafeDpr(win: Window | null): number {
  if (win && Number.isFinite(win.devicePixelRatio) && win.devicePixelRatio > 0) {
    return win.devicePixelRatio;
  }
  return 1;
}

export function createCanvasStage(
  options: CanvasStageOptions,
): CanvasStageHandle {
  const { container } = options;
  const doc = container.ownerDocument;
  const win = doc.defaultView;

  const canvas = doc.createElement("canvas");
  canvas.style.cssText =
    "display:block;width:100%;height:100%;touch-action:none;user-select:none;";
  if (options.ariaLabel) {
    canvas.setAttribute("aria-label", options.ariaLabel);
  }

  container.textContent = "";
  container.appendChild(canvas);

  const ctx =
    typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  const scaler = new ViewportScaler({
    logicalWidth: options.logicalWidth,
    logicalHeight: options.logicalHeight,
    maxDpr: options.maxDpr,
    fit: options.fit,
  });

  let destroyed = false;
  let lastTransform: ViewportTransform = scaler.computeTransform(
    Math.max(1, container.clientWidth || options.logicalWidth),
    Math.max(1, container.clientHeight || options.logicalHeight),
    readSafeDpr(win),
  );

  const syncSize = (notifyResize = true): ViewportTransform => {
    const rect = container.getBoundingClientRect();
    const cssWidth = Math.max(
      1,
      rect.width || container.clientWidth || options.logicalWidth,
    );
    const cssHeight = Math.max(
      1,
      rect.height || container.clientHeight || options.logicalHeight,
    );
    const dpr = readSafeDpr(win);
    if (ctx) {
      lastTransform = scaler.applyToCanvas(canvas, ctx, cssWidth, cssHeight, dpr);
    } else {
      lastTransform = scaler.computeTransform(cssWidth, cssHeight, dpr);
      canvas.width = lastTransform.backingWidth;
      canvas.height = lastTransform.backingHeight;
      canvas.style.width = `${lastTransform.cssWidth}px`;
      canvas.style.height = `${lastTransform.cssHeight}px`;
    }
    if (notifyResize) {
      options.onResize?.(lastTransform);
    }
    return lastTransform;
  };

  const applyTransform = (): ViewportTransform => {
    if (ctx) {
      const backingScale = lastTransform.scale * lastTransform.dpr;
      ctx.setTransform(
        backingScale,
        0,
        0,
        backingScale,
        lastTransform.offsetX * lastTransform.dpr,
        lastTransform.offsetY * lastTransform.dpr,
      );
    }
    return lastTransform;
  };

  const clientToLogical = (clientX: number, clientY: number): LogicalPoint => {
    const rect = canvas.getBoundingClientRect();
    return scaler.toLogicalPoint(clientX, clientY, {
      left: rect.left,
      top: rect.top,
      width: rect.width || lastTransform.cssWidth,
      height: rect.height || lastTransform.cssHeight,
    });
  };

  const handlePointerDown = (event: PointerEvent): void => {
    if (destroyed || !options.onPointerDown) {
      return;
    }
    options.onPointerDown(clientToLogical(event.clientX, event.clientY), event);
  };

  const handlePointerMove = (event: PointerEvent): void => {
    if (destroyed || !options.onPointerMove) {
      return;
    }
    options.onPointerMove(clientToLogical(event.clientX, event.clientY), event);
  };

  const handlePointerUp = (event: PointerEvent): void => {
    if (destroyed || !options.onPointerUp) {
      return;
    }
    options.onPointerUp(clientToLogical(event.clientX, event.clientY), event);
  };

  const handlePointerCancel = (event: PointerEvent): void => {
    if (destroyed || !options.onPointerCancel) {
      return;
    }
    options.onPointerCancel(
      clientToLogical(event.clientX, event.clientY),
      event,
    );
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (destroyed || !options.onKeyDown || isEditableTarget(event.target)) {
      return;
    }
    options.onKeyDown(event);
  };

  const handleKeyUp = (event: KeyboardEvent): void => {
    if (destroyed || !options.onKeyUp || isEditableTarget(event.target)) {
      return;
    }
    options.onKeyUp(event);
  };

  const handleWindowResize = (): void => {
    if (!destroyed) {
      syncSize();
    }
  };

  if (options.onPointerDown) {
    canvas.addEventListener("pointerdown", handlePointerDown);
  }
  if (options.onPointerMove) {
    canvas.addEventListener("pointermove", handlePointerMove);
  }
  if (options.onPointerUp) {
    canvas.addEventListener("pointerup", handlePointerUp);
  }
  if (options.onPointerCancel) {
    canvas.addEventListener("pointercancel", handlePointerCancel);
  }
  if (win && options.onKeyDown) {
    win.addEventListener("keydown", handleKeyDown);
  }
  if (win && options.onKeyUp) {
    win.addEventListener("keyup", handleKeyUp);
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(() => {
      if (!destroyed) {
        syncSize();
      }
    });
    resizeObserver.observe(container);
  } else if (win) {
    win.addEventListener("resize", handleWindowResize);
  }

  syncSize(false);

  return {
    canvas,
    ctx,
    scaler,
    getTransform(): ViewportTransform {
      return lastTransform;
    },
    syncSize: () => syncSize(true),
    applyTransform,
    clientToLogical,
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      if (win) {
        win.removeEventListener("resize", handleWindowResize);
        if (options.onKeyDown) {
          win.removeEventListener("keydown", handleKeyDown);
        }
        if (options.onKeyUp) {
          win.removeEventListener("keyup", handleKeyUp);
        }
      }
      if (options.onPointerDown) {
        canvas.removeEventListener("pointerdown", handlePointerDown);
      }
      if (options.onPointerMove) {
        canvas.removeEventListener("pointermove", handlePointerMove);
      }
      if (options.onPointerUp) {
        canvas.removeEventListener("pointerup", handlePointerUp);
      }
      if (options.onPointerCancel) {
        canvas.removeEventListener("pointercancel", handlePointerCancel);
      }
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    },
  };
}
