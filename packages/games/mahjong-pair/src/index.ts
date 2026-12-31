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
  DEFAULT_MAHJONG_PAIR_SKIN,
  engineParamsSchema,
  mahjongPairEngineParamsSchema,
  mahjongPairManifest,
  resolveMahjongPairSkin,
  type MahjongPairEngineParams,
  type MahjongPairSkinConfig,
} from "./manifest.js";

export const MAHJONG_TILE_COUNT = 24;
export const MAHJONG_PAIR_COUNT = 12;
export const MAX_MAHJONG_PAIR_SCORE = 2000;
export const MAHJONG_PAIR_BASE = 15;
export const MAHJONG_COMBO_STEP = 4;
export const MAHJONG_CLEAR_BONUS = 40;

export interface MahjongSymbolSpec {
  readonly glyph: string;
  readonly name: string;
  readonly color: string;
}

export const MAHJONG_SYMBOLS: readonly MahjongSymbolSpec[] = [
  { glyph: "萬", name: "万字", color: "#DC2626" },
  { glyph: "筒", name: "筒子", color: "#1D4ED8" },
  { glyph: "條", name: "条子", color: "#059669" },
  { glyph: "中", name: "红中", color: "#DC2626" },
  { glyph: "發", name: "发财", color: "#047857" },
  { glyph: "白", name: "白板", color: "#1E40AF" },
  { glyph: "東", name: "东风", color: "#0F172A" },
  { glyph: "南", name: "南风", color: "#0F172A" },
  { glyph: "西", name: "西风", color: "#0F172A" },
  { glyph: "北", name: "北风", color: "#0F172A" },
  { glyph: "花", name: "梅花", color: "#BE185D" },
  { glyph: "竹", name: "翠竹", color: "#0D9488" },
];

export interface MahjongSlot {
  readonly id: number;
  readonly layer: 0 | 1;
  readonly row: number;
  readonly col: number;
}

export interface MahjongTile extends MahjongSlot {
  readonly symbolIndex: number;
  readonly cleared: boolean;
}

export interface MahjongDeal {
  readonly tiles: MahjongTile[];
  readonly solutionPairs: readonly (readonly [number, number])[];
}

function buildLayoutSlots(): readonly MahjongSlot[] {
  const slots: MahjongSlot[] = [];
  let id = 0;
  // Layer 0 (bottom): 4 rows x 4 cols = 16 tiles
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      slots.push({ id, layer: 0, row, col });
      id += 1;
    }
  }
  // Layer 1 (top): 2 middle rows x 4 cols = 8 tiles
  for (let row = 1; row <= 2; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      slots.push({ id, layer: 1, row, col });
      id += 1;
    }
  }
  return slots;
}

export const MAHJONG_LAYOUT_SLOTS: readonly MahjongSlot[] = buildLayoutSlots();

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampMahjongPairScore(value: number): number {
  return Math.max(0, Math.min(MAX_MAHJONG_PAIR_SCORE, Math.round(value)));
}

export function isMahjongSlotFree(
  activeSlots: readonly MahjongSlot[],
  targetId: number,
): boolean {
  const target = activeSlots.find((s) => s.id === targetId);
  if (!target) return false;

  let hasLeft = false;
  let hasRight = false;
  for (const other of activeSlots) {
    if (other.id === target.id) continue;
    if (other.layer > target.layer && other.row === target.row && other.col === target.col) {
      return false;
    }
    if (other.layer === target.layer && other.row === target.row) {
      if (other.col === target.col - 1) hasLeft = true;
      if (other.col === target.col + 1) hasRight = true;
    }
  }
  return !hasLeft || !hasRight;
}

export function isMahjongTileFree(
  tiles: readonly MahjongTile[],
  tileId: number,
): boolean {
  const active = tiles.filter((t) => !t.cleared);
  return isMahjongSlotFree(active, tileId);
}

export function findAvailableMahjongPairs(
  tiles: readonly MahjongTile[],
): Array<readonly [number, number]> {
  const active = tiles.filter((t) => !t.cleared);
  const freeTiles = active.filter((t) => isMahjongSlotFree(active, t.id));
  const pairs: Array<readonly [number, number]> = [];
  for (let i = 0; i < freeTiles.length; i += 1) {
    for (let j = i + 1; j < freeTiles.length; j += 1) {
      const a = freeTiles[i]!;
      const b = freeTiles[j]!;
      if (a.symbolIndex === b.symbolIndex) {
        pairs.push([a.id, b.id]);
      }
    }
  }
  return pairs;
}

function assignPairsByReversePeel(
  slots: readonly MahjongSlot[],
  symbolPairs: readonly number[],
  rng: () => number,
): {
  readonly symbolBySlotId: ReadonlyMap<number, number>;
  readonly solutionPairs: readonly (readonly [number, number])[];
} {
  const remaining = [...slots];
  const symbolBySlotId = new Map<number, number>();
  const solutionPairs: Array<readonly [number, number]> = [];

  for (const symIdx of symbolPairs) {
    const freeIds = remaining
      .filter((s) => isMahjongSlotFree(remaining, s.id))
      .map((s) => s.id);

    if (freeIds.length < 2) {
      // Defensive fallback if an irregular custom slot set is passed
      const fallbackA = remaining[0]?.id;
      const fallbackB = remaining[1]?.id;
      if (fallbackA === undefined || fallbackB === undefined) break;
      symbolBySlotId.set(fallbackA, symIdx);
      symbolBySlotId.set(fallbackB, symIdx);
      solutionPairs.push([fallbackA, fallbackB]);
      remaining.splice(0, 2);
      continue;
    }

    let idA: number;
    let idB: number;

    if (remaining.length === 4) {
      // Never leave the final 2 tiles vertically stacked at the same (row, col)
      const validPairs: Array<readonly [number, number]> = [];
      for (let i = 0; i < freeIds.length; i += 1) {
        for (let j = i + 1; j < freeIds.length; j += 1) {
          const a = freeIds[i]!;
          const b = freeIds[j]!;
          const leftover = remaining.filter((s) => s.id !== a && s.id !== b);
          const l0 = leftover[0];
          const l1 = leftover[1];
          const isStackedPair =
            l0 !== undefined &&
            l1 !== undefined &&
            l0.row === l1.row &&
            l0.col === l1.col;
          if (!isStackedPair) {
            validPairs.push([a, b]);
          }
        }
      }
      const chosen = validPairs[Math.floor(rng() * validPairs.length)] ?? [freeIds[0]!, freeIds[1]!];
      idA = chosen[0];
      idB = chosen[1];
    } else {
      const pickAIdx = Math.floor(rng() * freeIds.length);
      idA = freeIds.splice(pickAIdx, 1)[0]!;
      const pickBIdx = Math.floor(rng() * freeIds.length);
      idB = freeIds[pickBIdx]!;
    }

    symbolBySlotId.set(idA, symIdx);
    symbolBySlotId.set(idB, symIdx);
    solutionPairs.push([idA, idB]);

    for (let i = remaining.length - 1; i >= 0; i -= 1) {
      const id = remaining[i]!.id;
      if (id === idA || id === idB) {
        remaining.splice(i, 1);
      }
    }
  }

  return { symbolBySlotId, solutionPairs };
}

export function dealSolvableMahjongBoard(seed: number): MahjongDeal {
  const rng = createMulberry32(seed);
  const symbolOrder = Array.from({ length: MAHJONG_PAIR_COUNT }, (_, idx) => idx);
  for (let i = symbolOrder.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = symbolOrder[i]!;
    symbolOrder[i] = symbolOrder[j]!;
    symbolOrder[j] = tmp;
  }

  const { symbolBySlotId, solutionPairs } = assignPairsByReversePeel(
    MAHJONG_LAYOUT_SLOTS,
    symbolOrder,
    rng,
  );

  const tiles: MahjongTile[] = MAHJONG_LAYOUT_SLOTS.map((slot) => ({
    ...slot,
    symbolIndex: symbolBySlotId.get(slot.id) ?? 0,
    cleared: false,
  }));

  return { tiles, solutionPairs };
}

export function reshuffleRemainingMahjongTiles(
  tiles: readonly MahjongTile[],
  rng: () => number,
): MahjongTile[] {
  const active = tiles.filter((t) => !t.cleared);
  const counts = new Map<number, number>();
  for (const t of active) {
    counts.set(t.symbolIndex, (counts.get(t.symbolIndex) ?? 0) + 1);
  }
  const pairSymbols: number[] = [];
  for (const [sym, cnt] of counts.entries()) {
    const pairCount = Math.floor(cnt / 2);
    for (let k = 0; k < pairCount; k += 1) {
      pairSymbols.push(sym);
    }
  }
  for (let i = pairSymbols.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pairSymbols[i]!;
    pairSymbols[i] = pairSymbols[j]!;
    pairSymbols[j] = tmp;
  }

  const { symbolBySlotId } = assignPairsByReversePeel(active, pairSymbols, rng);
  return tiles.map((t) =>
    t.cleared
      ? t
      : { ...t, symbolIndex: symbolBySlotId.get(t.id) ?? t.symbolIndex },
  );
}

export function verifyMahjongSolvable(deal: MahjongDeal): boolean {
  if (deal.tiles.length !== MAHJONG_TILE_COUNT) return false;
  if (deal.solutionPairs.length !== MAHJONG_PAIR_COUNT) return false;
  let sim = deal.tiles.map((t) => ({ ...t }));
  for (const [idA, idB] of deal.solutionPairs) {
    if (idA === idB) return false;
    const tileA = sim.find((t) => t.id === idA && !t.cleared);
    const tileB = sim.find((t) => t.id === idB && !t.cleared);
    if (!tileA || !tileB) return false;
    if (tileA.symbolIndex !== tileB.symbolIndex) return false;
    if (!isMahjongTileFree(sim, idA) || !isMahjongTileFree(sim, idB)) return false;
    sim = sim.map((t) => (t.id === idA || t.id === idB ? { ...t, cleared: true } : t));
  }
  return sim.every((t) => t.cleared);
}

export class MahjongPairController {
  boardIndex = 0;
  clearedBoards = 0;
  matchedPairs = 0;
  tiles: MahjongTile[] = [];
  selectedTileId: number | null = null;
  hasAvailablePair = true;
  statusMessage = "点击两张未压盖且左右至少一侧空闲的同牌配对消除";

  private dealCounter = 0;
  private rng: () => number;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 2026139,
    now: () => number = () => Date.now(),
  ) {
    this.rng = createMulberry32(this.baseSeed);
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_MAHJONG_PAIR_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({
        clearedBoards: this.clearedBoards,
        matchedPairs: this.matchedPairs,
      }),
      onFinish: () => this.onUi?.(),
    });
    this.dealNextBoard();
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

  remainingTileCount(): number {
    let count = 0;
    for (const t of this.tiles) {
      if (!t.cleared) count += 1;
    }
    return count;
  }

  private dealNextBoard(): void {
    const deal = dealSolvableMahjongBoard(this.baseSeed + this.dealCounter * 7919);
    this.dealCounter += 1;
    this.tiles = deal.tiles;
    this.selectedTileId = null;
    this.hasAvailablePair = findAvailableMahjongPairs(this.tiles).length > 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.rng = createMulberry32(this.baseSeed + 997);
    this.boardIndex = 0;
    this.clearedBoards = 0;
    this.matchedPairs = 0;
    this.dealCounter = 0;
    this.dealNextBoard();
    this.statusMessage = "第 1 局国潮牌台 · 优先消去顶层解锁底层牌";
    this.timer.start();
    this.onUi?.();
  }

  tapTile(tileId: number): boolean {
    if (!this.timer.syncClock()) return false;
    const tile = this.tiles.find((t) => t.id === tileId && !t.cleared);
    if (!tile) return false;
    if (!isMahjongTileFree(this.tiles, tileId)) {
      this.statusMessage = "该牌被压盖或两侧均被夹住，请先消去外侧/顶层牌";
      this.onUi?.();
      return false;
    }

    if (this.selectedTileId === null) {
      this.selectedTileId = tileId;
      const spec = MAHJONG_SYMBOLS[tile.symbolIndex]!;
      this.statusMessage = `已选中「${spec.glyph}」(${spec.name})，寻找另一张自由同牌`;
      this.onUi?.();
      return true;
    }

    if (this.selectedTileId === tileId) {
      this.selectedTileId = null;
      this.statusMessage = "已取消选中，请选择两张同花色自由牌";
      this.onUi?.();
      return true;
    }

    const first = this.tiles.find((t) => t.id === this.selectedTileId && !t.cleared);
    if (!first) {
      this.selectedTileId = tileId;
      this.onUi?.();
      return true;
    }

    if (first.symbolIndex === tile.symbolIndex) {
      const firstId = first.id;
      const spec = MAHJONG_SYMBOLS[tile.symbolIndex]!;
      this.tiles = this.tiles.map((t) =>
        t.id === firstId || t.id === tileId ? { ...t, cleared: true } : t,
      );
      this.selectedTileId = null;
      this.matchedPairs += 1;

      const prevCombo = this.combo;
      const nextCombo = prevCombo + 1;
      let gained = MAHJONG_PAIR_BASE + prevCombo * MAHJONG_COMBO_STEP;

      if (this.remainingTileCount() === 0) {
        this.clearedBoards += 1;
        this.boardIndex += 1;
        gained += MAHJONG_CLEAR_BONUS;
        this.dealNextBoard();
        this.statusMessage = `清台大满贯 +${gained}！新国潮牌局已发好`;
      } else {
        this.hasAvailablePair = findAvailableMahjongPairs(this.tiles).length > 0;
        this.statusMessage = this.hasAvailablePair
          ? `「${spec.glyph}」成对消除 +${gained}！`
          : `「${spec.glyph}」消除 +${gained}！当前无自由对，点洗牌续战`;
      }

      this.timer.addScore(gained, nextCombo, { syncClock: false });
      this.onUi?.();
      return true;
    }

    // Mismatch: reset combo and switch selection to newly tapped tile
    this.selectedTileId = tileId;
    const spec = MAHJONG_SYMBOLS[tile.symbolIndex]!;
    this.statusMessage = `花色不符，已切换选中「${spec.glyph}」`;
    this.timer.resetCombo({ emit: true, syncClock: false });
    this.onUi?.();
    return true;
  }

  shuffleRemaining(): boolean {
    if (!this.timer.syncClock()) return false;
    const wasDeadlocked = !this.hasAvailablePair;
    this.tiles = reshuffleRemainingMahjongTiles(this.tiles, this.rng);
    this.selectedTileId = null;
    this.hasAvailablePair = findAvailableMahjongPairs(this.tiles).length > 0;
    if (wasDeadlocked) {
      this.statusMessage = "无解自动洗牌完成，所有残牌保证可解！";
    } else {
      this.statusMessage = "已重洗剩余牌面，继续连消清台";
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
    this.boardIndex = 0;
    this.clearedBoards = 0;
    this.matchedPairs = 0;
    this.dealCounter = 0;
    this.dealNextBoard();
    this.statusMessage = "点击两张未压盖且左右至少一侧空闲的同牌配对消除";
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

export const mahjongPairModule: GameModule = {
  manifest: mahjongPairManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: MahjongPairSkinConfig = resolveMahjongPairSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "mahjong-pair";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:6px 12px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const boardPill = doc.createElement("span");
    const remainPill = doc.createElement("span");
    topBar.appendChild(boardPill);
    topBar.appendChild(remainPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const clearedPill = doc.createElement("span");
    const shuffleBtn = doc.createElement("button");
    shuffleBtn.type = "button";
    shuffleBtn.dataset["action"] = "shuffle-board";
    shuffleBtn.textContent = "↺ 洗牌重排";
    controlsRow.appendChild(clearedPill);
    controlsRow.appendChild(shuffleBtn);

    const TILE_W = 58;
    const TILE_H = 64;
    const GAP_X = 8;
    const GAP_Y = 8;
    const PAD_X = 16;
    const PAD_Y = 16;
    const FRAME_W = PAD_X * 2 + 4 * TILE_W + 3 * GAP_X;
    const FRAME_H = PAD_Y * 2 + 4 * TILE_H + 3 * GAP_Y;

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const active = ctrl.tiles.filter((t) => !t.cleared);
      const deadlocked = active.length > 0 && !ctrl.hasAvailablePair;

      boardPill.textContent = `第 ${ctrl.clearedBoards + 1} 局 · 双层牌台`;
      boardPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(5,25,20,0.86);border:1px solid ${skin.themePrimary};color:#ECFDF5;`;

      remainPill.textContent = `余牌 ${active.length}/${MAHJONG_TILE_COUNT}`;
      remainPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(5,25,20,0.86);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `position:relative;width:${FRAME_W}px;height:${FRAME_H}px;border-radius:20px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.52),0 0 22px ${skin.themePrimary}33;box-sizing:border-box;`;
      boardFrame.textContent = "";

      // Render Layer 0 first, then Layer 1 on top
      const sorted = [...active].sort((a, b) => a.layer - b.layer || a.row - b.row || a.col - b.col);
      for (const tile of sorted) {
        const free = isMahjongSlotFree(active, tile.id);
        const selected = ctrl.selectedTileId === tile.id;
        const spec = MAHJONG_SYMBOLS[tile.symbolIndex] ?? MAHJONG_SYMBOLS[0]!;
        const x = PAD_X + tile.col * (TILE_W + GAP_X) + (tile.layer === 1 ? -4 : 0);
        const y = PAD_Y + tile.row * (TILE_H + GAP_Y) + (tile.layer === 1 ? -7 : 0);

        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["tileId"] = String(tile.id);
        btn.dataset["layer"] = String(tile.layer);
        btn.dataset["symbol"] = spec.glyph;
        btn.dataset["free"] = free ? "1" : "0";
        if (selected) btn.dataset["selected"] = "1";
        btn.setAttribute(
          "aria-label",
          `${tile.layer === 1 ? "顶层" : "底层"}麻将「${spec.glyph}」${spec.name}${selected ? "已选中" : free ? "可配对" : "被锁定"}`,
        );

        const bg = selected
          ? `linear-gradient(160deg,#FEF9C3,#FDE047)`
          : free
            ? "linear-gradient(160deg,#FFFDF7,#F5EFE0)"
            : "linear-gradient(160deg,#94A3B8,#64748B)";
        const border = selected
          ? `2.5px solid ${skin.accentColor}`
          : free
            ? `2px solid ${tile.layer === 1 ? skin.accentColor : skin.themePrimary}`
            : "1.5px solid rgba(15,23,42,0.55)";
        const shadow = selected
          ? `0 5px 0 ${skin.themePrimary},0 0 16px ${skin.accentColor}`
          : tile.layer === 1
            ? `0 6px 0 ${skin.themePrimary},0 10px 16px rgba(0,0,0,0.55)`
            : `0 4px 0 rgba(6,78,59,0.9),0 6px 10px rgba(0,0,0,0.38)`;

        btn.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${TILE_W}px;height:${TILE_H}px;border-radius:11px;border:${border};background:${bg};color:${free ? spec.color : "#1E293B"};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:0;cursor:${free ? "pointer" : "not-allowed"};opacity:${free ? "1" : "0.68"};z-index:${tile.layer === 1 ? (selected ? 5 : 4) : selected ? 3 : 1};box-shadow:${shadow};transform:${selected ? "translateY(-3px)" : "none"};transition:transform 0.1s ease;`;

        const glyphEl = doc.createElement("span");
        glyphEl.textContent = spec.glyph;
        glyphEl.style.cssText = "font-size:24px;font-weight:900;line-height:1.05;";

        const subEl = doc.createElement("span");
        subEl.textContent = tile.layer === 1 ? `▲${spec.name}` : spec.name;
        subEl.style.cssText = `font-size:9px;font-weight:800;color:${free ? "#475569" : "#1E293B"};`;

        btn.appendChild(glyphEl);
        btn.appendChild(subEl);
        btn.addEventListener("click", () => ctrl.tapTile(tile.id));
        boardFrame.appendChild(btn);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = deadlocked ? "#FDA4AF" : skin.accentColor;

      clearedPill.textContent = `已清台 ${ctrl.clearedBoards} 局 · 成对 +${MAHJONG_PAIR_BASE} / 清台 +${MAHJONG_CLEAR_BONUS}`;
      clearedPill.style.cssText = `padding:5px 10px;border-radius:999px;background:rgba(5,25,20,0.8);border:1px solid rgba(255,255,255,0.16);color:#E2E8F0;font-size:10px;font-weight:700;`;

      shuffleBtn.style.cssText = deadlocked
        ? `height:32px;padding:0 14px;border-radius:999px;border:2px solid #FB7185;background:linear-gradient(135deg,#E11D48,${skin.themePrimary});color:#FFFBEB;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 0 14px rgba(251,113,133,0.65);`
        : `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;
    };

    const ctrl = new MahjongPairController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    shuffleBtn.addEventListener("click", () => ctrl.shuffleRemaining());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.shuffleRemaining();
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
        skin = resolveMahjongPairSkin(nextSkin);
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
  DEFAULT_MAHJONG_PAIR_SKIN,
  engineParamsSchema,
  mahjongPairEngineParamsSchema,
  mahjongPairManifest,
  resolveMahjongPairSkin,
  type MahjongPairEngineParams,
  type MahjongPairSkinConfig,
};
