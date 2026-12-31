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
  DEFAULT_GO_CAPTURE_SKIN,
  engineParamsSchema,
  goCaptureEngineParamsSchema,
  goCaptureManifest,
  resolveGoCaptureSkin,
  type GoCaptureEngineParams,
  type GoCaptureSkinConfig,
} from "./manifest.js";

export const GO_BOARD_SIZE = 7;
export const GO_CELL_COUNT = GO_BOARD_SIZE * GO_BOARD_SIZE;
export const MAX_GO_CAPTURE_SCORE = 2000;
export const GO_STONE_CAPTURE_POINTS = 20;
export const GO_STAGE_CLEAR_BONUS = 25;
export const GO_COMBO_STEP = 5;
export const GO_MAX_COMBO_BONUS = 25;

export type GoStone = 0 | 1 | 2;
export const GO_EMPTY = 0 as const;
export const GO_BLACK = 1 as const;
export const GO_WHITE = 2 as const;

export const GO_STAR_POINTS: ReadonlySet<number> = new Set([
  1 * GO_BOARD_SIZE + 1,
  1 * GO_BOARD_SIZE + 5,
  3 * GO_BOARD_SIZE + 3,
  5 * GO_BOARD_SIZE + 1,
  5 * GO_BOARD_SIZE + 5,
]);

export interface GoGroup {
  readonly color: 1 | 2;
  readonly stones: readonly number[];
  readonly liberties: readonly number[];
}

export interface GoMoveResult {
  readonly ok: boolean;
  readonly reason?: "out_of_bounds" | "occupied" | "suicide";
  readonly board: GoStone[];
  readonly capturedIndices: readonly number[];
  readonly capturedGroups: number;
  readonly ownLiberties: number;
}

export interface GoFormationDef {
  readonly id: string;
  readonly name: string;
  readonly hint: string;
  readonly blacks: readonly (readonly [number, number])[];
  readonly whites: readonly (readonly [number, number])[];
}

export function goIndex(row: number, col: number): number {
  return row * GO_BOARD_SIZE + col;
}

export function goRowCol(index: number): { readonly row: number; readonly col: number } {
  return { row: Math.floor(index / GO_BOARD_SIZE), col: index % GO_BOARD_SIZE };
}

export function goNeighbors(index: number): number[] {
  const { row, col } = goRowCol(index);
  const out: number[] = [];
  if (row > 0) out.push(goIndex(row - 1, col));
  if (row < GO_BOARD_SIZE - 1) out.push(goIndex(row + 1, col));
  if (col > 0) out.push(goIndex(row, col - 1));
  if (col < GO_BOARD_SIZE - 1) out.push(goIndex(row, col + 1));
  return out;
}

export const GO_CAPTURE_FORMATIONS: readonly GoFormationDef[] = [
  {
    id: "gc-01",
    name: "单子打吃",
    hint: "白子仅剩 1 气，落黑子直接提吃！",
    blacks: [
      [2, 3],
      [4, 3],
      [3, 2],
    ],
    whites: [[3, 3]],
  },
  {
    id: "gc-02",
    name: "角部双提",
    hint: "利用边角气紧，一子提取角部双白！",
    blacks: [
      [1, 0],
      [1, 1],
    ],
    whites: [
      [0, 0],
      [0, 1],
    ],
  },
  {
    id: "gc-03",
    name: "虎口双打",
    hint: "双白块各自仅剩 1 气，提一追二全歼白阵！",
    blacks: [
      [1, 2],
      [1, 3],
      [2, 1],
      [3, 2],
      [3, 3],
      [4, 1],
      [5, 0],
      [6, 1],
      [4, 2],
      [4, 3],
      [5, 4],
      [6, 3],
    ],
    whites: [
      [2, 2],
      [2, 3],
      [5, 1],
    ],
  },
  {
    id: "gc-04",
    name: "两气合围",
    hint: "白三子仅剩两气，紧气锁喉连吃三子！",
    blacks: [
      [2, 1],
      [4, 1],
      [3, 0],
      [2, 2],
      [2, 3],
      [2, 4],
      [4, 2],
      [4, 3],
      [4, 4],
      [2, 5],
      [4, 5],
    ],
    whites: [
      [3, 2],
      [3, 3],
      [3, 4],
    ],
  },
  {
    id: "gc-05",
    name: "边路封门",
    hint: "封锁边角双气口，三子大块插翅难逃！",
    blacks: [
      [0, 5],
      [1, 4],
      [2, 4],
      [3, 5],
      [3, 6],
    ],
    whites: [
      [1, 5],
      [1, 6],
      [2, 6],
    ],
  },
  {
    id: "gc-06",
    name: "星位屠龙",
    hint: "压轴六子双群阵！紧锁中腹大龙与角部残兵！",
    blacks: [
      [1, 2],
      [1, 3],
      [1, 4],
      [2, 1],
      [3, 1],
      [4, 2],
      [4, 3],
      [4, 4],
      [2, 5],
      [3, 5],
      [4, 5],
      [4, 6],
      [5, 4],
      [6, 5],
    ],
    whites: [
      [2, 2],
      [2, 3],
      [3, 2],
      [3, 3],
      [5, 5],
      [5, 6],
    ],
  },
];

export function clampGoCaptureScore(value: number): number {
  return Math.max(0, Math.min(MAX_GO_CAPTURE_SCORE, Math.round(value)));
}

export function buildGoFormationBoard(def: GoFormationDef): GoStone[] {
  const board: GoStone[] = Array.from({ length: GO_CELL_COUNT }, () => GO_EMPTY);
  for (const [r, c] of def.blacks) {
    board[goIndex(r, c)] = GO_BLACK;
  }
  for (const [r, c] of def.whites) {
    board[goIndex(r, c)] = GO_WHITE;
  }
  return board;
}

export function findGoGroup(
  board: readonly GoStone[],
  startIndex: number,
): GoGroup | null {
  const color = board[startIndex];
  if (color !== GO_BLACK && color !== GO_WHITE) return null;

  const visited = new Set<number>([startIndex]);
  const liberties = new Set<number>();
  const stones: number[] = [];
  const queue: number[] = [startIndex];
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head]!;
    head += 1;
    stones.push(cur);

    for (const nb of goNeighbors(cur)) {
      const val = board[nb];
      if (val === GO_EMPTY) {
        liberties.add(nb);
      } else if (val === color && !visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }

  stones.sort((a, b) => a - b);
  return {
    color,
    stones,
    liberties: Array.from(liberties).sort((a, b) => a - b),
  };
}

export function listGoGroups(
  board: readonly GoStone[],
  color: 1 | 2,
): GoGroup[] {
  const seen = new Set<number>();
  const groups: GoGroup[] = [];
  for (let i = 0; i < GO_CELL_COUNT; i += 1) {
    if (board[i] !== color || seen.has(i)) continue;
    const grp = findGoGroup(board, i);
    if (!grp) continue;
    for (const s of grp.stones) seen.add(s);
    groups.push(grp);
  }
  return groups;
}

export function tryPlaceGoStone(
  board: readonly GoStone[],
  index: number,
  color: 1 | 2,
): GoMoveResult {
  if (index < 0 || index >= GO_CELL_COUNT || board.length !== GO_CELL_COUNT) {
    return {
      ok: false,
      reason: "out_of_bounds",
      board: [...board],
      capturedIndices: [],
      capturedGroups: 0,
      ownLiberties: 0,
    };
  }
  if (board[index] !== GO_EMPTY) {
    return {
      ok: false,
      reason: "occupied",
      board: [...board],
      capturedIndices: [],
      capturedGroups: 0,
      ownLiberties: 0,
    };
  }

  const next = [...board];
  next[index] = color;
  const opponent: 1 | 2 = color === GO_BLACK ? GO_WHITE : GO_BLACK;

  const capturedSet = new Set<number>();
  let capturedGroups = 0;
  const checkedOpponentStones = new Set<number>();

  for (const nb of goNeighbors(index)) {
    if (next[nb] !== opponent || checkedOpponentStones.has(nb)) continue;
    const grp = findGoGroup(next, nb);
    if (!grp) continue;
    for (const s of grp.stones) checkedOpponentStones.add(s);
    if (grp.liberties.length === 0) {
      capturedGroups += 1;
      for (const s of grp.stones) {
        capturedSet.add(s);
        next[s] = GO_EMPTY;
      }
    }
  }

  const ownGroup = findGoGroup(next, index);
  const ownLiberties = ownGroup?.liberties.length ?? 0;
  if (ownLiberties === 0) {
    return {
      ok: false,
      reason: "suicide",
      board: [...board],
      capturedIndices: [],
      capturedGroups: 0,
      ownLiberties: 0,
    };
  }

  return {
    ok: true,
    board: next,
    capturedIndices: Array.from(capturedSet).sort((a, b) => a - b),
    capturedGroups,
    ownLiberties,
  };
}

export function pickWhiteCounterMove(board: readonly GoStone[]): number {
  const whiteGroups = listGoGroups(board, GO_WHITE).sort(
    (a, b) => a.liberties.length - b.liberties.length || b.stones.length - a.stones.length,
  );
  if (whiteGroups.length === 0) return -1;

  // Priority 1: rescue a 1-liberty Atari group if extending actually gains >= 2 liberties
  for (const grp of whiteGroups) {
    if (grp.liberties.length !== 1) continue;
    const lib = grp.liberties[0]!;
    const res = tryPlaceGoStone(board, lib, GO_WHITE);
    if (res.ok && res.ownLiberties >= 2) {
      return lib;
    }
  }

  // Priority 2: extend a 2-liberty group if it strictly gains liberties (capped at <= 4)
  for (const grp of whiteGroups) {
    if (grp.liberties.length !== 2) continue;
    let bestLib = -1;
    let bestGain = grp.liberties.length;
    for (const lib of grp.liberties) {
      const res = tryPlaceGoStone(board, lib, GO_WHITE);
      if (res.ok && res.ownLiberties > bestGain && res.ownLiberties <= 4) {
        bestGain = res.ownLiberties;
        bestLib = lib;
      }
    }
    if (bestLib >= 0) return bestLib;
  }

  return -1;
}

export class GoCaptureController {
  stageIndex = 0;
  clearedStages = 0;
  capturedStones = 0;
  board: GoStone[] = [];
  lastBlackMove: number | null = null;
  lastWhiteMove: number | null = null;
  lastCapturedIndices: number[] = [];
  statusMessage = "执黑打吃提子！点击白棋气口收紧并提掉全部白子";

  private whiteEscapesThisStage = 0;
  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    now: () => number = () => Date.now(),
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_GO_CAPTURE_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({
        clearedStages: this.clearedStages,
        capturedStones: this.capturedStones,
      }),
      onFinish: () => this.onUi?.(),
    });
    this.loadStage(0);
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

  currentFormation(): GoFormationDef {
    return GO_CAPTURE_FORMATIONS[this.stageIndex % GO_CAPTURE_FORMATIONS.length]!;
  }

  private loadStage(index: number): void {
    this.stageIndex = index % GO_CAPTURE_FORMATIONS.length;
    this.board = buildGoFormationBoard(this.currentFormation());
    this.lastBlackMove = null;
    this.lastWhiteMove = null;
    this.lastCapturedIndices = [];
    this.whiteEscapesThisStage = 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.clearedStages = 0;
    this.capturedStones = 0;
    this.loadStage(0);
    const def = this.currentFormation();
    this.statusMessage = `第 1 阵「${def.name}」· ${def.hint}`;
    this.timer.start();
    this.onUi?.();
  }

  placeBlackStone(index: number): boolean {
    if (!this.timer.syncClock()) return false;
    const outcome = tryPlaceGoStone(this.board, index, GO_BLACK);
    if (!outcome.ok) {
      if (outcome.reason === "suicide") {
        this.statusMessage = "此处为自杀禁着点（无气且无法提子），请另择落点！";
        this.onUi?.();
      }
      return false;
    }

    this.board = outcome.board;
    this.lastBlackMove = index;
    this.lastWhiteMove = null;
    this.lastCapturedIndices = [...outcome.capturedIndices];

    const capturedNow = outcome.capturedIndices.length;
    const remainingWhites = this.board.filter((s) => s === GO_WHITE).length;

    if (capturedNow > 0) {
      this.capturedStones += capturedNow;
      if (remainingWhites === 0) {
        const clearedName = this.currentFormation().name;
        this.clearedStages += 1;
        const nextCombo = this.combo + 1;
        const comboBonus = Math.min(
          GO_MAX_COMBO_BONUS,
          Math.max(0, nextCombo - 1) * GO_COMBO_STEP,
        );
        const gained =
          capturedNow * GO_STONE_CAPTURE_POINTS +
          GO_STAGE_CLEAR_BONUS +
          comboBonus;
        this.loadStage(this.stageIndex + 1);
        this.statusMessage = `「${clearedName}」提吃 ${capturedNow} 子 +${gained}！挑战「${this.currentFormation().name}」`;
        this.timer.addScore(gained, nextCombo, { syncClock: false });
        this.onUi?.();
        return true;
      }

      const gained = capturedNow * GO_STONE_CAPTURE_POINTS;
      this.timer.addScore(gained, this.combo, { syncClock: false });
      this.runWhiteResponse(
        `妙手提吃 ${capturedNow} 子 +${gained}！`,
      );
      this.onUi?.();
      return true;
    }

    // No immediate capture: white attempts tactical escape/counter
    this.runWhiteResponse("黑棋紧气逼近！");
    this.onUi?.();
    return true;
  }

  private runWhiteResponse(prefixMsg: string): void {
    const whiteCount = this.board.filter((s) => s === GO_WHITE).length;
    if (whiteCount === 0 || whiteCount >= 10 || this.whiteEscapesThisStage >= 2) {
      this.statusMessage = `${prefixMsg}白棋无处可逃，继续收气提吃！`;
      return;
    }
    const aiIdx = pickWhiteCounterMove(this.board);
    if (aiIdx < 0) {
      this.statusMessage = `${prefixMsg}白棋气紧难逃，一举拿下！`;
      return;
    }
    const aiOutcome = tryPlaceGoStone(this.board, aiIdx, GO_WHITE);
    if (!aiOutcome.ok) {
      this.statusMessage = `${prefixMsg}继续紧气提子！`;
      return;
    }
    this.board = aiOutcome.board;
    this.lastWhiteMove = aiIdx;
    this.whiteEscapesThisStage += 1;
    this.statusMessage = `${prefixMsg}白棋长气突围，迅速封锁打吃！`;
  }

  resetCurrentStage(): boolean {
    if (!this.timer.syncClock()) return false;
    this.loadStage(this.stageIndex);
    this.statusMessage = `已重置「${this.currentFormation().name}」，重新布阵提子`;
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
    this.clearedStages = 0;
    this.capturedStones = 0;
    this.loadStage(0);
    this.statusMessage = "执黑打吃提子！点击白棋气口收紧并提掉全部白子";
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

export const goCaptureModule: GameModule = {
  manifest: goCaptureManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: GoCaptureSkinConfig = resolveGoCaptureSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "go-capture";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:6px 10px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const stagePill = doc.createElement("span");
    const capturePill = doc.createElement("span");
    topBar.appendChild(stagePill);
    topBar.appendChild(capturePill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const legendPill = doc.createElement("span");
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-stage";
    resetBtn.textContent = "↺ 重置本阵";
    controlsRow.appendChild(legendPill);
    controlsRow.appendChild(resetBtn);

    const CELL_PX = 38;

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const def = ctrl.currentFormation();
      const whiteGroups = listGoGroups(ctrl.board, GO_WHITE);
      const badgeByStone = new Map<number, number>();
      const atariTargetSet = new Set<number>();
      for (const grp of whiteGroups) {
        const libs = grp.liberties.length;
        if (libs <= 2 && grp.stones.length > 0) {
          badgeByStone.set(grp.stones[0]!, libs);
        }
        if (libs === 1) {
          atariTargetSet.add(grp.liberties[0]!);
        }
      }
      const capturedFlashSet = new Set(ctrl.lastCapturedIndices);

      stagePill.textContent = `阵法 ${ctrl.stageIndex + 1}/${GO_CAPTURE_FORMATIONS.length} · ${def.name}`;
      stagePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(11,7,29,0.88);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;

      capturePill.textContent = `提子 ${ctrl.capturedStones} · 破阵 ${ctrl.clearedStages}`;
      capturePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(11,7,29,0.88);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `display:grid;grid-template-columns:repeat(7,${CELL_PX}px);grid-template-rows:repeat(7,${CELL_PX}px);padding:10px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.55),0 0 24px ${skin.themePrimary}3A;`;
      boardFrame.textContent = "";

      for (let i = 0; i < GO_CELL_COUNT; i += 1) {
        const stone = ctrl.board[i] ?? GO_EMPTY;
        const { row, col } = goRowCol(i);
        const isStar = GO_STAR_POINTS.has(i);
        const isLastBlack = ctrl.lastBlackMove === i;
        const isLastWhite = ctrl.lastWhiteMove === i;
        const isAtariTarget = stone === GO_EMPTY && atariTargetSet.has(i);
        const isFlash = stone === GO_EMPTY && capturedFlashSet.has(i);
        const libBadge = badgeByStone.get(i);

        const cell = doc.createElement("button");
        cell.type = "button";
        cell.dataset["cellIndex"] = String(i);
        cell.dataset["stone"] = String(stone);
        if (isAtariTarget) cell.dataset["atariTarget"] = "1";
        if (isFlash) cell.dataset["capturedFlash"] = "1";
        if (libBadge !== undefined) cell.dataset["liberties"] = String(libBadge);
        cell.setAttribute(
          "aria-label",
          `第${row + 1}行第${col + 1}列${stone === GO_BLACK ? "黑子" : stone === GO_WHITE ? "白子" : isAtariTarget ? "打吃提子点" : isStar ? "星位空位" : "空位"}`,
        );

        const lineColor = "rgba(255,255,255,0.22)";
        cell.style.cssText = `position:relative;width:${CELL_PX}px;height:${CELL_PX}px;border:none;padding:0;background:linear-gradient(to right,transparent 48%,${lineColor} 48%,${lineColor} 52%,transparent 52%),linear-gradient(to bottom,transparent 48%,${lineColor} 48%,${lineColor} 52%,transparent 52%);display:flex;align-items:center;justify-content:center;cursor:${stone === GO_EMPTY ? "pointer" : "default"};`;

        if (stone === GO_BLACK) {
          const piece = doc.createElement("span");
          piece.style.cssText = `width:30px;height:30px;border-radius:999px;background:radial-gradient(circle at 32% 28%,#64748B 0%,#1E1B4B 48%,#020617 100%);border:${isLastBlack ? `2px solid ${skin.accentColor}` : `1.5px solid ${skin.themePrimary}`};box-shadow:${isLastBlack ? `0 0 12px ${skin.accentColor}` : `0 0 8px ${skin.themePrimary}99`};display:block;`;
          cell.appendChild(piece);
        } else if (stone === GO_WHITE) {
          const piece = doc.createElement("span");
          piece.style.cssText = `width:30px;height:30px;border-radius:999px;background:radial-gradient(circle at 32% 28%,#FFFFFF 0%,#E2E8F0 58%,#94A3B8 100%);border:${isLastWhite ? `2px solid ${skin.accentColor}` : libBadge === 1 ? "2px solid #F43F5E" : "1.5px solid rgba(255,255,255,0.85)"};box-shadow:${libBadge === 1 ? "0 0 12px rgba(244,63,94,0.85)" : "0 2px 6px rgba(0,0,0,0.45)"};display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;color:${libBadge === 1 ? "#E11D48" : "#B45309"};`;
          if (libBadge !== undefined) {
            piece.textContent = `${libBadge}气`;
          }
          cell.appendChild(piece);
        } else if (isAtariTarget) {
          const dot = doc.createElement("span");
          dot.style.cssText = `width:14px;height:14px;border-radius:999px;background:${skin.accentColor};border:2px solid #FFFBEB;box-shadow:0 0 12px ${skin.accentColor};display:block;pointer-events:none;`;
          cell.appendChild(dot);
        } else if (isFlash) {
          const ring = doc.createElement("span");
          ring.style.cssText = `width:22px;height:22px;border-radius:999px;border:2px solid ${skin.accentColor};box-shadow:0 0 14px ${skin.accentColor};display:block;pointer-events:none;`;
          cell.appendChild(ring);
        } else if (isStar) {
          const star = doc.createElement("span");
          star.style.cssText = `width:6px;height:6px;border-radius:999px;background:${skin.accentColor};box-shadow:0 0 6px ${skin.accentColor};display:block;pointer-events:none;`;
          cell.appendChild(star);
        }

        if (stone === GO_EMPTY) {
          cell.addEventListener("click", () => ctrl.placeBlackStone(i));
        }
        boardFrame.appendChild(cell);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      legendPill.textContent = `每提 1 子 +${GO_STONE_CAPTURE_POINTS} · 清阵 +${GO_STAGE_CLEAR_BONUS}`;
      legendPill.style.cssText = `padding:5px 10px;border-radius:999px;background:rgba(11,7,29,0.82);border:1px solid rgba(255,255,255,0.16);color:#E2E8F0;font-size:10px;font-weight:700;`;

      resetBtn.style.cssText = `height:32px;padding:0 12px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;`;
    };

    const ctrl = new GoCaptureController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    resetBtn.addEventListener("click", () => ctrl.resetCurrentStage());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.resetCurrentStage();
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
        skin = resolveGoCaptureSkin(nextSkin);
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
  DEFAULT_GO_CAPTURE_SKIN,
  engineParamsSchema,
  goCaptureEngineParamsSchema,
  goCaptureManifest,
  resolveGoCaptureSkin,
  type GoCaptureEngineParams,
  type GoCaptureSkinConfig,
};
