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
  DEFAULT_MAZE_RUNNER_SKIN,
  engineParamsSchema,
  mazeRunnerEngineParamsSchema,
  mazeRunnerManifest,
  resolveMazeRunnerSkin,
  type MazeRunnerEngineParams,
  type MazeRunnerSkinConfig,
} from "./manifest.js";

export const MAZE_SIZE = 7;
export const MAZE_CELL_COUNT = 49;
export const MAX_MAZE_SCORE = 2000;
export const MAZE_GEM_POINTS = 15;
export const MAZE_EXIT_BASE_POINTS = 45;
export const MAZE_GEM_COUNT = 3;

export type MazeDirection = "up" | "right" | "down" | "left";

export interface MazeCellWalls {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export interface GeneratedMaze {
  readonly size: number;
  readonly cells: readonly MazeCellWalls[];
  readonly start: number;
  readonly exit: number;
  readonly gems: readonly number[];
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

export function clampMazeScore(value: number): number {
  return Math.max(0, Math.min(MAX_MAZE_SCORE, Math.round(value)));
}

export function mazeIndex(row: number, col: number, size = MAZE_SIZE): number {
  return row * size + col;
}

export function mazeCoords(index: number, size = MAZE_SIZE): { row: number; col: number } {
  return { row: Math.floor(index / size), col: index % size };
}

/**
 * Generates a 100% solvable 7x7 maze using deterministic recursive backtracker (DFS).
 * Guarantees a valid path from (0,0) to (6,6) and 3 reachable collectible gems.
 */
export function generateMaze7x7(seed: number): GeneratedMaze {
  const rng = createMulberry32(seed);
  const cells: MazeCellWalls[] = Array.from({ length: MAZE_CELL_COUNT }, () => ({
    top: true,
    right: true,
    bottom: true,
    left: true,
  }));
  const visited = new Uint8Array(MAZE_CELL_COUNT);
  const stack: number[] = [0];
  visited[0] = 1;

  const dirs: readonly {
    readonly dr: number;
    readonly dc: number;
    readonly wall: keyof MazeCellWalls;
    readonly opposite: keyof MazeCellWalls;
  }[] = [
    { dr: -1, dc: 0, wall: "top", opposite: "bottom" },
    { dr: 0, dc: 1, wall: "right", opposite: "left" },
    { dr: 1, dc: 0, wall: "bottom", opposite: "top" },
    { dr: 0, dc: -1, wall: "left", opposite: "right" },
  ];

  while (stack.length > 0) {
    const current = stack[stack.length - 1]!;
    const { row, col } = mazeCoords(current);
    const candidates: {
      readonly nextIdx: number;
      readonly wall: keyof MazeCellWalls;
      readonly opposite: keyof MazeCellWalls;
    }[] = [];

    for (const dir of dirs) {
      const nr = row + dir.dr;
      const nc = col + dir.dc;
      if (nr < 0 || nr >= MAZE_SIZE || nc < 0 || nc >= MAZE_SIZE) continue;
      const nextIdx = mazeIndex(nr, nc);
      if (visited[nextIdx] === 0) {
        candidates.push({ nextIdx, wall: dir.wall, opposite: dir.opposite });
      }
    }

    if (candidates.length === 0) {
      stack.pop();
      continue;
    }

    const pick = candidates[Math.floor(rng() * candidates.length)]!;
    cells[current]![pick.wall] = false;
    cells[pick.nextIdx]![pick.opposite] = false;
    visited[pick.nextIdx] = 1;
    stack.push(pick.nextIdx);
  }

  const start = 0;
  const exit = MAZE_CELL_COUNT - 1;
  const path = findMazeShortestPath(cells, start, exit);
  const gems: number[] = [];
  const used = new Set<number>([start, exit]);

  // Place 1st gem along the solution path and 2 more spread across walkable cells.
  if (path && path.length >= 4) {
    const mid = path[Math.floor(path.length / 2)]!;
    if (!used.has(mid)) {
      gems.push(mid);
      used.add(mid);
    }
  }

  const pool: number[] = [];
  for (let i = 1; i < exit; i += 1) {
    if (!used.has(i)) pool.push(i);
  }
  while (gems.length < MAZE_GEM_COUNT && pool.length > 0) {
    const pickPos = Math.floor(rng() * pool.length);
    const chosen = pool.splice(pickPos, 1)[0]!;
    gems.push(chosen);
  }

  return { size: MAZE_SIZE, cells, start, exit, gems };
}

export function canStepInMaze(
  cells: readonly MazeCellWalls[],
  fromIdx: number,
  direction: MazeDirection,
): number | null {
  const cell = cells[fromIdx];
  if (!cell) return null;
  const { row, col } = mazeCoords(fromIdx);
  if (direction === "up") {
    if (cell.top || row <= 0) return null;
    return mazeIndex(row - 1, col);
  }
  if (direction === "right") {
    if (cell.right || col >= MAZE_SIZE - 1) return null;
    return mazeIndex(row, col + 1);
  }
  if (direction === "down") {
    if (cell.bottom || row >= MAZE_SIZE - 1) return null;
    return mazeIndex(row + 1, col);
  }
  if (cell.left || col <= 0) return null;
  return mazeIndex(row, col - 1);
}

export function findMazeShortestPath(
  cells: readonly MazeCellWalls[],
  startIdx: number,
  targetIdx: number,
): number[] | null {
  const queue: number[] = [startIdx];
  const parent = new Int32Array(MAZE_CELL_COUNT).fill(-1);
  const seen = new Uint8Array(MAZE_CELL_COUNT);
  seen[startIdx] = 1;
  const directions: readonly MazeDirection[] = ["up", "right", "down", "left"];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === targetIdx) {
      const path: number[] = [];
      let cursor = targetIdx;
      while (cursor !== -1) {
        path.push(cursor);
        cursor = parent[cursor]!;
      }
      path.reverse();
      return path;
    }
    for (const dir of directions) {
      const next = canStepInMaze(cells, curr, dir);
      if (next !== null && seen[next] === 0) {
        seen[next] = 1;
        parent[next] = curr;
        queue.push(next);
      }
    }
  }
  return null;
}

export class MazeRunnerController {
  floor = 1;
  playerPos = 0;
  collectedGems = new Set<number>();
  visitedTrail = new Set<number>([0]);
  maze: GeneratedMaze;

  private readonly timer: DomScoreTimer;

  constructor(
    durSec: number,
    onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 202607,
    now: () => number = () => Date.now(),
  ) {
    this.timer = createScoreTimer({
      durationSec: durSec,
      tickIntervalMs: 100,
      progressEmitIntervalMs: 100,
      maxScore: MAX_MAZE_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({ floorsCleared: this.floor - 1 }),
      onFinish: () => this.onUi?.(),
    });
    this.maze = generateMaze7x7(this.baseSeed);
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

  set combo(value: number) {
    this.timer.setScore(this.score, value);
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  private loadFloor(floorNum: number): void {
    this.floor = floorNum;
    this.maze = generateMaze7x7(this.baseSeed + floorNum * 7919);
    this.playerPos = this.maze.start;
    this.collectedGems = new Set<number>();
    this.visitedTrail = new Set<number>([this.maze.start]);
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.loadFloor(1);
    this.timer.start();
    this.onUi?.();
  }

  move(direction: MazeDirection): boolean {
    if (!this.timer.syncClock()) return false;
    const nextIdx = canStepInMaze(this.maze.cells, this.playerPos, direction);
    if (nextIdx === null) return false;
    this.playerPos = nextIdx;
    this.visitedTrail.add(nextIdx);

    let gained = 0;
    let nextCombo = this.combo;
    if (this.maze.gems.includes(nextIdx) && !this.collectedGems.has(nextIdx)) {
      this.collectedGems.add(nextIdx);
      nextCombo += 1;
      gained += MAZE_GEM_POINTS;
    }

    if (nextIdx === this.maze.exit) {
      nextCombo += 1;
      const comboBonus = Math.min(30, (nextCombo - 1) * 5);
      gained += MAZE_EXIT_BASE_POINTS + comboBonus;
      this.loadFloor(this.floor + 1);
    }

    if (gained > 0) {
      this.timer.addScore(gained, nextCombo, { syncClock: false });
    }

    this.onUi?.();
    return true;
  }

  tapCell(targetIdx: number): boolean {
    if (!this.timer.syncClock()) return false;
    const curr = mazeCoords(this.playerPos);
    const next = mazeCoords(targetIdx);
    const dr = next.row - curr.row;
    const dc = next.col - curr.col;
    if (Math.abs(dr) + Math.abs(dc) !== 1) return false;
    if (dr === -1) return this.move("up");
    if (dr === 1) return this.move("down");
    if (dc === -1) return this.move("left");
    return this.move("right");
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
    this.loadFloor(1);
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

export const mazeRunnerModule: GameModule = {
  manifest: mazeRunnerManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: MazeRunnerSkinConfig = resolveMazeRunnerSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:8px 14px;box-sizing:border-box;user-select:none;";

    const statusBar = doc.createElement("div");
    statusBar.style.cssText =
      "width:100%;max-width:274px;display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:800;";
    const floorPill = doc.createElement("span");
    const gemPill = doc.createElement("span");
    statusBar.appendChild(floorPill);
    statusBar.appendChild(gemPill);

    const gridWrap = doc.createElement("div");
    gridWrap.style.cssText =
      "display:grid;grid-template-columns:repeat(7,36px);grid-template-rows:repeat(7,36px);padding:8px;border-radius:16px;box-shadow:0 12px 28px rgba(0,0,0,0.48);";

    const dpad = doc.createElement("div");
    dpad.style.cssText =
      "display:grid;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(2,40px);gap:6px;margin-top:2px;";

    const sync = () => {
      if (destroyed) return;
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      floorPill.textContent = `霓虹迷宫 第 ${ctrl.floor} 层`;
      floorPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(2,6,23,0.78);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;
      gemPill.textContent = `◆ 宝石 ${ctrl.collectedGems.size}/${ctrl.maze.gems.length}`;
      gemPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(2,6,23,0.78);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      gridWrap.style.background = `linear-gradient(160deg, ${skin.themeBgTop}E8, ${skin.themeBgBottom}F5)`;
      gridWrap.style.border = `2px solid ${skin.themePrimary}`;
      gridWrap.textContent = "";

      const wallCss = `2px solid ${skin.themePrimary}`;
      const openCss = "1px solid rgba(255,255,255,0.06)";

      for (let i = 0; i < MAZE_CELL_COUNT; i += 1) {
        const walls = ctrl.maze.cells[i]!;
        const isPlayer = ctrl.playerPos === i;
        const isExit = ctrl.maze.exit === i;
        const hasGem =
          ctrl.maze.gems.includes(i) && !ctrl.collectedGems.has(i);
        const visited = ctrl.visitedTrail.has(i);

        const cell = doc.createElement("button");
        cell.type = "button";
        cell.dataset["cellIndex"] = String(i);
        cell.setAttribute("aria-label", `迷宫格 ${i}`);
        cell.style.cssText = `width:36px;height:36px;padding:0;margin:0;box-sizing:border-box;border-top:${walls.top ? wallCss : openCss};border-right:${walls.right ? wallCss : openCss};border-bottom:${walls.bottom ? wallCss : openCss};border-left:${walls.left ? wallCss : openCss};background:${isPlayer ? `${skin.themePrimary}44` : visited ? "rgba(6,182,212,0.12)" : "rgba(2,6,23,0.45)"};display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;font-weight:900;color:#fff;`;

        if (isPlayer) {
          const orb = doc.createElement("span");
          orb.style.cssText = `width:18px;height:18px;border-radius:999px;background:radial-gradient(circle,#fff 15%,${skin.themePrimary} 80%);box-shadow:0 0 12px ${skin.themePrimary};display:block;`;
          cell.appendChild(orb);
        } else if (isExit) {
          const portal = doc.createElement("span");
          portal.textContent = "◎";
          portal.style.cssText = `color:${skin.accentColor};font-size:20px;line-height:1;text-shadow:0 0 10px ${skin.accentColor};`;
          cell.appendChild(portal);
        } else if (hasGem) {
          const gem = doc.createElement("span");
          gem.textContent = "◆";
          gem.style.cssText = `color:${skin.accentColor};font-size:15px;line-height:1;text-shadow:0 0 8px ${skin.accentColor};`;
          cell.appendChild(gem);
        }

        cell.addEventListener("click", () => ctrl.tapCell(i));
        gridWrap.appendChild(cell);
      }

      dpad.textContent = "";
      const makeBtn = (label: string, dir: MazeDirection | null, aria: string) => {
        if (dir === null) {
          const spacer = doc.createElement("div");
          return spacer;
        }
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.textContent = label;
        btn.setAttribute("aria-label", aria);
        btn.style.cssText = `height:40px;border-radius:12px;border:2px solid ${skin.themePrimary};background:linear-gradient(150deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:18px;font-weight:900;cursor:pointer;box-shadow:0 4px 10px rgba(0,0,0,0.35);`;
        btn.addEventListener("click", () => ctrl.move(dir));
        return btn;
      };

      dpad.appendChild(makeBtn("", null, ""));
      dpad.appendChild(makeBtn("↑", "up", "向上移动"));
      dpad.appendChild(makeBtn("", null, ""));
      dpad.appendChild(makeBtn("←", "left", "向左移动"));
      dpad.appendChild(makeBtn("↓", "down", "向下移动"));
      dpad.appendChild(makeBtn("→", "right", "向右移动"));
    };

    let destroyed = false;

    const ctrl = new MazeRunnerController(
      ctx.snapshot.rules.gameDurationSec ?? 40,
      (e) => {
        if (!destroyed) ctx.emit(e);
      },
      sync,
    );

    const onKeyDown = (event: KeyboardEvent) => {
      if (destroyed || ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      const key = event.key.toLowerCase();
      if (key === "arrowup" || key === "w") {
        event.preventDefault();
        ctrl.move("up");
      } else if (key === "arrowright" || key === "d") {
        event.preventDefault();
        ctrl.move("right");
      } else if (key === "arrowdown" || key === "s") {
        event.preventDefault();
        ctrl.move("down");
      } else if (key === "arrowleft" || key === "a") {
        event.preventDefault();
        ctrl.move("left");
      }
    };
    doc.addEventListener("keydown", onKeyDown);

    root.appendChild(statusBar);
    root.appendChild(gridWrap);
    root.appendChild(dpad);
    ctx.container.textContent = "";
    ctx.container.appendChild(root);
    sync();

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
        skin = resolveMazeRunnerSkin(nextSkin);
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
  DEFAULT_MAZE_RUNNER_SKIN,
  engineParamsSchema,
  mazeRunnerEngineParamsSchema,
  mazeRunnerManifest,
  resolveMazeRunnerSkin,
  type MazeRunnerEngineParams,
  type MazeRunnerSkinConfig,
};
