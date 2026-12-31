import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  DEFAULT_TANGRAM_FIT_SKIN,
  engineParamsSchema,
  resolveTangramFitSkin,
  tangramFitEngineParamsSchema,
  tangramFitManifest,
  type TangramFitEngineParams,
  type TangramFitSkinConfig,
} from "./manifest.js";

export const TANGRAM_GRID_SIZE = 4;
export const TANGRAM_CELL_COUNT = 16;
export const MAX_TANGRAM_SCORE = 2000;
export const TANGRAM_PIECE_POINTS = 12;
export const TANGRAM_CLEAR_BONUS = 50;

export type GridCoord = readonly [number, number];

export interface TangramPieceDef {
  readonly id: string;
  readonly label: string;
  readonly color: string;
  readonly glow: string;
  readonly targetCells: readonly GridCoord[];
  readonly initialRotation: 0 | 1 | 2 | 3;
}

export interface TangramPuzzleDef {
  readonly id: string;
  readonly name: string;
  readonly pieces: readonly TangramPieceDef[];
}

export interface TangramPieceState {
  readonly def: TangramPieceDef;
  rotation: number;
  placedIndices: number[] | null;
}

export function clampTangramScore(value: number): number {
  return Math.max(0, Math.min(MAX_TANGRAM_SCORE, Math.round(value)));
}

export function coordToIndex(r: number, c: number): number {
  return r * TANGRAM_GRID_SIZE + c;
}

export function normalizeCoords(cells: readonly GridCoord[]): GridCoord[] {
  if (cells.length === 0) return [];
  let minR = Infinity;
  let minC = Infinity;
  for (const [r, c] of cells) {
    if (r < minR) minR = r;
    if (c < minC) minC = c;
  }
  return cells
    .map(([r, c]): GridCoord => [r - minR, c - minC])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

export function rotateCoordsCW(
  cells: readonly GridCoord[],
  quarterTurns = 1,
): GridCoord[] {
  const turns = ((quarterTurns % 4) + 4) % 4;
  let current = normalizeCoords(cells);
  for (let t = 0; t < turns; t += 1) {
    current = normalizeCoords(current.map(([r, c]): GridCoord => [c, -r]));
  }
  return current;
}

export function getPuzzleSilhouetteSet(puzzle: TangramPuzzleDef): Set<number> {
  const set = new Set<number>();
  for (const piece of puzzle.pieces) {
    for (const [r, c] of piece.targetCells) {
      set.add(coordToIndex(r, c));
    }
  }
  return set;
}

/**
 * Curated bank of 6 exact-solvable 4x4 Guochao geometric silhouettes.
 * Every silhouette is partitioned disjointly into 3-4 colorful polyomino tiles.
 */
export const TANGRAM_PUZZLES: readonly TangramPuzzleDef[] = [
  {
    id: "tg-01",
    name: "祥云方印",
    pieces: [
      {
        id: "p1-a",
        label: "丁字玉",
        color: "#F43F5E",
        glow: "#FB7185",
        targetCells: [
          [0, 1],
          [1, 0],
          [1, 1],
          [1, 2],
        ],
        initialRotation: 1,
      },
      {
        id: "p1-b",
        label: "曲尺金",
        color: "#F59E0B",
        glow: "#FDE047",
        targetCells: [
          [2, 0],
          [2, 1],
          [2, 2],
          [3, 0],
        ],
        initialRotation: 2,
      },
      {
        id: "p1-c",
        label: "青竹条",
        color: "#10B981",
        glow: "#34D399",
        targetCells: [
          [1, 3],
          [2, 3],
          [3, 3],
        ],
        initialRotation: 1,
      },
    ],
  },
  {
    id: "tg-02",
    name: "宫灯瑞影",
    pieces: [
      {
        id: "p2-a",
        label: "方灯芯",
        color: "#F59E0B",
        glow: "#FDE047",
        targetCells: [
          [0, 1],
          [0, 2],
          [1, 1],
          [1, 2],
        ],
        initialRotation: 0,
      },
      {
        id: "p2-b",
        label: "朱雀座",
        color: "#EC4899",
        glow: "#F472B6",
        targetCells: [
          [2, 0],
          [2, 1],
          [2, 2],
          [3, 1],
        ],
        initialRotation: 2,
      },
      {
        id: "p2-c",
        label: "碧玉流苏",
        color: "#06B6D4",
        glow: "#67E8F9",
        targetCells: [
          [1, 3],
          [2, 3],
          [3, 2],
          [3, 3],
        ],
        initialRotation: 3,
      },
    ],
  },
  {
    id: "tg-03",
    name: "宝塔檐影",
    pieces: [
      {
        id: "p3-a",
        label: "塔尖冠",
        color: "#F43F5E",
        glow: "#FDA4AF",
        targetCells: [
          [0, 1],
          [1, 0],
          [1, 1],
          [1, 2],
        ],
        initialRotation: 3,
      },
      {
        id: "p3-b",
        label: "飞檐梁",
        color: "#38BDF8",
        glow: "#7DD3FC",
        targetCells: [
          [2, 0],
          [2, 1],
          [2, 2],
        ],
        initialRotation: 1,
      },
      {
        id: "p3-c",
        label: "角亭折",
        color: "#A855F7",
        glow: "#D8B4FE",
        targetCells: [
          [2, 3],
          [3, 2],
          [3, 3],
        ],
        initialRotation: 2,
      },
      {
        id: "p3-d",
        label: "青石基",
        color: "#10B981",
        glow: "#6EE7B7",
        targetCells: [
          [3, 0],
          [3, 1],
        ],
        initialRotation: 1,
      },
    ],
  },
  {
    id: "tg-04",
    name: "玉佩菱纹",
    pieces: [
      {
        id: "p4-a",
        label: "流云折",
        color: "#F97316",
        glow: "#FDBA74",
        targetCells: [
          [0, 1],
          [0, 2],
          [1, 2],
          [1, 3],
        ],
        initialRotation: 1,
      },
      {
        id: "p4-b",
        label: "玉角扣",
        color: "#14B8A6",
        glow: "#5EEAD4",
        targetCells: [
          [1, 0],
          [1, 1],
          [2, 0],
        ],
        initialRotation: 2,
      },
      {
        id: "p4-c",
        label: "锦绣方",
        color: "#E11D48",
        glow: "#FB7185",
        targetCells: [
          [2, 1],
          [2, 2],
          [3, 1],
          [3, 2],
        ],
        initialRotation: 0,
      },
      {
        id: "p4-d",
        label: "金穗条",
        color: "#EAB308",
        glow: "#FEF08A",
        targetCells: [
          [2, 3],
          [3, 3],
        ],
        initialRotation: 1,
      },
    ],
  },
  {
    id: "tg-05",
    name: "锦鲤折翼",
    pieces: [
      {
        id: "p5-a",
        label: "锦鲤尾",
        color: "#F43F5E",
        glow: "#FB7185",
        targetCells: [
          [0, 0],
          [1, 0],
          [2, 0],
          [2, 1],
        ],
        initialRotation: 2,
      },
      {
        id: "p5-b",
        label: "祥云翼",
        color: "#FACC15",
        glow: "#FEF08A",
        targetCells: [
          [0, 1],
          [0, 2],
          [0, 3],
          [1, 2],
        ],
        initialRotation: 1,
      },
      {
        id: "p5-c",
        label: "浪花柱",
        color: "#0EA5E9",
        glow: "#7DD3FC",
        targetCells: [
          [1, 3],
          [2, 3],
          [3, 3],
        ],
        initialRotation: 1,
      },
      {
        id: "p5-d",
        label: "碧波节",
        color: "#22C55E",
        glow: "#86EFAC",
        targetCells: [
          [2, 2],
          [3, 2],
        ],
        initialRotation: 1,
      },
    ],
  },
  {
    id: "tg-06",
    name: "如意屏风",
    pieces: [
      {
        id: "p6-a",
        label: "朱漆窗",
        color: "#E11D48",
        glow: "#FDA4AF",
        targetCells: [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ],
        initialRotation: 0,
      },
      {
        id: "p6-b",
        label: "雕花框",
        color: "#8B5CF6",
        glow: "#C4B5FD",
        targetCells: [
          [0, 2],
          [0, 3],
          [1, 3],
          [2, 3],
        ],
        initialRotation: 3,
      },
      {
        id: "p6-c",
        label: "如意座",
        color: "#F59E0B",
        glow: "#FDE047",
        targetCells: [
          [2, 0],
          [2, 1],
          [2, 2],
          [3, 1],
        ],
        initialRotation: 1,
      },
      {
        id: "p6-d",
        label: "鎏金脚",
        color: "#10B981",
        glow: "#6EE7B7",
        targetCells: [
          [3, 2],
          [3, 3],
        ],
        initialRotation: 1,
      },
    ],
  },
];

export function verifyTangramPuzzlePartition(puzzle: TangramPuzzleDef): boolean {
  const seen = new Set<number>();
  for (const piece of puzzle.pieces) {
    if (piece.targetCells.length < 2) return false;
    for (const [r, c] of piece.targetCells) {
      if (r < 0 || r >= TANGRAM_GRID_SIZE || c < 0 || c >= TANGRAM_GRID_SIZE) {
        return false;
      }
      const idx = coordToIndex(r, c);
      if (seen.has(idx)) return false;
      seen.add(idx);
    }
  }
  return seen.size >= 10 && seen.size <= TANGRAM_CELL_COUNT;
}

/**
 * Finds the best valid snap placement of `pieceCells` covering `(targetRow, targetCol)`
 * completely within `silhouetteSet` and avoiding `occupiedSet`.
 */
export function findSnapPlacement(
  silhouetteSet: ReadonlySet<number>,
  occupiedSet: ReadonlySet<number>,
  pieceCells: readonly GridCoord[],
  targetRow: number,
  targetCol: number,
): number[] | null {
  const normalized = normalizeCoords(pieceCells);
  let best: { indices: number[]; dist: number; key: number } | null = null;

  for (const [anchorR, anchorC] of normalized) {
    const indices: number[] = [];
    let valid = true;
    let sumR = 0;
    let sumC = 0;
    for (const [dr, dc] of normalized) {
      const r = targetRow + dr - anchorR;
      const c = targetCol + dc - anchorC;
      if (r < 0 || r >= TANGRAM_GRID_SIZE || c < 0 || c >= TANGRAM_GRID_SIZE) {
        valid = false;
        break;
      }
      const idx = coordToIndex(r, c);
      if (!silhouetteSet.has(idx) || occupiedSet.has(idx)) {
        valid = false;
        break;
      }
      indices.push(idx);
      sumR += r;
      sumC += c;
    }
    if (!valid) continue;
    indices.sort((a, b) => a - b);
    const meanR = sumR / indices.length;
    const meanC = sumC / indices.length;
    const dist = Math.hypot(meanR - targetRow, meanC - targetCol);
    const key = indices.reduce((acc, v) => acc * 17 + v, 0);
    if (!best || dist < best.dist - 1e-6 || (Math.abs(dist - best.dist) <= 1e-6 && key < best.key)) {
      best = { indices, dist, key };
    }
  }

  return best ? best.indices : null;
}

export class TangramFitController {
  score = 0;
  combo = 0;
  elapsedMs = 0;
  puzzleIndex = 0;
  clearedCount = 0;
  pieces: TangramPieceState[] = [];
  selectedPieceId: string | null = null;
  statusMessage = "选彩块、按需旋转并轻触剪影吸附";
  phase: "idle" | "playing" | "paused" | "ended" = "idle";

  private silhouetteSet = new Set<number>();
  private scoredPieceIds = new Set<string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastWallMs: number | null = null;
  private destroyed = false;

  constructor(
    private readonly durSec: number,
    private readonly onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.loadPuzzle(0);
  }

  currentPuzzle(): TangramPuzzleDef {
    return TANGRAM_PUZZLES[this.puzzleIndex % TANGRAM_PUZZLES.length]!;
  }

  getSilhouetteSet(): ReadonlySet<number> {
    return this.silhouetteSet;
  }

  getPieceCurrentShape(piece: TangramPieceState): GridCoord[] {
    return rotateCoordsCW(piece.def.targetCells, piece.rotation);
  }

  getOccupiedMap(): Map<number, TangramPieceState> {
    const map = new Map<number, TangramPieceState>();
    for (const piece of this.pieces) {
      if (piece.placedIndices) {
        for (const idx of piece.placedIndices) {
          map.set(idx, piece);
        }
      }
    }
    return map;
  }

  private loadPuzzle(index: number): void {
    this.puzzleIndex = index % TANGRAM_PUZZLES.length;
    const puzzle = this.currentPuzzle();
    this.silhouetteSet = getPuzzleSilhouetteSet(puzzle);
    this.scoredPieceIds.clear();
    this.pieces = puzzle.pieces.map((def) => ({
      def,
      rotation: def.initialRotation,
      placedIndices: null,
    }));
    this.selectedPieceId = this.pieces[0]?.def.id ?? null;
  }

  private selectNextUnplaced(): void {
    const next = this.pieces.find((p) => p.placedIndices === null);
    this.selectedPieceId = next?.def.id ?? null;
  }

  private startInterval(): void {
    if (this.destroyed || this.timer !== null) return;
    this.lastWallMs = this.now();
    this.timer = setInterval(() => {
      if (this.destroyed || this.phase !== "playing") return;
      const cur = this.now();
      const prev = this.lastWallMs ?? cur;
      this.lastWallMs = cur;
      const wallDelta = cur - prev;
      if (Number.isFinite(wallDelta) && wallDelta > 0) {
        this.tick(wallDelta);
      }
    }, 100);
  }

  private syncWallClock(): void {
    if (this.destroyed || this.phase !== "playing" || this.lastWallMs === null) {
      return;
    }
    const cur = this.now();
    const wallDelta = cur - this.lastWallMs;
    this.lastWallMs = cur;
    if (Number.isFinite(wallDelta) && wallDelta > 0) {
      this.tick(wallDelta);
    }
  }

  start(): void {
    if (this.destroyed) return;
    this.stop();
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.clearedCount = 0;
    this.loadPuzzle(0);
    this.statusMessage = `当前剪影：${this.currentPuzzle().name}，轻触拼合`;
    this.phase = "playing";
    const totalMs = Math.max(1, this.durSec * 1000);
    this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 });
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.startInterval();
    this.onUi?.();
  }

  selectPiece(pieceId: string): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    const piece = this.pieces.find((p) => p.def.id === pieceId);
    if (!piece || piece.placedIndices !== null) return false;
    this.selectedPieceId = pieceId;
    this.statusMessage = `已选中「${piece.def.label}」，可旋转或轻触剪影`;
    this.onUi?.();
    return true;
  }

  rotateSelected(): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing" || !this.selectedPieceId) return false;
    const piece = this.pieces.find((p) => p.def.id === this.selectedPieceId);
    if (!piece || piece.placedIndices !== null) return false;
    piece.rotation = (piece.rotation + 1) % 4;
    this.statusMessage = `「${piece.def.label}」顺时针旋转 90°`;
    this.onUi?.();
    return true;
  }

  tapBoardCell(index: number): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    if (index < 0 || index >= TANGRAM_CELL_COUNT) return false;

    const occupied = this.getOccupiedMap();
    const existing = occupied.get(index);
    if (existing) {
      existing.placedIndices = null;
      this.selectedPieceId = existing.def.id;
      this.statusMessage = `已取回「${existing.def.label}」，可重新摆放`;
      this.onUi?.();
      return true;
    }

    if (!this.silhouetteSet.has(index)) {
      this.statusMessage = "请点选金色虚线内的剪影格";
      this.onUi?.();
      return false;
    }

    const piece = this.pieces.find(
      (p) => p.def.id === this.selectedPieceId && p.placedIndices === null,
    );
    if (!piece) {
      this.selectNextUnplaced();
      this.onUi?.();
      return false;
    }

    const occupiedSet = new Set<number>(occupied.keys());
    const shape = this.getPieceCurrentShape(piece);
    const targetRow = Math.floor(index / TANGRAM_GRID_SIZE);
    const targetCol = index % TANGRAM_GRID_SIZE;
    const snap = findSnapPlacement(
      this.silhouetteSet,
      occupiedSet,
      shape,
      targetRow,
      targetCol,
    );

    if (!snap) {
      this.statusMessage = "角度或位置不匹配，试试点击「旋转」";
      this.onUi?.();
      return false;
    }

    piece.placedIndices = snap;
    let gained = 0;
    if (!this.scoredPieceIds.has(piece.def.id)) {
      this.scoredPieceIds.add(piece.def.id);
      gained += TANGRAM_PIECE_POINTS;
    }

    const allPlaced = this.pieces.every((p) => p.placedIndices !== null);
    const filledCount = this.getOccupiedMap().size;
    if (allPlaced && filledCount === this.silhouetteSet.size) {
      this.clearedCount += 1;
      this.combo += 1;
      const comboBonus = Math.min(20, (this.combo - 1) * 5);
      gained += TANGRAM_CLEAR_BONUS + comboBonus;
      const solvedName = this.currentPuzzle().name;
      this.loadPuzzle(this.puzzleIndex + 1);
      this.statusMessage = `「${solvedName}」完美拼合 +${gained}！`;
    } else {
      this.selectNextUnplaced();
      this.statusMessage = `拼入「${piece.def.label}」${gained > 0 ? ` +${gained}` : ""}`;
    }

    if (gained > 0) {
      const nextScore = clampTangramScore(this.score + gained);
      const delta = nextScore - this.score;
      this.score = nextScore;
      this.onEmit({
        kind: "score",
        score: this.score,
        delta,
        combo: this.combo,
      });
    }

    this.onUi?.();
    return true;
  }

  resetCurrentPuzzle(): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    const hadCombo = this.combo > 0;
    for (const piece of this.pieces) {
      piece.placedIndices = null;
      piece.rotation = piece.def.initialRotation;
    }
    this.combo = 0;
    this.selectedPieceId = this.pieces[0]?.def.id ?? null;
    this.statusMessage = `已重置「${this.currentPuzzle().name}」`;
    if (hadCombo) {
      this.onEmit({ kind: "score", score: this.score, delta: 0, combo: 0 });
    }
    this.onUi?.();
    return true;
  }

  tick(ms: number): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.elapsedMs += ms;
    const totalMs = Math.max(1, this.durSec * 1000);
    const clampedElapsed = Math.min(totalMs, this.elapsedMs);
    this.onEmit({
      kind: "progress",
      remainingMs: Math.max(0, totalMs - clampedElapsed),
      elapsedMs: clampedElapsed,
      progress: Math.min(1, clampedElapsed / totalMs),
    });
    if (this.elapsedMs >= totalMs) {
      this.elapsedMs = totalMs;
      this.phase = "ended";
      this.stop();
      this.onEmit({
        kind: "finish",
        score: this.score,
        durationMs: totalMs,
        metrics: { clearedSilhouettes: this.clearedCount },
      });
      this.onUi?.();
    }
  }

  pause(): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.syncWallClock();
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.stop();
    this.onUi?.();
  }

  resume(): void {
    if (this.destroyed || this.phase !== "paused") return;
    this.phase = "playing";
    this.startInterval();
    this.onUi?.();
  }

  reset(): void {
    if (this.destroyed) return;
    this.stop();
    this.phase = "idle";
    this.score = 0;
    this.combo = 0;
    this.elapsedMs = 0;
    this.clearedCount = 0;
    this.loadPuzzle(0);
    this.statusMessage = "选彩块、按需旋转并轻触剪影吸附";
    this.onUi?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.lastWallMs = null;
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
  }
}

export const tangramFitModule: GameModule = {
  manifest: tangramFitManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: TangramFitSkinConfig = resolveTangramFitSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "tangram-fit";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:8px 12px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:304px;display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:800;";
    const titlePill = doc.createElement("span");
    const progressPill = doc.createElement("span");
    topBar.appendChild(titlePill);
    topBar.appendChild(progressPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const actionsRow = doc.createElement("div");
    actionsRow.style.cssText =
      "width:100%;max-width:304px;display:flex;align-items:center;justify-content:center;gap:10px;";
    const rotateBtn = doc.createElement("button");
    rotateBtn.type = "button";
    rotateBtn.dataset["action"] = "rotate";
    rotateBtn.textContent = "↻ 旋转";
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-puzzle";
    resetBtn.textContent = "↺ 重置";
    actionsRow.appendChild(rotateBtn);
    actionsRow.appendChild(resetBtn);

    const tray = doc.createElement("div");
    tray.dataset["role"] = "piece-tray";
    tray.style.cssText =
      "width:100%;max-width:304px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:nowrap;";

    const sync = () => {
      const puzzle = ctrl.currentPuzzle();
      const silhouette = ctrl.getSilhouetteSet();
      const occupied = ctrl.getOccupiedMap();

      titlePill.textContent = `第 ${ctrl.clearedCount + 1} 影 · ${puzzle.name}`;
      titlePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(23,7,24,0.84);border:1px solid ${skin.themePrimary};color:#FFFBEB;`;

      progressPill.textContent = `拼合 ${occupied.size}/${silhouette.size} 格`;
      progressPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(23,7,24,0.84);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `display:grid;grid-template-columns:repeat(4,48px);grid-template-rows:repeat(4,48px);gap:5px;padding:9px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 12px 28px rgba(0,0,0,0.48);`;
      boardFrame.textContent = "";

      for (let i = 0; i < TANGRAM_CELL_COUNT; i += 1) {
        const inSilhouette = silhouette.has(i);
        const placedPiece = occupied.get(i);
        const r = Math.floor(i / TANGRAM_GRID_SIZE);
        const c = i % TANGRAM_GRID_SIZE;

        const cell = doc.createElement("button");
        cell.type = "button";
        cell.dataset["cellIndex"] = String(i);
        cell.dataset["silhouette"] = inSilhouette ? "1" : "0";
        cell.setAttribute(
          "aria-label",
          `第${r + 1}行第${c + 1}列${placedPiece ? placedPiece.def.label : inSilhouette ? "目标剪影格" : "背景格"}`,
        );

        if (placedPiece) {
          cell.style.cssText = `width:48px;height:48px;border-radius:10px;border:2px solid #FFFBEB;background:linear-gradient(145deg,${placedPiece.def.glow},${placedPiece.def.color});box-shadow:0 0 10px ${placedPiece.def.glow}88;cursor:pointer;padding:0;`;
        } else if (inSilhouette) {
          cell.style.cssText = `width:48px;height:48px;border-radius:10px;border:2px dashed ${skin.accentColor}B3;background:rgba(253,224,71,0.12);cursor:pointer;padding:0;`;
        } else {
          cell.style.cssText = `width:48px;height:48px;border-radius:10px;border:1px solid rgba(255,255,255,0.06);background:rgba(0,0,0,0.28);cursor:default;padding:0;`;
        }

        if (inSilhouette) {
          cell.addEventListener("click", () => ctrl.tapBoardCell(i));
        }
        boardFrame.appendChild(cell);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      rotateBtn.style.cssText = `height:34px;padding:0 18px;border-radius:999px;border:2px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themePrimary},${skin.themeBgTop});color:#FFFBEB;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 6px 14px rgba(0,0,0,0.34);`;
      resetBtn.style.cssText = `height:34px;padding:0 14px;border-radius:999px;border:1px solid ${skin.themePrimary};background:rgba(23,7,24,0.8);color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;

      tray.textContent = "";
      for (const piece of ctrl.pieces) {
        const isPlaced = piece.placedIndices !== null;
        const isSelected = ctrl.selectedPieceId === piece.def.id && !isPlaced;
        const shape = ctrl.getPieceCurrentShape(piece);
        let maxR = 0;
        let maxC = 0;
        for (const [r, c] of shape) {
          if (r > maxR) maxR = r;
          if (c > maxC) maxC = c;
        }
        const rows = maxR + 1;
        const cols = maxC + 1;
        const cellSet = new Set(shape.map(([r, c]) => `${r},${c}`));

        const card = doc.createElement("button");
        card.type = "button";
        card.dataset["pieceId"] = piece.def.id;
        card.disabled = isPlaced;
        card.setAttribute("aria-label", `选择彩块${piece.def.label}`);
        card.style.cssText = `flex:1;min-width:64px;max-width:74px;height:68px;border-radius:14px;border:${isSelected ? `2px solid ${skin.accentColor}` : `1px solid ${skin.themePrimary}88`};background:${isSelected ? `${skin.themePrimary}55` : "rgba(23,7,24,0.82)"};opacity:${isPlaced ? "0.32" : "1"};cursor:${isPlaced ? "default" : "pointer"};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:4px;box-shadow:${isSelected ? `0 0 14px ${skin.accentColor}66` : "none"};`;

        const mini = doc.createElement("div");
        mini.style.cssText = `display:grid;grid-template-columns:repeat(${cols},11px);grid-template-rows:repeat(${rows},11px);gap:2px;`;
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            const sq = doc.createElement("span");
            const filled = cellSet.has(`${r},${c}`);
            sq.style.cssText = filled
              ? `width:11px;height:11px;border-radius:3px;background:linear-gradient(145deg,${piece.def.glow},${piece.def.color});display:block;`
              : "width:11px;height:11px;display:block;";
            mini.appendChild(sq);
          }
        }
        card.appendChild(mini);

        const cap = doc.createElement("span");
        cap.textContent = isPlaced ? "已拼" : piece.def.label;
        cap.style.cssText = `font-size:10px;font-weight:800;color:${isSelected ? skin.accentColor : "#F1F5F9"};`;
        card.appendChild(cap);

        if (!isPlaced) {
          card.addEventListener("click", () => ctrl.selectPiece(piece.def.id));
        }
        tray.appendChild(card);
      }
    };

    const ctrl = new TangramFitController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    rotateBtn.addEventListener("click", () => ctrl.rotateSelected());
    resetBtn.addEventListener("click", () => ctrl.resetCurrentPuzzle());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R" || event.key === " ") {
        event.preventDefault();
        ctrl.rotateSelected();
      }
    };
    doc.addEventListener("keydown", onKeyDown);

    root.appendChild(topBar);
    root.appendChild(boardFrame);
    root.appendChild(statusLine);
    root.appendChild(actionsRow);
    root.appendChild(tray);
    ctx.container.textContent = "";
    ctx.container.appendChild(root);
    sync();

    let destroyed = false;

    return {
      start: () => {
        if (!destroyed) ctrl.start();
      },
      pause: () => {
        if (!destroyed) ctrl.pause();
      },
      resume: () => {
        if (!destroyed) ctrl.resume();
      },
      reset: () => {
        if (!destroyed) ctrl.reset();
      },
      setMuted: () => {},
      applySkin: (nextSkin) => {
        if (destroyed) return;
        skin = resolveTangramFitSkin(nextSkin);
        sync();
      },
      dispatch: (_command: ShellCommand) => {},
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        doc.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_TANGRAM_FIT_SKIN,
  engineParamsSchema,
  resolveTangramFitSkin,
  tangramFitEngineParamsSchema,
  tangramFitManifest,
  type TangramFitEngineParams,
  type TangramFitSkinConfig,
};
