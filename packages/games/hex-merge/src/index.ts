import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  bindSkinCssVars,
  createScoreTimer,
  type DomScoreTimer,
  type ScoreTimerPhase,
} from "@h5-games/dom-kit";
import {
  DEFAULT_HEX_MERGE_SKIN,
  engineParamsSchema,
  hexMergeEngineParamsSchema,
  hexMergeManifest,
  resolveHexMergeSkin,
  type HexMergeEngineParams,
  type HexMergeSkinConfig,
} from "./manifest.js";

export const HEX_RADIUS = 2;
export const HEX_CELL_COUNT = 19;
export const MAX_HEX_MERGE_SCORE = 2000;
export const HEX_SCORE_UNIT = 5;
export const HEX_COMBO_BONUS_STEP = 5;
export const HEX_COMBO_BONUS_CAP = 25;

export interface HexCoord {
  readonly index: number;
  readonly q: number;
  readonly r: number;
  readonly rowIndex: number;
}

const AXIAL_DIRECTIONS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

function buildHexGrid(): {
  readonly cells: readonly HexCoord[];
  readonly rows: readonly (readonly number[])[];
  readonly neighbors: readonly (readonly number[])[];
} {
  const cells: HexCoord[] = [];
  const rows: number[][] = [];
  const coordToIndex = new Map<string, number>();

  for (let r = -HEX_RADIUS; r <= HEX_RADIUS; r += 1) {
    const rowIndex = r + HEX_RADIUS;
    const row: number[] = [];
    const qMin = Math.max(-HEX_RADIUS, -r - HEX_RADIUS);
    const qMax = Math.min(HEX_RADIUS, -r + HEX_RADIUS);
    for (let q = qMin; q <= qMax; q += 1) {
      const index = cells.length;
      cells.push({ index, q, r, rowIndex });
      row.push(index);
      coordToIndex.set(`${q},${r}`, index);
    }
    rows.push(row);
  }

  const neighbors: number[][] = cells.map((cell) => {
    const list: number[] = [];
    for (const [dq, dr] of AXIAL_DIRECTIONS) {
      const idx = coordToIndex.get(`${cell.q + dq},${cell.r + dr}`);
      if (idx !== undefined) {
        list.push(idx);
      }
    }
    return list.sort((a, b) => a - b);
  });

  return { cells, rows, neighbors };
}

const GRID = buildHexGrid();
export const HEX_CELLS: readonly HexCoord[] = GRID.cells;
export const HEX_ROWS: readonly (readonly number[])[] = GRID.rows;
export const HEX_NEIGHBORS: readonly (readonly number[])[] = GRID.neighbors;

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampHexMergeScore(value: number): number {
  return Math.max(0, Math.min(MAX_HEX_MERGE_SCORE, Math.round(value)));
}

export function rollHexSpawnTier(rng: () => number): number {
  const v = rng();
  if (v < 0.56) return 1;
  if (v < 0.88) return 2;
  return 3;
}

export function findHexCluster(
  board: readonly number[],
  startIndex: number,
): number[] {
  if (startIndex < 0 || startIndex >= HEX_CELL_COUNT || board.length !== HEX_CELL_COUNT) {
    return [];
  }
  const targetTier = board[startIndex];
  if (targetTier === undefined || targetTier <= 0) return [];

  const visited = new Set<number>([startIndex]);
  const queue: number[] = [startIndex];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const adj = HEX_NEIGHBORS[curr] ?? [];
    for (const next of adj) {
      if (!visited.has(next) && board[next] === targetTier) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return [...visited].sort((a, b) => a - b);
}

export function hasMergeableHexCluster(board: readonly number[]): boolean {
  if (board.length !== HEX_CELL_COUNT) return false;
  for (let i = 0; i < HEX_CELL_COUNT; i += 1) {
    const tier = board[i];
    if (tier === undefined || tier <= 0) continue;
    const adj = HEX_NEIGHBORS[i] ?? [];
    for (const next of adj) {
      if (board[next] === tier) {
        return true;
      }
    }
  }
  return false;
}

export function generateSolvableHexBoard(rng: () => number): number[] {
  const board = Array.from({ length: HEX_CELL_COUNT }, () => rollHexSpawnTier(rng));
  if (!hasMergeableHexCluster(board)) {
    const centerNeighbors = HEX_NEIGHBORS[9] ?? [0];
    const partner = centerNeighbors[0] ?? 0;
    board[partner] = board[9] ?? 1;
  }
  return board;
}

export interface HexMergeOutcome {
  readonly merged: boolean;
  readonly board: number[];
  readonly cluster: readonly number[];
  readonly mergedFromTier: number;
  readonly mergedToTier: number;
  readonly basePoints: number;
  readonly hasAvailableMove: boolean;
}

export function applyHexClusterMerge(
  board: readonly number[],
  clickedIndex: number,
  rng: () => number,
): HexMergeOutcome {
  const cluster = findHexCluster(board, clickedIndex);
  if (cluster.length < 2) {
    return {
      merged: false,
      board: [...board],
      cluster,
      mergedFromTier: board[clickedIndex] ?? 0,
      mergedToTier: board[clickedIndex] ?? 0,
      basePoints: 0,
      hasAvailableMove: hasMergeableHexCluster(board),
    };
  }

  const fromTier = board[clickedIndex]!;
  const toTier = fromTier + 1;
  const nextBoard = [...board];
  nextBoard[clickedIndex] = toTier;
  for (const idx of cluster) {
    if (idx !== clickedIndex) {
      nextBoard[idx] = rollHexSpawnTier(rng);
    }
  }

  return {
    merged: true,
    board: nextBoard,
    cluster,
    mergedFromTier: fromTier,
    mergedToTier: toTier,
    basePoints: fromTier * cluster.length * HEX_SCORE_UNIT,
    hasAvailableMove: hasMergeableHexCluster(nextBoard),
  };
}

const TIER_VISUALS: readonly { readonly glyph: string; readonly bg: string; readonly text: string }[] = [
  { glyph: "◆", bg: "#92400E", text: "#FEF3C7" },
  { glyph: "◈", bg: "#D97706", text: "#FFFBEB" },
  { glyph: "❖", bg: "#0284C7", text: "#E0F2FE" },
  { glyph: "✦", bg: "#0D9488", text: "#CCFBF1" },
  { glyph: "✧", bg: "#7C3AED", text: "#EDE9FE" },
  { glyph: "★", bg: "#DB2777", text: "#FCE7F3" },
  { glyph: "♛", bg: "#E11D48", text: "#FFF1F2" },
  { glyph: "❂", bg: "#CA8A04", text: "#FEF9C3" },
];

export class HexMergeController {
  board: number[] = [];
  mergesCount = 0;
  highestTier = 1;
  shufflesCount = 0;
  hasAvailableMove = true;
  lastMergedIndex: number | null = null;
  statusMessage = "点击相连的同阶六边宝石，合成更高阶宝钻";

  private rng: () => number;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 2026136,
    now: () => number = () => Date.now(),
  ) {
    this.rng = createMulberry32(this.baseSeed);
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_HEX_MERGE_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({
        mergesCount: this.mergesCount,
        highestTier: this.highestTier,
      }),
      onFinish: () => this.onUi?.(),
    });
    this.initFreshBoard();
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

  private initFreshBoard(): void {
    this.board = generateSolvableHexBoard(this.rng);
    this.highestTier = Math.max(1, ...this.board);
    this.hasAvailableMove = hasMergeableHexCluster(this.board);
    this.lastMergedIndex = null;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.rng = createMulberry32(this.baseSeed);
    this.mergesCount = 0;
    this.shufflesCount = 0;
    this.initFreshBoard();
    this.statusMessage = "点击 ≥2 格相连同阶宝石，连锁合成冲击高阶！";
    this.timer.start();
    this.onUi?.();
  }

  tapCell(index: number): boolean {
    if (!this.timer.syncClock()) return false;
    const outcome = applyHexClusterMerge(this.board, index, this.rng);
    if (!outcome.merged) {
      this.statusMessage = "需点击至少 2 格相连的同阶宝石";
      this.onUi?.();
      return false;
    }

    this.board = outcome.board;
    this.mergesCount += 1;
    this.highestTier = Math.max(this.highestTier, outcome.mergedToTier);
    this.hasAvailableMove = outcome.hasAvailableMove;
    this.lastMergedIndex = index;

    const nextCombo = this.combo + 1;
    const comboBonus = Math.min(
      HEX_COMBO_BONUS_CAP,
      Math.max(0, nextCombo - 1) * HEX_COMBO_BONUS_STEP,
    );
    const gained = outcome.basePoints + comboBonus;

    this.statusMessage = outcome.hasAvailableMove
      ? `${outcome.cluster.length} 连合成 Lv.${outcome.mergedToTier} +${gained}！`
      : `合成 Lv.${outcome.mergedToTier} +${gained}！已无相邻对，点击洗牌继续`;

    this.timer.addScore(gained, nextCombo, { syncClock: false });
    this.onUi?.();
    return true;
  }

  shuffleBoard(): boolean {
    if (!this.timer.syncClock()) return false;
    const wasDeadlocked = !this.hasAvailableMove;
    this.shufflesCount += 1;
    this.board = generateSolvableHexBoard(this.rng);
    this.hasAvailableMove = hasMergeableHexCluster(this.board);
    this.lastMergedIndex = null;
    if (wasDeadlocked) {
      this.statusMessage = "无解自动洗牌完成，继续冲刺合成！";
    } else {
      this.statusMessage = "已重排蜂巢棋盘，寻找大块同阶连通区";
      this.timer.resetCombo({ emit: true, syncClock: false });
    }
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
    this.rng = createMulberry32(this.baseSeed);
    this.mergesCount = 0;
    this.shufflesCount = 0;
    this.initFreshBoard();
    this.statusMessage = "点击相连的同阶六边宝石，合成更高阶宝钻";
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

export const hexMergeModule: GameModule = {
  manifest: hexMergeManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: HexMergeSkinConfig = resolveHexMergeSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "hex-merge";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:8px 12px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:304px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const tierPill = doc.createElement("span");
    const mergePill = doc.createElement("span");
    topBar.appendChild(tierPill);
    topBar.appendChild(mergePill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:304px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const hintPill = doc.createElement("span");
    const shuffleBtn = doc.createElement("button");
    shuffleBtn.type = "button";
    shuffleBtn.dataset["action"] = "shuffle-board";
    shuffleBtn.textContent = "↺ 洗牌重排";
    controlsRow.appendChild(hintPill);
    controlsRow.appendChild(shuffleBtn);

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const deadlocked = !ctrl.hasAvailableMove;

      tierPill.textContent = `最高阶 Lv.${ctrl.highestTier}`;
      tierPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(18,9,5,0.86);border:1px solid ${skin.themePrimary};color:#FEF3C7;`;

      mergePill.textContent = `已合成 ${ctrl.mergesCount} 次`;
      mergePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(18,9,5,0.86);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px 10px;border-radius:20px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.5),0 0 22px ${skin.themePrimary}33;`;
      boardFrame.textContent = "";

      for (let rowIdx = 0; rowIdx < HEX_ROWS.length; rowIdx += 1) {
        const rowIndices = HEX_ROWS[rowIdx] ?? [];
        const rowEl = doc.createElement("div");
        rowEl.style.cssText = `display:flex;align-items:center;justify-content:center;gap:4px;margin-top:${rowIdx === 0 ? 0 : -8}px;`;

        for (const cellIdx of rowIndices) {
          const tier = ctrl.board[cellIdx] ?? 1;
          const cluster = findHexCluster(ctrl.board, cellIdx);
          const mergeable = cluster.length >= 2;
          const isRecent = ctrl.lastMergedIndex === cellIdx;
          const visual =
            TIER_VISUALS[(tier - 1) % TIER_VISUALS.length] ?? TIER_VISUALS[0]!;
          const tileBg =
            tier === 1
              ? `linear-gradient(145deg,${skin.themePrimary}DD,${skin.themeBgTop})`
              : tier === 2
                ? `linear-gradient(145deg,${skin.accentColor}DD,#0369A1)`
                : `linear-gradient(145deg,${visual.bg},${skin.themeBgBottom})`;

          const tile = doc.createElement("button");
          tile.type = "button";
          tile.dataset["cellIndex"] = String(cellIdx);
          tile.dataset["tier"] = String(tier);
          tile.dataset["mergeable"] = mergeable ? "1" : "0";
          tile.setAttribute(
            "aria-label",
            `蜂巢格${cellIdx + 1} ${tier}阶宝石${mergeable ? `，${cluster.length}格相连可合成` : "，孤立不可合成"}`,
          );
          tile.style.cssText = `width:50px;height:56px;border:none;padding:0;clip-path:polygon(50% 0%,96% 25%,96% 75%,50% 100%,4% 75%,4% 25%);background:${tileBg};color:${visual.text};display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;cursor:${mergeable ? "pointer" : "default"};opacity:${mergeable ? "1" : "0.62"};filter:${isRecent ? `drop-shadow(0 0 8px ${skin.accentColor})` : mergeable ? `drop-shadow(0 0 3px ${skin.themePrimary}88)` : "none"};font-weight:900;transition:transform 0.1s ease;`;

          const glyphSpan = doc.createElement("span");
          glyphSpan.textContent = visual.glyph;
          glyphSpan.style.cssText = `font-size:15px;color:${isRecent ? "#FFFFFF" : skin.accentColor};`;

          const numSpan = doc.createElement("span");
          numSpan.textContent = `Lv.${tier}`;
          numSpan.style.cssText = "font-size:11px;font-weight:900;color:#FFFBEB;";

          tile.appendChild(glyphSpan);
          tile.appendChild(numSpan);
          tile.addEventListener("click", () => ctrl.tapCell(cellIdx));
          rowEl.appendChild(tile);
        }
        boardFrame.appendChild(rowEl);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = deadlocked ? "#FDA4AF" : skin.accentColor;

      hintPill.textContent = deadlocked
        ? "无相邻同阶块 · 免费洗牌"
        : "规则：同阶×连数×5 + 连击加分";
      hintPill.style.cssText = `padding:5px 10px;border-radius:999px;background:rgba(18,9,5,0.8);border:1px solid rgba(255,255,255,0.16);color:#E2E8F0;font-size:10px;font-weight:700;`;

      shuffleBtn.style.cssText = deadlocked
        ? `height:32px;padding:0 14px;border-radius:999px;border:2px solid #FB7185;background:linear-gradient(135deg,#E11D48,${skin.themePrimary});color:#FFFBEB;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 0 14px rgba(251,113,133,0.65);`
        : `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;
    };

    const ctrl = new HexMergeController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    shuffleBtn.addEventListener("click", () => ctrl.shuffleBoard());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.shuffleBoard();
      }
    };
    doc.addEventListener("keydown", onKeyDown);

    root.appendChild(topBar);
    root.appendChild(boardFrame);
    root.appendChild(statusLine);
    root.appendChild(controlsRow);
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
        skin = resolveHexMergeSkin(nextSkin);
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
  DEFAULT_HEX_MERGE_SKIN,
  engineParamsSchema,
  hexMergeEngineParamsSchema,
  hexMergeManifest,
  resolveHexMergeSkin,
  type HexMergeEngineParams,
  type HexMergeSkinConfig,
};
