export interface ScratchRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const DEFAULT_FOIL_RECT: ScratchRect = {
  x: 86,
  y: 164,
  width: 578,
  height: 236,
};

export const DEFAULT_GRID_COLS = 24;
export const DEFAULT_GRID_ROWS = 12;
export const DEFAULT_REVEAL_THRESHOLD = 0.42;

export interface ScratchCoverageGridOptions {
  readonly rect?: ScratchRect;
  readonly cols?: number;
  readonly rows?: number;
}

export class ScratchCoverageGrid {
  readonly rect: ScratchRect;
  readonly cols: number;
  readonly rows: number;

  private readonly cells: Uint8Array;
  private scratchedCount = 0;

  constructor(options: ScratchCoverageGridOptions = {}) {
    const rect = options.rect ?? DEFAULT_FOIL_RECT;
    const cols = options.cols ?? DEFAULT_GRID_COLS;
    const rows = options.rows ?? DEFAULT_GRID_ROWS;

    if (
      !Number.isFinite(rect.x) ||
      !Number.isFinite(rect.y) ||
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.height) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      throw new RangeError("rect must have finite origin and positive size");
    }
    if (!Number.isInteger(cols) || cols <= 0) {
      throw new RangeError("cols must be a positive integer");
    }
    if (!Number.isInteger(rows) || rows <= 0) {
      throw new RangeError("rows must be a positive integer");
    }

    this.rect = rect;
    this.cols = cols;
    this.rows = rows;
    this.cells = new Uint8Array(cols * rows);
  }

  markStroke(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number,
  ): number {
    if (
      !Number.isFinite(x0) ||
      !Number.isFinite(y0) ||
      !Number.isFinite(x1) ||
      !Number.isFinite(y1) ||
      !Number.isFinite(radius) ||
      radius <= 0
    ) {
      return this.getRatio();
    }

    const cellWidth = this.rect.width / this.cols;
    const cellHeight = this.rect.height / this.rows;

    const startCol = Math.max(
      0,
      Math.floor((Math.min(x0, x1) - radius - this.rect.x) / cellWidth),
    );
    const endCol = Math.min(
      this.cols - 1,
      Math.floor((Math.max(x0, x1) + radius - this.rect.x) / cellWidth),
    );
    const startRow = Math.max(
      0,
      Math.floor((Math.min(y0, y1) - radius - this.rect.y) / cellHeight),
    );
    const endRow = Math.min(
      this.rows - 1,
      Math.floor((Math.max(y0, y1) + radius - this.rect.y) / cellHeight),
    );

    if (startCol > endCol || startRow > endRow) {
      return this.getRatio();
    }

    const dx = x1 - x0;
    const dy = y1 - y0;
    const segLenSq = dx * dx + dy * dy;
    const radiusSq = radius * radius;

    for (let row = startRow; row <= endRow; row += 1) {
      const cy = this.rect.y + (row + 0.5) * cellHeight;
      const rowOffset = row * this.cols;
      for (let col = startCol; col <= endCol; col += 1) {
        const idx = rowOffset + col;
        if (this.cells[idx] === 1) {
          continue;
        }
        const cx = this.rect.x + (col + 0.5) * cellWidth;
        const t =
          segLenSq > 0
            ? Math.min(1, Math.max(0, ((cx - x0) * dx + (cy - y0) * dy) / segLenSq))
            : 0;
        const px = x0 + t * dx;
        const py = y0 + t * dy;
        if ((cx - px) * (cx - px) + (cy - py) * (cy - py) <= radiusSq) {
          this.cells[idx] = 1;
          this.scratchedCount += 1;
        }
      }
    }

    return this.getRatio();
  }

  getRatio(): number {
    return this.scratchedCount / this.cells.length;
  }

  reset(): void {
    this.cells.fill(0);
    this.scratchedCount = 0;
  }
}

export {
  ScratchCardController,
  type ScratchCardControllerOptions,
  type ScratchPhaseState,
} from "./controller.js";
