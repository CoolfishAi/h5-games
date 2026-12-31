import type { GameEvent } from "@h5-games/contract";
import { createScoreTimer, type DomScoreTimer, type ScoreTimerPhase } from "@h5-games/dom-kit";

export type CellCoord = readonly [number, number];

export interface TravelItemSolution {
  readonly rotations: number;
  readonly row: number;
  readonly col: number;
}

export interface TravelItemSpec {
  readonly id: string;
  readonly icon: string;
  readonly label: string;
  readonly color: string;
  readonly cells: readonly CellCoord[];
  readonly solution: TravelItemSolution;
}

export interface LuggagePuzzle {
  readonly id: string;
  readonly destination: string;
  readonly items: readonly TravelItemSpec[];
}

export interface RuntimeLuggageItem {
  readonly spec: TravelItemSpec;
  rotation: number;
  placed: boolean;
  anchorRow: number;
  anchorCol: number;
}

export const GRID_SIZE = 4;
export const ITEM_PLACE_POINTS = 12;
export const SUITCASE_COMPLETE_BONUS = 45;

const SHAPE_2X2: readonly CellCoord[] = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
];
const SHAPE_1X2: readonly CellCoord[] = [
  [0, 0],
  [0, 1],
];
const SHAPE_2X1: readonly CellCoord[] = [
  [0, 0],
  [1, 0],
];
const SHAPE_1X1: readonly CellCoord[] = [[0, 0]];
const SHAPE_L4: readonly CellCoord[] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [2, 1],
];
const SHAPE_L3: readonly CellCoord[] = [
  [0, 0],
  [1, 0],
  [1, 1],
];

export function rotateCellsCW(cells: readonly CellCoord[], times = 1): CellCoord[] {
  let current: CellCoord[] = cells.map(([r, c]) => [r, c]);
  const turns = ((times % 4) + 4) % 4;
  for (let t = 0; t < turns; t += 1) {
    let maxR = 0;
    for (const [r] of current) {
      if (r > maxR) maxR = r;
    }
    const next: CellCoord[] = current.map(([r, c]) => [c, maxR - r]);
    let minR = Number.POSITIVE_INFINITY;
    let minC = Number.POSITIVE_INFINITY;
    for (const [r, c] of next) {
      if (r < minR) minR = r;
      if (c < minC) minC = c;
    }
    current = next
      .map(([r, c]): CellCoord => [r - minR, c - minC])
      .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  }
  return current;
}

// 6 mathematically verified exact-fit 4x4 carry-on suitcase puzzles (16/16 cells)
export const LUGGAGE_PUZZLES: readonly LuggagePuzzle[] = [
  {
    id: "island-resort",
    destination: "海岛度假箱",
    items: [
      {
        id: "camera",
        icon: "📷",
        label: "相机",
        color: "#38BDF8",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 0, col: 0 },
      },
      {
        id: "tee",
        icon: "👕",
        label: "潮T恤",
        color: "#F472B6",
        cells: SHAPE_L4,
        solution: { rotations: 2, row: 0, col: 2 },
      },
      {
        id: "bag",
        icon: "🎒",
        label: "收纳袋",
        color: "#A78BFA",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 2, col: 0 },
      },
      {
        id: "sneaker",
        icon: "👟",
        label: "运动鞋",
        color: "#34D399",
        cells: SHAPE_2X1,
        solution: { rotations: 0, row: 1, col: 2 },
      },
      {
        id: "sunglasses",
        icon: "🕶️",
        label: "墨镜",
        color: "#FBBF24",
        cells: SHAPE_1X2,
        solution: { rotations: 0, row: 3, col: 2 },
      },
    ],
  },
  {
    id: "city-escape",
    destination: "都市轻旅箱",
    items: [
      {
        id: "camera",
        icon: "📷",
        label: "相机",
        color: "#38BDF8",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 0, col: 0 },
      },
      {
        id: "hoodie",
        icon: "🧥",
        label: "外套",
        color: "#FB923C",
        cells: SHAPE_L3,
        solution: { rotations: 2, row: 0, col: 2 },
      },
      {
        id: "passport",
        icon: "🛂",
        label: "护照",
        color: "#FACC15",
        cells: SHAPE_1X1,
        solution: { rotations: 0, row: 1, col: 2 },
      },
      {
        id: "tee",
        icon: "👕",
        label: "潮T恤",
        color: "#F472B6",
        cells: SHAPE_L4,
        solution: { rotations: 1, row: 2, col: 0 },
      },
      {
        id: "scarf",
        icon: "🧣",
        label: "针织巾",
        color: "#34D399",
        cells: SHAPE_L4,
        solution: { rotations: 3, row: 2, col: 1 },
      },
    ],
  },
  {
    id: "express-biz",
    destination: "极简出差箱",
    items: [
      {
        id: "tee",
        icon: "👕",
        label: "潮T恤",
        color: "#F472B6",
        cells: SHAPE_L4,
        solution: { rotations: 1, row: 0, col: 0 },
      },
      {
        id: "bottle",
        icon: "🧴",
        label: "洗护瓶",
        color: "#22D3EE",
        cells: SHAPE_1X2,
        solution: { rotations: 1, row: 0, col: 3 },
      },
      {
        id: "camera",
        icon: "📷",
        label: "相机",
        color: "#38BDF8",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 1, col: 1 },
      },
      {
        id: "sunglasses",
        icon: "🕶️",
        label: "墨镜",
        color: "#FBBF24",
        cells: SHAPE_1X2,
        solution: { rotations: 1, row: 2, col: 0 },
      },
      {
        id: "scarf",
        icon: "🧣",
        label: "披肩",
        color: "#A78BFA",
        cells: SHAPE_L4,
        solution: { rotations: 3, row: 2, col: 1 },
      },
    ],
  },
  {
    id: "snow-onsen",
    destination: "雪国温泉箱",
    items: [
      {
        id: "camera",
        icon: "📷",
        label: "相机",
        color: "#38BDF8",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 0, col: 0 },
      },
      {
        id: "tee",
        icon: "👕",
        label: "潮T恤",
        color: "#F472B6",
        cells: SHAPE_L4,
        solution: { rotations: 2, row: 0, col: 2 },
      },
      {
        id: "bag",
        icon: "🎒",
        label: "收纳袋",
        color: "#A78BFA",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 2, col: 0 },
      },
      {
        id: "scarf",
        icon: "🧣",
        label: "羊绒围巾",
        color: "#FB923C",
        cells: SHAPE_L4,
        solution: { rotations: 0, row: 1, col: 2 },
      },
    ],
  },
  {
    id: "coastal-photo",
    destination: "海风摄影箱",
    items: [
      {
        id: "hoodie",
        icon: "🧥",
        label: "风衣",
        color: "#FB923C",
        cells: SHAPE_L3,
        solution: { rotations: 1, row: 0, col: 0 },
      },
      {
        id: "tee",
        icon: "👕",
        label: "潮T恤",
        color: "#F472B6",
        cells: SHAPE_L4,
        solution: { rotations: 2, row: 0, col: 2 },
      },
      {
        id: "camera",
        icon: "📷",
        label: "相机",
        color: "#38BDF8",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 1, col: 1 },
      },
      {
        id: "scarf",
        icon: "🧣",
        label: "遮阳巾",
        color: "#34D399",
        cells: SHAPE_L3,
        solution: { rotations: 0, row: 2, col: 0 },
      },
      {
        id: "bottle",
        icon: "🧴",
        label: "防晒乳",
        color: "#22D3EE",
        cells: SHAPE_1X2,
        solution: { rotations: 0, row: 3, col: 2 },
      },
    ],
  },
  {
    id: "world-pass",
    destination: "环球护照箱",
    items: [
      {
        id: "tee",
        icon: "👕",
        label: "潮T恤",
        color: "#F472B6",
        cells: SHAPE_L4,
        solution: { rotations: 1, row: 0, col: 0 },
      },
      {
        id: "hoodie",
        icon: "🧥",
        label: "卫衣",
        color: "#FB923C",
        cells: SHAPE_L3,
        solution: { rotations: 3, row: 0, col: 2 },
      },
      {
        id: "passport",
        icon: "🛂",
        label: "护照",
        color: "#FACC15",
        cells: SHAPE_1X1,
        solution: { rotations: 0, row: 1, col: 1 },
      },
      {
        id: "bag",
        icon: "🎒",
        label: "收纳袋",
        color: "#A78BFA",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 2, col: 0 },
      },
      {
        id: "camera",
        icon: "📷",
        label: "相机",
        color: "#38BDF8",
        cells: SHAPE_2X2,
        solution: { rotations: 0, row: 2, col: 2 },
      },
    ],
  },
];

const MAX_SCORE = 2000;
const TICK_INTERVAL_MS = 100;

export class LuggagePackController {
  suitcasesPacked = 0;
  puzzleIndex = 0;
  grid: (string | null)[][] = [];
  items: RuntimeLuggageItem[] = [];
  selectedItemId: string | null = null;
  statusText = "选择下方物品，可点击“旋转90°”后点格装入 4×4 行李箱";
  statusTone: "neutral" | "good" | "bad" = "neutral";

  private scoredItemIds = new Set<string>();
  private readonly timer: DomScoreTimer;

  constructor(
    durationSec: number,
    onEmit: (event: GameEvent) => void,
    private readonly onUi?: () => void,
    now: () => number = () => Date.now(),
  ) {
    this.timer = createScoreTimer({
      durationSec,
      tickIntervalMs: TICK_INTERVAL_MS,
      progressEmitIntervalMs: 100,
      maxScore: MAX_SCORE,
      now,
      onEmit,
      onFinish: () => this.onUi?.(),
    });
    this.loadPuzzle(0);
  }

  get phase(): ScoreTimerPhase {
    return this.timer.getSnapshot().phase;
  }

  get score(): number {
    return this.timer.getSnapshot().score;
  }

  set score(value: number) {
    this.timer.setScore(value);
  }

  get combo(): number {
    return this.timer.getSnapshot().combo;
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  get currentPuzzle(): LuggagePuzzle {
    return LUGGAGE_PUZZLES[this.puzzleIndex % LUGGAGE_PUZZLES.length] ?? LUGGAGE_PUZZLES[0]!;
  }

  get filledCellCount(): number {
    let count = 0;
    for (const row of this.grid) {
      for (const cell of row) {
        if (cell !== null) count += 1;
      }
    }
    return count;
  }

  getItemById(id: string | null): RuntimeLuggageItem | undefined {
    if (!id) return undefined;
    return this.items.find((it) => it.spec.id === id);
  }

  getRotatedCells(item: RuntimeLuggageItem): CellCoord[] {
    return rotateCellsCW(item.spec.cells, item.rotation);
  }

  private loadPuzzle(index: number): void {
    this.puzzleIndex = index % LUGGAGE_PUZZLES.length;
    const puzzle = this.currentPuzzle;
    this.grid = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => null),
    );
    this.items = puzzle.items.map((spec) => ({
      spec,
      rotation: 0,
      placed: false,
      anchorRow: -1,
      anchorCol: -1,
    }));
    this.selectedItemId = this.items[0]?.spec.id ?? null;
    this.scoredItemIds.clear();
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.suitcasesPacked = 0;
    this.loadPuzzle(0);
    this.statusText = `正在打包：${this.currentPuzzle.destination}，填满 16 格封箱 +45！`;
    this.statusTone = "neutral";
    this.timer.start();
    this.onUi?.();
  }

  selectItem(itemId: string): boolean {
    if (!this.timer.syncClock()) return false;
    const item = this.getItemById(itemId);
    if (!item) return false;
    if (item.placed) {
      this.removeItemFromGrid(item);
      this.statusText = `已取出 ${item.spec.icon}${item.spec.label}，点击格子重新放置`;
      this.statusTone = "neutral";
    }
    this.selectedItemId = item.spec.id;
    this.onUi?.();
    return true;
  }

  rotateSelected(): boolean {
    if (!this.timer.syncClock()) return false;
    const item = this.getItemById(this.selectedItemId);
    if (!item || item.placed) return false;
    item.rotation = (item.rotation + 1) % 4;
    this.statusText = `已将 ${item.spec.icon}${item.spec.label} 旋转 90°`;
    this.statusTone = "neutral";
    this.onUi?.();
    return true;
  }

  clearBoard(): void {
    if (!this.timer.syncClock()) return;
    this.grid = Array.from({ length: GRID_SIZE }, () =>
      Array.from({ length: GRID_SIZE }, () => null),
    );
    for (const item of this.items) {
      item.placed = false;
      item.anchorRow = -1;
      item.anchorCol = -1;
    }
    this.selectedItemId = this.items[0]?.spec.id ?? null;
    this.statusText = "已清空重摆，重新规划收纳空间！";
    this.statusTone = "neutral";
    this.onUi?.();
  }

  private removeItemFromGrid(item: RuntimeLuggageItem): void {
    for (let r = 0; r < GRID_SIZE; r += 1) {
      const row = this.grid[r];
      if (!row) continue;
      for (let c = 0; c < GRID_SIZE; c += 1) {
        if (row[c] === item.spec.id) {
          row[c] = null;
        }
      }
    }
    item.placed = false;
    item.anchorRow = -1;
    item.anchorCol = -1;
  }

  private canFit(cells: readonly CellCoord[], anchorRow: number, anchorCol: number): boolean {
    for (const [dr, dc] of cells) {
      const nr = anchorRow + dr;
      const nc = anchorCol + dc;
      if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) return false;
      if (this.grid[nr]?.[nc] !== null) return false;
    }
    return true;
  }

  tapCell(row: number, col: number): boolean {
    if (!this.timer.syncClock()) return false;
    if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) return false;

    const existingId = this.grid[row]?.[col];
    if (existingId) {
      const existing = this.getItemById(existingId);
      if (existing) {
        this.removeItemFromGrid(existing);
        this.selectedItemId = existing.spec.id;
        this.statusText = `已取出 ${existing.spec.icon}${existing.spec.label}，可旋转或换位`;
        this.statusTone = "neutral";
        this.onUi?.();
        return true;
      }
    }

    return this.placeSelectedAt(row, col, true);
  }

  placeSelectedAt(row: number, col: number, allowSmartAnchor = false): boolean {
    if (!this.timer.syncClock()) return false;
    const item = this.getItemById(this.selectedItemId);
    if (!item || item.placed) return false;

    const cells = this.getRotatedCells(item);
    let anchorRow = row;
    let anchorCol = col;

    if (!this.canFit(cells, anchorRow, anchorCol)) {
      let fitted = false;
      if (allowSmartAnchor) {
        for (const [dr, dc] of cells) {
          const candR = row - dr;
          const candC = col - dc;
          if (this.canFit(cells, candR, candC)) {
            anchorRow = candR;
            anchorCol = candC;
            fitted = true;
            break;
          }
        }
      }
      if (!fitted) {
        this.statusText = `${item.spec.icon}${item.spec.label} 放不下这里，试试旋转或换个位置`;
        this.statusTone = "bad";
        this.onUi?.();
        return false;
      }
    }

    for (const [dr, dc] of cells) {
      const targetRow = this.grid[anchorRow + dr];
      if (targetRow) {
        targetRow[anchorCol + dc] = item.spec.id;
      }
    }
    item.placed = true;
    item.anchorRow = anchorRow;
    item.anchorCol = anchorCol;

    let itemGained = 0;
    if (!this.scoredItemIds.has(item.spec.id)) {
      this.scoredItemIds.add(item.spec.id);
      itemGained = this.timer.addScore(ITEM_PLACE_POINTS);
    }

    // Check 100% suitcase completion (16/16 cells)
    if (this.filledCellCount >= GRID_SIZE * GRID_SIZE) {
      const nextCombo = this.combo + 1;
      this.suitcasesPacked += 1;
      const bonusGained = this.timer.addScore(SUITCASE_COMPLETE_BONUS, nextCombo);
      const nextIdx = (this.puzzleIndex + 1) % LUGGAGE_PUZZLES.length;
      this.loadPuzzle(nextIdx);
      this.statusText = `拉链封箱成功 +${itemGained + bonusGained}！下一站：${this.currentPuzzle.destination}`;
      this.statusTone = "good";
      this.onUi?.();
      return true;
    }

    // Auto-select next unplaced item for fast mobile packing
    const nextUnplaced = this.items.find((it) => !it.placed);
    this.selectedItemId = nextUnplaced?.spec.id ?? null;
    this.statusText =
      itemGained > 0
        ? `装入 ${item.spec.icon}${item.spec.label} +${itemGained}（已满 ${this.filledCellCount}/16 格）`
        : `重新放好 ${item.spec.icon}${item.spec.label}（已满 ${this.filledCellCount}/16 格）`;
    this.statusTone = "good";
    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    this.timer.tick(ms);
  }

  pause(): void {
    if (this.timer.isDestroyed || this.phase !== "playing") return;
    this.timer.pause();
    this.onUi?.();
  }

  resume(): void {
    if (this.timer.isDestroyed || this.phase !== "paused") return;
    this.timer.resume();
    this.onUi?.();
  }

  reset(): void {
    if (this.timer.isDestroyed) return;
    this.suitcasesPacked = 0;
    this.loadPuzzle(0);
    this.statusText = "选择下方物品，可点击“旋转90°”后点格装入 4×4 行李箱";
    this.statusTone = "neutral";
    this.timer.reset();
    this.onUi?.();
  }

  stop(): void {
    this.timer.stop();
  }

  destroy(): void {
    this.timer.destroy();
  }
}
