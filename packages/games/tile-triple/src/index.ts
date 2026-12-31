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
  DEFAULT_TILE_TRIPLE_SKIN,
  engineParamsSchema,
  resolveTileTripleSkin,
  tileTripleEngineParamsSchema,
  tileTripleManifest,
  type TileTripleEngineParams,
  type TileTripleSkinConfig,
} from "./manifest.js";

export const TILE_TRIPLE_BOARD_COUNT = 27;
export const TILE_TRIPLE_TRAY_CAPACITY = 7;
export const MAX_TILE_TRIPLE_SCORE = 2000;
export const TILE_TRIPLE_MATCH_BASE = 30;
export const TILE_TRIPLE_COMBO_STEP = 5;
export const TILE_TRIPLE_MAX_COMBO_BONUS = 25;
export const TILE_TRIPLE_CLEAR_BONUS = 50;

export interface TileTripleSymbolSpec {
  readonly glyph: string;
  readonly name: string;
  readonly color: string;
  readonly tint: string;
}

export const TILE_TRIPLE_SYMBOLS: readonly TileTripleSymbolSpec[] = [
  { glyph: "福", name: "祥福", color: "#DC2626", tint: "#FEE2E2" },
  { glyph: "禄", name: "青禄", color: "#059669", tint: "#D1FAE5" },
  { glyph: "寿", name: "金寿", color: "#B45309", tint: "#FEF3C7" },
  { glyph: "喜", name: "绯喜", color: "#DB2777", tint: "#FCE7F3" },
  { glyph: "财", name: "紫财", color: "#7C3AED", tint: "#EDE9FE" },
  { glyph: "吉", name: "苍吉", color: "#0284C7", tint: "#E0F2FE" },
];

export interface TileTripleSlot {
  readonly id: number;
  readonly layer: 0 | 1 | 2;
  readonly gx: number;
  readonly gy: number;
}

export type TileTripleState = "board" | "tray" | "cleared";

export interface TileTripleItem extends TileTripleSlot {
  readonly symbolIndex: number;
  readonly state: TileTripleState;
}

function buildThreeLayerSlots(): readonly TileTripleSlot[] {
  const slots: TileTripleSlot[] = [];
  let id = 0;
  // Layer 0 (bottom, 12 tiles): 4x3 at gx={0,2,4,6}, gy={0,2,4}
  for (const gy of [0, 2, 4]) {
    for (const gx of [0, 2, 4, 6]) {
      slots.push({ id, layer: 0, gx, gy });
      id += 1;
    }
  }
  // Layer 1 (middle, 9 tiles): 3x3 at gx={1,3,5}, gy={0,2,4}
  for (const gy of [0, 2, 4]) {
    for (const gx of [1, 3, 5]) {
      slots.push({ id, layer: 1, gx, gy });
      id += 1;
    }
  }
  // Layer 2 (top, 6 tiles): 3x2 at gx={1,3,5}, gy={1,3}
  for (const gy of [1, 3]) {
    for (const gx of [1, 3, 5]) {
      slots.push({ id, layer: 2, gx, gy });
      id += 1;
    }
  }
  return slots;
}

export const TILE_TRIPLE_SLOTS: readonly TileTripleSlot[] = buildThreeLayerSlots();

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function clampTileTripleScore(value: number): number {
  return Math.max(0, Math.min(MAX_TILE_TRIPLE_SCORE, Math.round(value)));
}

export function isTileTripleFree(
  tiles: readonly TileTripleItem[],
  tileId: number,
): boolean {
  const target = tiles.find((t) => t.id === tileId && t.state === "board");
  if (!target) return false;
  for (const other of tiles) {
    if (other.state !== "board" || other.id === target.id) continue;
    if (
      other.layer > target.layer &&
      Math.abs(other.gx - target.gx) < 2 &&
      Math.abs(other.gy - target.gy) < 2
    ) {
      return false;
    }
  }
  return true;
}

export function dealTileTripleBoard(seed: number): TileTripleItem[] {
  const rng = createMulberry32(seed);
  const symbolOrder = shuffleInPlace([0, 1, 2, 3, 4, 5], rng);
  // 9 triples (27 tiles): first 3 symbols get 2 triples, next 3 symbols get 1 triple
  const s0 = symbolOrder[0]!;
  const s1 = symbolOrder[1]!;
  const s2 = symbolOrder[2]!;
  const s3 = symbolOrder[3]!;
  const s4 = symbolOrder[4]!;
  const s5 = symbolOrder[5]!;

  // Guarantee top Layer 2 (6 tiles) contains a complete triple (s0 x3) + 2x s1 + 1x s2 for immediate momentum
  const layer2Symbols = shuffleInPlace([s0, s0, s0, s1, s1, s2], rng);

  // Remaining 21 tiles = 1x s1, 2x s2, 3x s0, 3x s1, 3x s2, 3x s3, 3x s4, 3x s5
  const lowerPool = shuffleInPlace(
    [
      s1, s2, s2,
      s0, s0, s0,
      s1, s1, s1,
      s2, s2, s2,
      s3, s3, s3,
      s4, s4, s4,
      s5, s5, s5,
    ],
    rng,
  );

  // Put the completing s1 & s2 tiles into Layer 1 so Layer 1 immediately resolves pairs left from Layer 2
  const layer1Symbols = shuffleInPlace(lowerPool.slice(0, 9), rng);
  const layer0Symbols = shuffleInPlace(lowerPool.slice(9, 21), rng);

  let i0 = 0;
  let i1 = 0;
  let i2 = 0;

  return TILE_TRIPLE_SLOTS.map((slot) => {
    const symbolIndex =
      slot.layer === 2
        ? layer2Symbols[i2++]!
        : slot.layer === 1
          ? layer1Symbols[i1++]!
          : layer0Symbols[i0++]!;
    return {
      ...slot,
      symbolIndex,
      state: "board",
    };
  });
}

export function insertTileIntoTray(
  tray: readonly number[],
  tilesById: ReadonlyMap<number, TileTripleItem>,
  newTileId: number,
): number[] {
  const newSym = tilesById.get(newTileId)?.symbolIndex;
  if (newSym === undefined) return [...tray, newTileId];

  let lastMatchIdx = -1;
  for (let i = 0; i < tray.length; i += 1) {
    if (tilesById.get(tray[i]!)?.symbolIndex === newSym) {
      lastMatchIdx = i;
    }
  }
  const next = [...tray];
  if (lastMatchIdx >= 0) {
    next.splice(lastMatchIdx + 1, 0, newTileId);
  } else {
    next.push(newTileId);
  }
  return next;
}

export class TileTripleController {
  boardNumber = 1;
  clearedBoards = 0;
  matchedTriples = 0;
  tiles: TileTripleItem[] = [];
  trayIds: number[] = [];
  undoStack: number[] = [];
  statusMessage = "点击顶层未被压盖的国潮花牌，凑齐 3 张同花色自动消除！";

  private dealCounter = 0;
  private rng: () => number;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 2026159,
    now: () => number = () => Date.now(),
  ) {
    this.rng = createMulberry32(this.baseSeed);
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_TILE_TRIPLE_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({
        clearedBoards: this.clearedBoards,
        matchedTriples: this.matchedTriples,
      }),
      onFinish: () => this.onUi?.(),
    });
    this.dealFreshBoard();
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

  remainingBoardCount(): number {
    let count = 0;
    for (const t of this.tiles) {
      if (t.state === "board") count += 1;
    }
    return count;
  }

  private dealFreshBoard(): void {
    this.tiles = dealTileTripleBoard(this.baseSeed + this.dealCounter * 7919);
    this.dealCounter += 1;
    this.trayIds = [];
    this.undoStack = [];
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.rng = createMulberry32(this.baseSeed + 577);
    this.boardNumber = 1;
    this.clearedBoards = 0;
    this.matchedTriples = 0;
    this.dealCounter = 0;
    this.dealFreshBoard();
    this.statusMessage = "第 1 台国潮叠牌 · 三连清槽，越快连消分越高！";
    this.timer.start();
    this.onUi?.();
  }

  tapTile(tileId: number): boolean {
    if (!this.timer.syncClock()) return false;
    const tile = this.tiles.find((t) => t.id === tileId && t.state === "board");
    if (!tile) return false;
    if (!isTileTripleFree(this.tiles, tileId)) {
      this.statusMessage = "该牌被上层叠牌压住，请先取走上方亮牌";
      this.onUi?.();
      return false;
    }

    const updatedTiles = this.tiles.map((t) =>
      t.id === tileId ? { ...t, state: "tray" as const } : t,
    );
    const byId = new Map(updatedTiles.map((t) => [t.id, t]));
    const nextTray = insertTileIntoTray(this.trayIds, byId, tileId);

    // Check for 3-of-a-kind of tile.symbolIndex in tray
    const matchingIds = nextTray.filter(
      (id) => byId.get(id)?.symbolIndex === tile.symbolIndex,
    );

    if (matchingIds.length >= 3) {
      const toClear = new Set(matchingIds.slice(0, 3));
      this.tiles = updatedTiles.map((t) =>
        toClear.has(t.id) ? { ...t, state: "cleared" as const } : t,
      );
      this.trayIds = nextTray.filter((id) => !toClear.has(id));
      this.undoStack = this.undoStack.filter((id) => !toClear.has(id));
      this.matchedTriples += 1;

      const nextCombo = this.combo + 1;
      const comboBonus = Math.min(
        TILE_TRIPLE_MAX_COMBO_BONUS,
        Math.max(0, nextCombo - 1) * TILE_TRIPLE_COMBO_STEP,
      );
      let gained = TILE_TRIPLE_MATCH_BASE + comboBonus;
      const spec = TILE_TRIPLE_SYMBOLS[tile.symbolIndex]!;

      const allCleared =
        this.remainingBoardCount() === 0 && this.trayIds.length === 0;
      if (allCleared) {
        this.clearedBoards += 1;
        this.boardNumber += 1;
        gained += TILE_TRIPLE_CLEAR_BONUS;
        this.dealFreshBoard();
        this.statusMessage = `全盘清台大满贯 +${gained}！第 ${this.boardNumber} 台已发牌`;
      } else {
        this.statusMessage = `「${spec.glyph}」三连消除 +${gained}！`;
      }

      this.timer.addScore(gained, nextCombo, { syncClock: false });
      this.onUi?.();
      return true;
    }

    // No triple matched: check 7-slot overflow -> penalty-free reset + combo reset + fresh deal
    if (nextTray.length >= TILE_TRIPLE_TRAY_CAPACITY) {
      this.boardNumber += 1;
      this.dealFreshBoard();
      this.statusMessage = "七槽已满！已免费清槽重开新台，继续冲分不扣分！";
      this.timer.resetCombo({ emit: true, syncClock: false });
      this.onUi?.();
      return true;
    }

    this.tiles = updatedTiles;
    this.trayIds = nextTray;
    this.undoStack = [...this.undoStack, tileId];
    const spec = TILE_TRIPLE_SYMBOLS[tile.symbolIndex]!;
    this.statusMessage = `已入槽「${spec.glyph}」（${this.trayIds.length}/${TILE_TRIPLE_TRAY_CAPACITY}）`;
    this.onUi?.();
    return true;
  }

  undoLastPick(): boolean {
    if (!this.timer.syncClock()) return false;
    if (this.undoStack.length === 0) return false;
    const lastId = this.undoStack[this.undoStack.length - 1]!;
    if (!this.trayIds.includes(lastId)) {
      this.undoStack = this.undoStack.slice(0, -1);
      return false;
    }
    this.undoStack = this.undoStack.slice(0, -1);
    this.trayIds = this.trayIds.filter((id) => id !== lastId);
    this.tiles = this.tiles.map((t) =>
      t.id === lastId ? { ...t, state: "board" as const } : t,
    );
    this.statusMessage = "已撤回上一张手牌回牌台";
    this.onUi?.();
    return true;
  }

  shuffleBoard(): boolean {
    if (!this.timer.syncClock()) return false;
    const boardTiles = this.tiles.filter((t) => t.state === "board");
    if (boardTiles.length < 2) return false;
    const symbols = shuffleInPlace(
      boardTiles.map((t) => t.symbolIndex),
      this.rng,
    );
    const symById = new Map<number, number>();
    boardTiles.forEach((t, idx) => {
      symById.set(t.id, symbols[idx]!);
    });
    this.tiles = this.tiles.map((t) =>
      t.state === "board"
        ? { ...t, symbolIndex: symById.get(t.id) ?? t.symbolIndex }
        : t,
    );
    this.statusMessage = "已洗牌重排牌面花色，继续三连清台！";
    this.timer.resetCombo({ emit: true, syncClock: false });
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
    this.boardNumber = 1;
    this.clearedBoards = 0;
    this.matchedTriples = 0;
    this.dealCounter = 0;
    this.dealFreshBoard();
    this.statusMessage = "点击顶层未被压盖的国潮花牌，凑齐 3 张同花色自动消除！";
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

export const tileTripleModule: GameModule = {
  manifest: tileTripleManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: TileTripleSkinConfig = resolveTileTripleSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "tile-triple";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:4px 10px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const boardPill = doc.createElement("span");
    const remainPill = doc.createElement("span");
    topBar.appendChild(boardPill);
    topBar.appendChild(remainPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const trayFrame = doc.createElement("div");
    trayFrame.dataset["role"] = "tray-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const undoBtn = doc.createElement("button");
    undoBtn.type = "button";
    undoBtn.dataset["action"] = "undo-pick";
    undoBtn.textContent = "撤回一牌";
    const shuffleBtn = doc.createElement("button");
    shuffleBtn.type = "button";
    shuffleBtn.dataset["action"] = "shuffle-board";
    shuffleBtn.textContent = "↺ 洗牌复位";
    controlsRow.appendChild(undoBtn);
    controlsRow.appendChild(shuffleBtn);

    const UNIT = 28;
    const TILE_SIZE = 50;
    const PAD_X = 16;
    const PAD_Y = 14;
    const FRAME_W = PAD_X * 2 + 6 * UNIT + TILE_SIZE;
    const FRAME_H = PAD_Y * 2 + 4 * UNIT + TILE_SIZE;

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const boardTiles = ctrl.tiles.filter((t) => t.state === "board");
      const byId = new Map(ctrl.tiles.map((t) => [t.id, t]));

      boardPill.textContent = `第 ${ctrl.boardNumber} 台 · 三层叠牌`;
      boardPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(4,28,22,0.88);border:1px solid ${skin.themePrimary};color:#ECFDF5;`;

      remainPill.textContent = `余牌 ${boardTiles.length}/${TILE_TRIPLE_BOARD_COUNT}`;
      remainPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(4,28,22,0.88);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `position:relative;width:${FRAME_W}px;height:${FRAME_H}px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 14px 28px rgba(0,0,0,0.52),0 0 20px ${skin.themePrimary}33;box-sizing:border-box;`;
      boardFrame.textContent = "";

      const sorted = [...boardTiles].sort(
        (a, b) => a.layer - b.layer || a.gy - b.gy || a.gx - b.gx,
      );
      for (const tile of sorted) {
        const free = isTileTripleFree(ctrl.tiles, tile.id);
        const spec = TILE_TRIPLE_SYMBOLS[tile.symbolIndex] ?? TILE_TRIPLE_SYMBOLS[0]!;
        const x = PAD_X + tile.gx * UNIT;
        const y = PAD_Y + tile.gy * UNIT - tile.layer * 3;

        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["tileId"] = String(tile.id);
        btn.dataset["layer"] = String(tile.layer);
        btn.dataset["symbol"] = spec.glyph;
        btn.dataset["free"] = free ? "1" : "0";
        btn.setAttribute(
          "aria-label",
          `第${tile.layer + 1}层国潮牌「${spec.glyph}」${spec.name}${free ? "可选取" : "被压盖"}`,
        );

        const bg = free
          ? `linear-gradient(160deg,#FFFDF7,${spec.tint})`
          : "linear-gradient(160deg,#64748B,#475569)";
        const border = free
          ? `2px solid ${tile.layer === 2 ? skin.accentColor : skin.themePrimary}`
          : "1.5px solid rgba(15,23,42,0.7)";
        const shadow = free
          ? `0 ${3 + tile.layer}px 0 ${skin.themePrimary},0 6px 12px rgba(0,0,0,0.48)`
          : "0 2px 0 rgba(15,23,42,0.8)";

        btn.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${TILE_SIZE}px;height:${TILE_SIZE}px;border-radius:11px;border:${border};background:${bg};color:${free ? spec.color : "#1E293B"};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;padding:0;cursor:${free ? "pointer" : "not-allowed"};opacity:${free ? "1" : "0.62"};z-index:${tile.layer + 1};box-shadow:${shadow};`;

        const glyphEl = doc.createElement("span");
        glyphEl.textContent = spec.glyph;
        glyphEl.style.cssText = "font-size:21px;font-weight:900;line-height:1.05;";

        const subEl = doc.createElement("span");
        subEl.textContent = spec.name;
        subEl.style.cssText = `font-size:8px;font-weight:800;color:${free ? "#475569" : "#1E293B"};`;

        btn.appendChild(glyphEl);
        btn.appendChild(subEl);
        btn.addEventListener("click", () => ctrl.tapTile(tile.id));
        boardFrame.appendChild(btn);
      }

      // Render 7-slot holding tray
      const nearFull = ctrl.trayIds.length >= TILE_TRIPLE_TRAY_CAPACITY - 1;
      trayFrame.style.cssText = `width:100%;max-width:296px;display:grid;grid-template-columns:repeat(7,1fr);gap:4px;padding:6px;border-radius:14px;background:rgba(4,28,22,0.9);border:2px solid ${nearFull ? "#FB7185" : skin.accentColor};box-sizing:border-box;`;
      trayFrame.textContent = "";

      for (let i = 0; i < TILE_TRIPLE_TRAY_CAPACITY; i += 1) {
        const slotEl = doc.createElement("div");
        slotEl.dataset["traySlot"] = String(i);
        const tid = ctrl.trayIds[i];
        const tile = tid !== undefined ? byId.get(tid) : undefined;
        if (tile) {
          const spec = TILE_TRIPLE_SYMBOLS[tile.symbolIndex] ?? TILE_TRIPLE_SYMBOLS[0]!;
          slotEl.dataset["symbol"] = spec.glyph;
          slotEl.style.cssText = `height:40px;border-radius:8px;background:linear-gradient(160deg,#FFFDF7,${spec.tint});border:1.5px solid ${skin.accentColor};color:${spec.color};display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:900;box-shadow:0 2px 5px rgba(0,0,0,0.4);`;
          slotEl.textContent = spec.glyph;
        } else {
          slotEl.style.cssText =
            "height:40px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px dashed rgba(255,255,255,0.2);";
        }
        trayFrame.appendChild(slotEl);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = nearFull ? "#FDA4AF" : skin.accentColor;

      const canUndo = ctrl.undoStack.length > 0;
      undoBtn.disabled = !canUndo;
      undoBtn.style.cssText = `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${canUndo ? skin.accentColor : "rgba(255,255,255,0.2)"};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${canUndo ? skin.accentColor : "rgba(148,163,184,0.5)"};font-size:12px;font-weight:800;cursor:${canUndo ? "pointer" : "not-allowed"};white-space:nowrap;`;
      shuffleBtn.style.cssText = `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;`;
    };

    const ctrl = new TileTripleController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    undoBtn.addEventListener("click", () => ctrl.undoLastPick());
    shuffleBtn.addEventListener("click", () => ctrl.shuffleBoard());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "z" || event.key === "Z") {
        event.preventDefault();
        ctrl.undoLastPick();
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.shuffleBoard();
      }
    };
    doc.addEventListener("keydown", onKeyDown);

    root.appendChild(topBar);
    root.appendChild(boardFrame);
    root.appendChild(trayFrame);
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
        skin = resolveTileTripleSkin(nextSkin);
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
  DEFAULT_TILE_TRIPLE_SKIN,
  engineParamsSchema,
  resolveTileTripleSkin,
  tileTripleEngineParamsSchema,
  tileTripleManifest,
  type TileTripleEngineParams,
  type TileTripleSkinConfig,
};
