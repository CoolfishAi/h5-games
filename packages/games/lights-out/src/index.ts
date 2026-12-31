import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  DEFAULT_LIGHTS_OUT_SKIN,
  engineParamsSchema,
  lightsOutEngineParamsSchema,
  lightsOutManifest,
  resolveLightsOutSkin,
  type LightsOutEngineParams,
  type LightsOutSkinConfig,
} from "./manifest.js";

export const MAX_LIGHTS_OUT_SCORE = 2000;
export const LIGHTS_OUT_CLEAR_BONUS = 55;
export const LIGHTS_OUT_PAR_BONUS = 25;
export const LIGHTS_OUT_GOOD_BONUS = 15;
export const LIGHTS_OUT_FAIR_BONUS = 8;

export interface LightsOutPuzzle {
  readonly levelIndex: number;
  readonly size: 3 | 4;
  readonly initialBoard: readonly boolean[];
  readonly solutionClicks: readonly number[];
  readonly parMoves: number;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampLightsOutScore(value: number): number {
  return Math.max(0, Math.min(MAX_LIGHTS_OUT_SCORE, Math.round(value)));
}

export function getLightsOutStageSize(levelIndex: number): 3 | 4 {
  return levelIndex < 2 ? 3 : 4;
}

export function getLightsOutScrambleDepth(levelIndex: number): number {
  if (levelIndex === 0) return 3;
  if (levelIndex === 1) return 4;
  if (levelIndex === 2) return 4;
  return 5;
}

export function getLightsOutCrossIndices(size: number, index: number): number[] {
  const total = size * size;
  if (index < 0 || index >= total) return [];
  const r = Math.floor(index / size);
  const c = index % size;
  const targets = [index];
  if (r > 0) targets.push((r - 1) * size + c);
  if (r < size - 1) targets.push((r + 1) * size + c);
  if (c > 0) targets.push(r * size + (c - 1));
  if (c < size - 1) targets.push(r * size + (c + 1));
  return targets;
}

export function toggleLightsOutBoard(
  board: readonly boolean[],
  size: number,
  index: number,
): boolean[] {
  const next = [...board];
  for (const target of getLightsOutCrossIndices(size, index)) {
    next[target] = !next[target];
  }
  return next;
}

export function isLightsOutSolved(board: readonly boolean[]): boolean {
  return board.length > 0 && board.every(Boolean);
}

export function computeLightsOutEfficiencyBonus(moves: number, parMoves: number): number {
  if (moves <= parMoves) return LIGHTS_OUT_PAR_BONUS;
  if (moves <= parMoves + 2) return LIGHTS_OUT_GOOD_BONUS;
  if (moves <= parMoves + 4) return LIGHTS_OUT_FAIR_BONUS;
  return 0;
}

/**
 * Generates a 100% mathematically solvable Lights-Out board by applying
 * `depth` distinct reverse toggles starting from the all-lit solved state.
 */
export function generateLightsOutPuzzle(
  levelIndex: number,
  baseSeed = 202620,
): LightsOutPuzzle {
  const size = getLightsOutStageSize(levelIndex);
  const depth = getLightsOutScrambleDepth(levelIndex);
  const total = size * size;

  for (let attempt = 0; attempt < 32; attempt += 1) {
    const rng = createMulberry32(baseSeed + levelIndex * 7919 + attempt * 313);
    const pool = Array.from({ length: total }, (_, idx) => idx);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i]!;
      pool[i] = pool[j]!;
      pool[j] = tmp;
    }
    const solutionClicks = pool.slice(0, depth).sort((a, b) => a - b);
    let board: boolean[] = Array.from({ length: total }, () => true);
    for (const clickIdx of solutionClicks) {
      board = toggleLightsOutBoard(board, size, clickIdx);
    }
    if (!isLightsOutSolved(board)) {
      return {
        levelIndex,
        size,
        initialBoard: board,
        solutionClicks,
        parMoves: solutionClicks.length,
      };
    }
  }

  // Deterministic non-trivial fallback: toggle 3 distinct cells from all-lit
  const fallbackClicks = [0, size + 1, total - 1];
  let fallbackBoard: boolean[] = Array.from({ length: total }, () => true);
  for (const idx of fallbackClicks) {
    fallbackBoard = toggleLightsOutBoard(fallbackBoard, size, idx);
  }
  return {
    levelIndex,
    size,
    initialBoard: fallbackBoard,
    solutionClicks: fallbackClicks,
    parMoves: fallbackClicks.length,
  };
}

export class LightsOutController {
  score = 0;
  combo = 0;
  elapsedMs = 0;
  levelIndex = 0;
  clearedBoards = 0;
  moves = 0;
  puzzle: LightsOutPuzzle;
  board: boolean[] = [];
  statusMessage = "轻触灯泡，点亮全盘霓虹灯珠";
  phase: "idle" | "playing" | "paused" | "ended" = "idle";

  private timer: ReturnType<typeof setInterval> | null = null;
  private lastWallMs: number | null = null;
  private destroyed = false;

  constructor(
    private readonly durSec: number,
    private readonly onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 202620,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.puzzle = generateLightsOutPuzzle(0, this.baseSeed);
    this.board = [...this.puzzle.initialBoard];
  }

  private loadLevel(level: number): void {
    this.levelIndex = level;
    this.puzzle = generateLightsOutPuzzle(level, this.baseSeed);
    this.board = [...this.puzzle.initialBoard];
    this.moves = 0;
  }

  litCount(): number {
    let count = 0;
    for (const lit of this.board) {
      if (lit) count += 1;
    }
    return count;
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
    this.clearedBoards = 0;
    this.loadLevel(0);
    this.statusMessage = `目标：全部点亮 (${this.puzzle.parMoves} 步可解)`;
    this.phase = "playing";
    const totalMs = Math.max(1, this.durSec * 1000);
    this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 });
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.startInterval();
    this.onUi?.();
  }

  toggleCell(index: number): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    if (index < 0 || index >= this.board.length) return false;

    this.board = toggleLightsOutBoard(this.board, this.puzzle.size, index);
    this.moves += 1;

    if (isLightsOutSolved(this.board)) {
      this.clearedBoards += 1;
      this.combo += 1;
      const effBonus = computeLightsOutEfficiencyBonus(this.moves, this.puzzle.parMoves);
      const comboBonus = Math.min(20, (this.combo - 1) * 5);
      const gained = LIGHTS_OUT_CLEAR_BONUS + effBonus + comboBonus;
      const nextScore = clampLightsOutScore(this.score + gained);
      const delta = nextScore - this.score;
      this.score = nextScore;

      this.loadLevel(this.levelIndex + 1);
      this.statusMessage = `全亮通关 +${gained}！挑战第 ${this.levelIndex + 1} 关`;
      this.onEmit({
        kind: "score",
        score: this.score,
        delta,
        combo: this.combo,
      });
    } else {
      const remainingOff = this.board.length - this.litCount();
      this.statusMessage = `还差 ${remainingOff} 盏灯珠亮起`;
    }

    this.onUi?.();
    return true;
  }

  resetCurrentBoard(): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    const hadCombo = this.combo > 0;
    this.board = [...this.puzzle.initialBoard];
    this.moves = 0;
    this.combo = 0;
    this.statusMessage = `已重置本盘（参考 ${this.puzzle.parMoves} 步）`;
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
        metrics: { clearedBoards: this.clearedBoards },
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
    this.clearedBoards = 0;
    this.loadLevel(0);
    this.statusMessage = "轻触灯泡，点亮全盘霓虹灯珠";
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

export const lightsOutModule: GameModule = {
  manifest: lightsOutManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: LightsOutSkinConfig = resolveLightsOutSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "lights-out";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px 14px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const stagePill = doc.createElement("span");
    const litPill = doc.createElement("span");
    topBar.appendChild(stagePill);
    topBar.appendChild(litPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:12px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const movesPill = doc.createElement("span");
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-board";
    resetBtn.textContent = "↺ 重置本盘";
    controlsRow.appendChild(movesPill);
    controlsRow.appendChild(resetBtn);

    const sync = () => {
      const size = ctrl.puzzle.size;
      const total = size * size;
      const cellPx = size === 3 ? 76 : 58;

      stagePill.textContent = `第 ${ctrl.levelIndex + 1} 关 · ${size}×${size}`;
      stagePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(7,11,30,0.82);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;

      litPill.textContent = `已亮 ${ctrl.litCount()}/${total}`;
      litPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(7,11,30,0.82);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `display:grid;grid-template-columns:repeat(${size},${cellPx}px);grid-template-rows:repeat(${size},${cellPx}px);gap:10px;padding:12px;border-radius:20px;background:linear-gradient(160deg,${skin.themeBgTop}EC,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 14px 32px rgba(0,0,0,0.48),0 0 22px ${skin.themePrimary}33;`;
      boardFrame.textContent = "";

      for (let i = 0; i < total; i += 1) {
        const lit = ctrl.board[i] ?? false;
        const r = Math.floor(i / size);
        const c = i % size;
        const bulb = doc.createElement("button");
        bulb.type = "button";
        bulb.dataset["cellIndex"] = String(i);
        bulb.dataset["lit"] = lit ? "1" : "0";
        bulb.setAttribute(
          "aria-label",
          `第${r + 1}行第${c + 1}列霓虹灯${lit ? "已亮" : "熄灭"}`,
        );
        bulb.textContent = lit ? "✦" : "○";
        bulb.style.cssText = lit
          ? `width:${cellPx}px;height:${cellPx}px;border-radius:16px;border:2px solid ${skin.accentColor};background:radial-gradient(circle at 35% 30%,#FFFFFF 0%,${skin.accentColor} 28%,${skin.themePrimary} 100%);color:#0F172A;font-size:${size === 3 ? 28 : 22}px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 0 18px ${skin.themePrimary}CC,inset 0 2px 8px rgba(255,255,255,0.65);transition:transform 0.1s ease;`
          : `width:${cellPx}px;height:${cellPx}px;border-radius:16px;border:2px solid ${skin.themePrimary}55;background:linear-gradient(160deg,rgba(15,23,42,0.88),rgba(2,6,23,0.95));color:rgba(148,163,184,0.45);font-size:${size === 3 ? 22 : 18}px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 3px 10px rgba(0,0,0,0.65);transition:transform 0.1s ease;`;
        bulb.addEventListener("click", () => ctrl.toggleCell(i));
        boardFrame.appendChild(bulb);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      movesPill.textContent = `步数 ${ctrl.moves} · 参考 ${ctrl.puzzle.parMoves} 步`;
      movesPill.style.cssText = `padding:5px 12px;border-radius:999px;background:rgba(7,11,30,0.78);border:1px solid rgba(255,255,255,0.18);color:#E2E8F0;font-size:11px;font-weight:700;`;

      resetBtn.style.cssText = `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;
    };

    const ctrl = new LightsOutController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    resetBtn.addEventListener("click", () => ctrl.resetCurrentBoard());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.resetCurrentBoard();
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
        skin = resolveLightsOutSkin(nextSkin);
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
  DEFAULT_LIGHTS_OUT_SKIN,
  engineParamsSchema,
  lightsOutEngineParamsSchema,
  lightsOutManifest,
  resolveLightsOutSkin,
  type LightsOutEngineParams,
  type LightsOutSkinConfig,
};
