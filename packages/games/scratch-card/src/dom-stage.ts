import { ViewportScaler } from "@h5-games/canvas-kit";

export interface ScratchStageOptions {
  readonly container: HTMLElement;
  readonly name: string;
  readonly logicalWidth: number;
  readonly logicalHeight: number;
  readonly onResized: () => void;
}

export interface ScratchStageHandle {
  readonly ticketCanvas: HTMLCanvasElement;
  readonly foilCanvas: HTMLCanvasElement;
  readonly quickRevealBtn: HTMLButtonElement;
  readonly ticketCtx: CanvasRenderingContext2D | null;
  readonly foilCtx: CanvasRenderingContext2D | null;
  readonly scaler: ViewportScaler;
  syncSize(): void;
  syncQuickReveal(visible: boolean, accentColor: string): void;
  dispose(): void;
}

function createStackedCanvas(
  doc: Document,
  ariaLabel: string,
  zIndex: number,
  interactive: boolean,
): HTMLCanvasElement {
  const canvas = doc.createElement("canvas");
  canvas.style.position = "absolute";
  canvas.style.inset = "0";
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.zIndex = String(zIndex);
  canvas.style.pointerEvents = interactive ? "auto" : "none";
  canvas.style.touchAction = interactive ? "none" : "auto";
  if (interactive) {
    canvas.style.cursor = "pointer";
  }
  canvas.setAttribute("aria-label", ariaLabel);
  return canvas;
}

function createQuickRevealButton(doc: Document): HTMLButtonElement {
  const btn = doc.createElement("button");
  btn.type = "button";
  btn.textContent = "一键刮开";
  btn.setAttribute("aria-label", "一键刮开涂层");
  btn.hidden = true;
  btn.disabled = true;
  btn.style.position = "absolute";
  btn.style.left = "50%";
  btn.style.bottom = "10px";
  btn.style.transform = "translateX(-50%)";
  btn.style.zIndex = "3";
  btn.style.display = "none";
  btn.style.alignItems = "center";
  btn.style.justifyContent = "center";
  btn.style.padding = "7px 18px";
  btn.style.borderRadius = "999px";
  btn.style.fontSize = "13px";
  btn.style.fontWeight = "800";
  btn.style.cursor = "pointer";
  btn.style.boxShadow = "0 6px 16px rgba(0, 0, 0, 0.32)";
  btn.style.whiteSpace = "nowrap";
  return btn;
}

export function mountScratchStage(
  options: ScratchStageOptions,
): ScratchStageHandle {
  const { container, name, logicalWidth, logicalHeight, onResized } = options;
  const doc = container.ownerDocument;
  const win = doc.defaultView;

  if (container.style.position === "" || container.style.position === "static") {
    container.style.position = "relative";
  }

  const ticketCanvas = createStackedCanvas(doc, `${name}奖品底卡`, 1, false);
  const foilCanvas = createStackedCanvas(doc, `${name}刮奖涂层`, 2, true);
  const quickRevealBtn = createQuickRevealButton(doc);

  container.innerHTML = "";
  container.appendChild(ticketCanvas);
  container.appendChild(foilCanvas);
  container.appendChild(quickRevealBtn);

  const ticketCtx = ticketCanvas.getContext("2d");
  const foilCtx = foilCanvas.getContext("2d");
  const scaler = new ViewportScaler({
    logicalWidth,
    logicalHeight,
    fit: "contain",
  });

  let disposed = false;
  let lastWidth = 0;
  let lastHeight = 0;
  let lastDpr = 0;
  let pendingRaf: number | null = null;

  const syncSize = (): void => {
    if (disposed || !ticketCtx || !foilCtx) {
      return;
    }
    const rect = container.getBoundingClientRect();
    const width = Math.round(rect.width > 0 ? rect.width : 375);
    const height = Math.round(rect.height > 0 ? rect.height : 260);
    const dpr =
      win && Number.isFinite(win.devicePixelRatio) ? win.devicePixelRatio : 1;
    if (width === lastWidth && height === lastHeight && dpr === lastDpr) {
      return;
    }
    lastWidth = width;
    lastHeight = height;
    lastDpr = dpr;
    scaler.applyToCanvas(ticketCanvas, ticketCtx, width, height, dpr);
    scaler.applyToCanvas(foilCanvas, foilCtx, width, height, dpr);
    onResized();
  };

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(() => {
      if (disposed || pendingRaf !== null) {
        return;
      }
      if (win && typeof win.requestAnimationFrame === "function") {
        pendingRaf = win.requestAnimationFrame(() => {
          pendingRaf = null;
          syncSize();
        });
      } else {
        syncSize();
      }
    });
    resizeObserver.observe(container);
  }

  return {
    ticketCanvas,
    foilCanvas,
    quickRevealBtn,
    ticketCtx,
    foilCtx,
    scaler,
    syncSize,
    syncQuickReveal(visible: boolean, accentColor: string): void {
      quickRevealBtn.hidden = !visible;
      quickRevealBtn.disabled = !visible;
      quickRevealBtn.style.display = visible ? "inline-flex" : "none";
      quickRevealBtn.style.background = accentColor;
      quickRevealBtn.style.color = "#5C1607";
      quickRevealBtn.style.border = "1.5px solid #FFFDF5";
    },
    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      resizeObserver?.disconnect();
      if (
        pendingRaf !== null &&
        win &&
        typeof win.cancelAnimationFrame === "function"
      ) {
        win.cancelAnimationFrame(pendingRaf);
        pendingRaf = null;
      }
      for (const el of [ticketCanvas, foilCanvas, quickRevealBtn]) {
        if (el.parentElement === container) {
          container.removeChild(el);
        }
      }
    },
  };
}
