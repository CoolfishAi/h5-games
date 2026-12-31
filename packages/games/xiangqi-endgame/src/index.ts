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
  DEFAULT_XIANGQI_ENDGAME_SKIN,
  engineParamsSchema,
  resolveXiangqiEndgameSkin,
  xiangqiEndgameEngineParamsSchema,
  xiangqiEndgameManifest,
  type XiangqiEndgameEngineParams,
  type XiangqiEndgameSkinConfig,
} from "./manifest.js";

export const XIANGQI_ROWS = 6;
export const XIANGQI_COLS = 5;
export const XIANGQI_CELL_COUNT = XIANGQI_ROWS * XIANGQI_COLS;
export const MAX_XIANGQI_ENDGAME_SCORE = 2000;
export const XIANGQI_SOLVE_BASE_POINTS = 45;
export const XIANGQI_COMBO_STEP = 5;
export const XIANGQI_MAX_COMBO_BONUS = 25;

export type XiangqiSide = "red" | "black";
export type XiangqiPieceType = "K" | "R" | "N" | "C" | "A" | "P";

export interface XiangqiPiece {
  readonly side: XiangqiSide;
  readonly type: XiangqiPieceType;
}

export interface XiangqiPlacedPiece extends XiangqiPiece {
  readonly row: number;
  readonly col: number;
}

export interface XiangqiMove {
  readonly from: number;
  readonly to: number;
}

export interface XiangqiPuzzleDef {
  readonly id: string;
  readonly name: string;
  readonly motif: string;
  readonly pieces: readonly XiangqiPlacedPiece[];
  readonly solution: {
    readonly fromRow: number;
    readonly fromCol: number;
    readonly toRow: number;
    readonly toCol: number;
  };
}

export function xqIndex(row: number, col: number): number {
  return row * XIANGQI_COLS + col;
}

export function xqRowCol(index: number): { readonly row: number; readonly col: number } {
  return { row: Math.floor(index / XIANGQI_COLS), col: index % XIANGQI_COLS };
}

export function getXiangqiGlyph(piece: XiangqiPiece): string {
  if (piece.side === "red") {
    switch (piece.type) {
      case "K":
        return "帥";
      case "R":
        return "車";
      case "N":
        return "馬";
      case "C":
        return "炮";
      case "A":
        return "仕";
      case "P":
        return "兵";
    }
  }
  switch (piece.type) {
    case "K":
      return "將";
    case "R":
      return "車";
    case "N":
      return "馬";
    case "C":
      return "炮";
    case "A":
      return "士";
    case "P":
      return "卒";
  }
}

export const XIANGQI_ENDGAME_PUZZLES: readonly XiangqiPuzzleDef[] = [
  {
    id: "xq-01",
    name: "白脸铁门",
    motif: "红帅控线，沉车底线绝杀",
    pieces: [
      { side: "black", type: "K", row: 0, col: 1 },
      { side: "black", type: "P", row: 1, col: 1 },
      { side: "red", type: "K", row: 5, col: 2 },
      { side: "red", type: "R", row: 4, col: 0 },
    ],
    solution: { fromRow: 4, fromCol: 0, toRow: 0, toCol: 0 },
  },
  {
    id: "xq-02",
    name: "双车错杀",
    motif: "一车锁腰，一车下底绝杀",
    pieces: [
      { side: "black", type: "K", row: 0, col: 2 },
      { side: "red", type: "K", row: 5, col: 3 },
      { side: "red", type: "R", row: 1, col: 0 },
      { side: "red", type: "R", row: 3, col: 4 },
    ],
    solution: { fromRow: 3, fromCol: 4, toRow: 0, toCol: 4 },
  },
  {
    id: "xq-03",
    name: "重炮轰营",
    motif: "借前炮为架，后炮中路重击",
    pieces: [
      { side: "black", type: "K", row: 0, col: 2 },
      { side: "black", type: "P", row: 0, col: 1 },
      { side: "black", type: "P", row: 0, col: 3 },
      { side: "red", type: "K", row: 5, col: 1 },
      { side: "red", type: "C", row: 2, col: 2 },
      { side: "red", type: "C", row: 4, col: 4 },
    ],
    solution: { fromRow: 4, fromCol: 4, toRow: 4, toCol: 2 },
  },
  {
    id: "xq-04",
    name: "卧槽奇马",
    motif: "跳马卧槽兼亮车路封逃",
    pieces: [
      { side: "black", type: "K", row: 0, col: 2 },
      { side: "black", type: "A", row: 1, col: 2 },
      { side: "red", type: "K", row: 5, col: 1 },
      { side: "red", type: "R", row: 4, col: 3 },
      { side: "red", type: "N", row: 3, col: 3 },
    ],
    solution: { fromRow: 3, fromCol: 3, toRow: 1, toCol: 4 },
  },
  {
    id: "xq-05",
    name: "马后炮杀",
    motif: "红马锁角兼炮架，炮落中线",
    pieces: [
      { side: "black", type: "K", row: 0, col: 2 },
      { side: "red", type: "K", row: 5, col: 3 },
      { side: "red", type: "N", row: 2, col: 2 },
      { side: "red", type: "C", row: 4, col: 0 },
    ],
    solution: { fromRow: 4, fromCol: 0, toRow: 4, toCol: 2 },
  },
  {
    id: "xq-06",
    name: "小兵借帅",
    motif: "弃车乃陷阱，小兵挺进借帅绝杀",
    pieces: [
      { side: "black", type: "K", row: 0, col: 2 },
      { side: "black", type: "P", row: 0, col: 1 },
      { side: "black", type: "P", row: 0, col: 3 },
      { side: "red", type: "K", row: 5, col: 2 },
      { side: "red", type: "P", row: 2, col: 2 },
      { side: "red", type: "R", row: 4, col: 1 },
    ],
    solution: { fromRow: 2, fromCol: 2, toRow: 1, toCol: 2 },
  },
];

export function clampXiangqiEndgameScore(value: number): number {
  return Math.max(0, Math.min(MAX_XIANGQI_ENDGAME_SCORE, Math.round(value)));
}

export function buildXiangqiBoard(
  pieces: readonly XiangqiPlacedPiece[],
): (XiangqiPiece | null)[] {
  const board: (XiangqiPiece | null)[] = Array.from(
    { length: XIANGQI_CELL_COUNT },
    () => null,
  );
  for (const p of pieces) {
    if (p.row >= 0 && p.row < XIANGQI_ROWS && p.col >= 0 && p.col < XIANGQI_COLS) {
      board[xqIndex(p.row, p.col)] = { side: p.side, type: p.type };
    }
  }
  return board;
}

export function isInPalace(row: number, col: number, side: XiangqiSide): boolean {
  if (col < 1 || col > 3) return false;
  return side === "black" ? row >= 0 && row <= 2 : row >= 3 && row <= 5;
}

export function areGeneralsFacing(board: readonly (XiangqiPiece | null)[]): boolean {
  let redIdx = -1;
  let blackIdx = -1;
  for (let i = 0; i < XIANGQI_CELL_COUNT; i += 1) {
    const p = board[i];
    if (!p || p.type !== "K") continue;
    if (p.side === "red") redIdx = i;
    else blackIdx = i;
  }
  if (redIdx < 0 || blackIdx < 0) return false;
  const redPos = xqRowCol(redIdx);
  const blackPos = xqRowCol(blackIdx);
  if (redPos.col !== blackPos.col) return false;
  const minR = Math.min(redPos.row, blackPos.row);
  const maxR = Math.max(redPos.row, blackPos.row);
  for (let r = minR + 1; r < maxR; r += 1) {
    if (board[xqIndex(r, redPos.col)] !== null) {
      return false;
    }
  }
  return true;
}

const ORTHO_DIRS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const DIAG_DIRS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

function getPieceDestinations(
  board: readonly (XiangqiPiece | null)[],
  fromIdx: number,
  attacksOnly: boolean,
): number[] {
  const piece = board[fromIdx];
  if (!piece) return [];
  const { row, col } = xqRowCol(fromIdx);
  const targets: number[] = [];

  const inBounds = (r: number, c: number) =>
    r >= 0 && r < XIANGQI_ROWS && c >= 0 && c < XIANGQI_COLS;

  const canLand = (r: number, c: number): boolean => {
    if (!inBounds(r, c)) return false;
    const occ = board[xqIndex(r, c)];
    return occ == null || occ.side !== piece.side;
  };

  switch (piece.type) {
    case "K": {
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (isInPalace(nr, nc, piece.side) && canLand(nr, nc)) {
          targets.push(xqIndex(nr, nc));
        }
      }
      break;
    }
    case "A": {
      for (const [dr, dc] of DIAG_DIRS) {
        const nr = row + dr;
        const nc = col + dc;
        if (isInPalace(nr, nc, piece.side) && canLand(nr, nc)) {
          targets.push(xqIndex(nr, nc));
        }
      }
      break;
    }
    case "R": {
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = row + dr;
        let nc = col + dc;
        while (inBounds(nr, nc)) {
          const idx = xqIndex(nr, nc);
          const occ = board[idx];
          if (occ == null) {
            targets.push(idx);
          } else {
            if (occ.side !== piece.side) targets.push(idx);
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }
    case "C": {
      for (const [dr, dc] of ORTHO_DIRS) {
        let nr = row + dr;
        let nc = col + dc;
        let jumped = false;
        while (inBounds(nr, nc)) {
          const idx = xqIndex(nr, nc);
          const occ = board[idx];
          if (!jumped) {
            if (occ == null) {
              if (!attacksOnly) targets.push(idx);
            } else {
              jumped = true;
            }
          } else if (occ != null) {
            if (occ.side !== piece.side) {
              targets.push(idx);
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }
    case "N": {
      const horseSteps: readonly (readonly [number, number, number, number])[] = [
        [-1, 0, -2, -1],
        [-1, 0, -2, 1],
        [1, 0, 2, -1],
        [1, 0, 2, 1],
        [0, -1, -1, -2],
        [0, -1, 1, -2],
        [0, 1, -1, 2],
        [0, 1, 1, 2],
      ];
      for (const [lr, lc, dr, dc] of horseSteps) {
        const legR = row + lr;
        const legC = col + lc;
        if (!inBounds(legR, legC)) continue;
        if (board[xqIndex(legR, legC)] !== null) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (canLand(nr, nc)) {
          targets.push(xqIndex(nr, nc));
        }
      }
      break;
    }
    case "P": {
      const forward = piece.side === "red" ? -1 : 1;
      const crossedRiver = piece.side === "red" ? row <= 2 : row >= 3;
      if (canLand(row + forward, col)) {
        targets.push(xqIndex(row + forward, col));
      }
      if (crossedRiver) {
        if (canLand(row, col - 1)) targets.push(xqIndex(row, col - 1));
        if (canLand(row, col + 1)) targets.push(xqIndex(row, col + 1));
      }
      break;
    }
  }

  return targets;
}

export function applyXiangqiMove(
  board: readonly (XiangqiPiece | null)[],
  fromIdx: number,
  toIdx: number,
): (XiangqiPiece | null)[] {
  const next = [...board];
  next[toIdx] = next[fromIdx] ?? null;
  next[fromIdx] = null;
  return next;
}

export function isSideInCheck(
  board: readonly (XiangqiPiece | null)[],
  side: XiangqiSide,
): boolean {
  let kingIdx = -1;
  for (let i = 0; i < XIANGQI_CELL_COUNT; i += 1) {
    const p = board[i];
    if (p && p.side === side && p.type === "K") {
      kingIdx = i;
      break;
    }
  }
  if (kingIdx < 0) return true;
  if (areGeneralsFacing(board)) return true;

  const opponent: XiangqiSide = side === "red" ? "black" : "red";
  for (let i = 0; i < XIANGQI_CELL_COUNT; i += 1) {
    const p = board[i];
    if (!p || p.side !== opponent) continue;
    const attacked = getPieceDestinations(board, i, true);
    if (attacked.includes(kingIdx)) {
      return true;
    }
  }
  return false;
}

export function getLegalXiangqiMovesForPiece(
  board: readonly (XiangqiPiece | null)[],
  fromIdx: number,
): number[] {
  const piece = board[fromIdx];
  if (!piece) return [];
  const pseudo = getPieceDestinations(board, fromIdx, false);
  const legal: number[] = [];
  for (const toIdx of pseudo) {
    const next = applyXiangqiMove(board, fromIdx, toIdx);
    if (!isSideInCheck(next, piece.side)) {
      legal.push(toIdx);
    }
  }
  return legal;
}

export function getLegalXiangqiMovesForSide(
  board: readonly (XiangqiPiece | null)[],
  side: XiangqiSide,
): XiangqiMove[] {
  const moves: XiangqiMove[] = [];
  for (let i = 0; i < XIANGQI_CELL_COUNT; i += 1) {
    const p = board[i];
    if (!p || p.side !== side) continue;
    for (const to of getLegalXiangqiMovesForPiece(board, i)) {
      moves.push({ from: i, to });
    }
  }
  return moves;
}

export function isXiangqiCheckmate(
  board: readonly (XiangqiPiece | null)[],
  defenderSide: XiangqiSide,
): boolean {
  return (
    isSideInCheck(board, defenderSide) &&
    getLegalXiangqiMovesForSide(board, defenderSide).length === 0
  );
}

export function findMateInOneMoves(
  board: readonly (XiangqiPiece | null)[],
): XiangqiMove[] {
  const redMoves = getLegalXiangqiMovesForSide(board, "red");
  const mates: XiangqiMove[] = [];
  for (const mv of redMoves) {
    const next = applyXiangqiMove(board, mv.from, mv.to);
    if (isXiangqiCheckmate(next, "black")) {
      mates.push(mv);
    }
  }
  return mates;
}

export class XiangqiEndgameController {
  puzzleIndex = 0;
  solvedCount = 0;
  attempts = 0;
  board: (XiangqiPiece | null)[] = [];
  selectedIdx: number | null = null;
  legalTargets: number[] = [];
  hintMove: XiangqiMove | null = null;
  statusMessage = "执红先行！点击红子查看落点，一步绝杀黑将";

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
      maxScore: MAX_XIANGQI_ENDGAME_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({
        solvedCount: this.solvedCount,
        attempts: this.attempts,
      }),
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

  currentPuzzle(): XiangqiPuzzleDef {
    return XIANGQI_ENDGAME_PUZZLES[this.puzzleIndex % XIANGQI_ENDGAME_PUZZLES.length]!;
  }

  private loadPuzzle(index: number): void {
    this.puzzleIndex = index % XIANGQI_ENDGAME_PUZZLES.length;
    const def = this.currentPuzzle();
    this.board = buildXiangqiBoard(def.pieces);
    this.selectedIdx = null;
    this.legalTargets = [];
    this.hintMove = null;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.solvedCount = 0;
    this.attempts = 0;
    this.loadPuzzle(0);
    const def = this.currentPuzzle();
    this.statusMessage = `残局 1「${def.name}」· ${def.motif}`;
    this.timer.start();
    this.onUi?.();
  }

  tapSquare(index: number): boolean {
    if (!this.timer.syncClock()) return false;
    if (index < 0 || index >= XIANGQI_CELL_COUNT) return false;

    const clickedPiece = this.board[index];

    if (this.selectedIdx !== null && this.legalTargets.includes(index)) {
      return this.executeMove(this.selectedIdx, index);
    }

    if (clickedPiece && clickedPiece.side === "red") {
      if (this.selectedIdx === index) {
        this.selectedIdx = null;
        this.legalTargets = [];
        this.statusMessage = "已取消选子，请选择红方棋子发起绝杀";
      } else {
        this.selectedIdx = index;
        this.legalTargets = getLegalXiangqiMovesForPiece(this.board, index);
        const glyph = getXiangqiGlyph(clickedPiece);
        this.statusMessage =
          this.legalTargets.length > 0
            ? `已选中红「${glyph}」，点击金色落点一步绝杀`
            : `红「${glyph}」当前无合法落点，请换一子`;
      }
      this.onUi?.();
      return true;
    }

    if (this.selectedIdx !== null) {
      this.selectedIdx = null;
      this.legalTargets = [];
      this.statusMessage = "该格不可落子，请重新选择红子";
      this.onUi?.();
      return true;
    }

    return false;
  }

  private executeMove(fromIdx: number, toIdx: number): boolean {
    this.attempts += 1;
    const nextBoard = applyXiangqiMove(this.board, fromIdx, toIdx);
    const solved = isXiangqiCheckmate(nextBoard, "black");

    if (solved) {
      const clearedName = this.currentPuzzle().name;
      this.solvedCount += 1;
      const nextCombo = this.combo + 1;
      const comboBonus = Math.min(
        XIANGQI_MAX_COMBO_BONUS,
        Math.max(0, nextCombo - 1) * XIANGQI_COMBO_STEP,
      );
      const gained = XIANGQI_SOLVE_BASE_POINTS + comboBonus;
      this.loadPuzzle(this.puzzleIndex + 1);
      const nextDef = this.currentPuzzle();
      this.statusMessage = `绝杀「${clearedName}」+${gained}！下局「${nextDef.name}」`;
      this.timer.addScore(gained, nextCombo, { syncClock: false });
      this.onUi?.();
      return true;
    }

    const inCheck = isSideInCheck(nextBoard, "black");
    this.selectedIdx = null;
    this.legalTargets = [];
    this.statusMessage = inCheck
      ? "将军但黑将仍有逃路！再思一步绝杀"
      : "未成绝杀！点击红子或使用提示破阵";
    this.timer.resetCombo({ emit: true, syncClock: false });
    this.onUi?.();
    return true;
  }

  requestHint(): boolean {
    if (!this.timer.syncClock()) return false;
    const def = this.currentPuzzle();
    const from = xqIndex(def.solution.fromRow, def.solution.fromCol);
    const to = xqIndex(def.solution.toRow, def.solution.toCol);
    this.hintMove = { from, to };
    this.selectedIdx = from;
    this.legalTargets = getLegalXiangqiMovesForPiece(this.board, from);
    const piece = this.board[from];
    const glyph = piece ? getXiangqiGlyph(piece) : "红子";
    this.statusMessage = `破阵锦囊：出动红「${glyph}」直击高亮绝杀点！`;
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
    this.solvedCount = 0;
    this.attempts = 0;
    this.loadPuzzle(0);
    this.statusMessage = "执红先行！点击红子查看落点，一步绝杀黑将";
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

export const xiangqiEndgameModule: GameModule = {
  manifest: xiangqiEndgameManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: XiangqiEndgameSkinConfig = resolveXiangqiEndgameSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "xiangqi-endgame";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:6px 12px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const puzzlePill = doc.createElement("span");
    const solvedPill = doc.createElement("span");
    topBar.appendChild(puzzlePill);
    topBar.appendChild(solvedPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const motifPill = doc.createElement("span");
    const hintBtn = doc.createElement("button");
    hintBtn.type = "button";
    hintBtn.dataset["action"] = "hint-move";
    hintBtn.textContent = "锦囊提示";
    controlsRow.appendChild(motifPill);
    controlsRow.appendChild(hintBtn);

    const CELL_PX = 48;

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const def = ctrl.currentPuzzle();
      const legalSet = new Set(ctrl.legalTargets);

      puzzlePill.textContent = `残局 ${ctrl.puzzleIndex + 1}/${XIANGQI_ENDGAME_PUZZLES.length} · ${def.name}`;
      puzzlePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(31,7,8,0.88);border:1px solid ${skin.themePrimary};color:#FEF2F2;`;

      solvedPill.textContent = `已破阵 ${ctrl.solvedCount} 局`;
      solvedPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(31,7,8,0.88);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `position:relative;display:grid;grid-template-columns:repeat(5,${CELL_PX}px);grid-template-rows:repeat(6,${CELL_PX}px);padding:10px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F8);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.55),0 0 22px ${skin.themePrimary}3A;`;
      boardFrame.textContent = "";

      for (let i = 0; i < XIANGQI_CELL_COUNT; i += 1) {
        const { row, col } = xqRowCol(i);
        const piece = ctrl.board[i];
        const isSelected = ctrl.selectedIdx === i;
        const isLegalTarget = legalSet.has(i);
        const isHintFrom = ctrl.hintMove?.from === i;
        const isHintTo = ctrl.hintMove?.to === i;
        const inBlackPalace = isInPalace(row, col, "black");
        const inRedPalace = isInPalace(row, col, "red");
        const isRiverEdge = row === 2;

        const cell = doc.createElement("button");
        cell.type = "button";
        cell.dataset["cellIndex"] = String(i);
        cell.dataset["row"] = String(row);
        cell.dataset["col"] = String(col);
        if (piece) {
          cell.dataset["pieceSide"] = piece.side;
          cell.dataset["pieceType"] = piece.type;
        }
        if (isLegalTarget) cell.dataset["legalTarget"] = "1";
        if (isHintTo) cell.dataset["hintTarget"] = "1";

        cell.setAttribute(
          "aria-label",
          `第${row + 1}行第${col + 1}列${piece ? `${piece.side === "red" ? "红方" : "黑方"}${getXiangqiGlyph(piece)}` : isLegalTarget ? "可落点" : "空位"}`,
        );

        const lineColor = "rgba(254,243,199,0.24)";
        const palaceTint = inBlackPalace
          ? "rgba(15,23,42,0.34)"
          : inRedPalace
            ? `${skin.themePrimary}22`
            : "transparent";
        const riverBorder = isRiverEdge
          ? `border-bottom:2px dashed ${skin.accentColor}55;`
          : "";
        cell.style.cssText = `position:relative;width:${CELL_PX}px;height:${CELL_PX}px;border:none;${riverBorder}padding:0;background:linear-gradient(to right,transparent 48%,${lineColor} 48%,${lineColor} 52%,transparent 52%),linear-gradient(to bottom,transparent 48%,${lineColor} 48%,${lineColor} 52%,transparent 52%),${palaceTint};display:flex;align-items:center;justify-content:center;cursor:${piece?.side === "red" || isLegalTarget ? "pointer" : "default"};box-sizing:border-box;`;

        if (piece) {
          const disc = doc.createElement("span");
          const isRed = piece.side === "red";
          const border = isSelected || isHintFrom
            ? `2.5px solid ${skin.accentColor}`
            : isLegalTarget || isHintTo
              ? `2.5px solid ${skin.accentColor}`
              : isRed
                ? `2px solid ${skin.themePrimary}`
                : "2px solid #94A3B8";
          const bg = isRed
            ? "radial-gradient(circle at 35% 28%,#FFFBEB 0%,#FDE68A 62%,#D97706 100%)"
            : "radial-gradient(circle at 35% 28%,#334155 0%,#1E293B 60%,#0F172A 100%)";
          const fg = isRed ? "#B91C1C" : "#F8FAFC";
          const shadow =
            isSelected || isHintFrom || isHintTo
              ? `0 0 14px ${skin.accentColor},0 3px 6px rgba(0,0,0,0.5)`
              : "0 3px 6px rgba(0,0,0,0.5)";
          disc.textContent = getXiangqiGlyph(piece);
          disc.style.cssText = `width:38px;height:38px;border-radius:999px;background:${bg};border:${border};color:${fg};font-size:20px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:${shadow};transform:${isSelected ? "scale(1.08)" : "none"};transition:transform 0.1s ease;`;
          cell.appendChild(disc);
        } else if (isLegalTarget || isHintTo) {
          const dot = doc.createElement("span");
          dot.style.cssText = `width:${isHintTo ? 18 : 14}px;height:${isHintTo ? 18 : 14}px;border-radius:999px;background:${skin.accentColor};border:2px solid #FFFBEB;box-shadow:0 0 12px ${skin.accentColor};display:block;`;
          cell.appendChild(dot);
        }

        cell.addEventListener("click", () => ctrl.tapSquare(i));
        boardFrame.appendChild(cell);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      motifPill.textContent = `破阵 +${XIANGQI_SOLVE_BASE_POINTS} · 楚河汉界 5×6`;
      motifPill.style.cssText = `padding:5px 10px;border-radius:999px;background:rgba(31,7,8,0.82);border:1px solid rgba(255,255,255,0.16);color:#FEF2F2;font-size:10px;font-weight:700;`;

      hintBtn.style.cssText = `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;`;
    };

    const ctrl = new XiangqiEndgameController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    hintBtn.addEventListener("click", () => ctrl.requestHint());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "h" || event.key === "H") {
        event.preventDefault();
        ctrl.requestHint();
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
        skin = resolveXiangqiEndgameSkin(nextSkin);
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
  DEFAULT_XIANGQI_ENDGAME_SKIN,
  engineParamsSchema,
  resolveXiangqiEndgameSkin,
  xiangqiEndgameEngineParamsSchema,
  xiangqiEndgameManifest,
  type XiangqiEndgameEngineParams,
  type XiangqiEndgameSkinConfig,
};
