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
  DEFAULT_PARK_ESCAPE_SKIN,
  engineParamsSchema,
  parkEscapeEngineParamsSchema,
  parkEscapeManifest,
  resolveParkEscapeSkin,
  type ParkEscapeEngineParams,
  type ParkEscapeSkinConfig,
} from "./manifest.js";

export const PARK_GRID_SIZE = 6;
export const PARK_EXIT_ROW = 2;
export const PARK_EXIT_COL = 5;
export const MAX_PARK_ESCAPE_SCORE = 2000;
export const PARK_LEVEL_CLEAR_BASE = 35;
export const PARK_PAR_BONUS = 20;
export const PARK_GOOD_BONUS = 12;
export const PARK_FAIR_BONUS = 6;

export type VehicleOrientation = "h" | "v";

export interface ParkVehicle {
  readonly id: string;
  readonly row: number;
  readonly col: number;
  readonly length: 2 | 3;
  readonly orientation: VehicleOrientation;
  readonly isHero?: boolean;
  readonly color: string;
  readonly label: string;
}

export interface ParkLevelDef {
  readonly id: string;
  readonly name: string;
  readonly parMoves: number;
  readonly vehicles: readonly ParkVehicle[];
}

export interface ParkSolveStep {
  readonly vehicleId: string;
  readonly delta: number;
}

export interface ParkSolveResult {
  readonly solvable: boolean;
  readonly minMoves: number;
  readonly solution: readonly ParkSolveStep[];
}

export const PARK_ESCAPE_LEVELS: readonly ParkLevelDef[] = [
  {
    id: "pe-01",
    name: "新手通道",
    parMoves: 3,
    vehicles: [
      { id: "hero", row: 2, col: 1, length: 2, orientation: "h", isHero: true, color: "#EF4444", label: "跑车" },
      { id: "v1", row: 1, col: 3, length: 3, orientation: "v", color: "#3B82F6", label: "货车" },
      { id: "h1", row: 4, col: 2, length: 2, orientation: "h", color: "#10B981", label: "轿车" },
      { id: "v2", row: 0, col: 5, length: 2, orientation: "v", color: "#8B5CF6", label: "商务" },
    ],
  },
  {
    id: "pe-02",
    name: "双车让道",
    parMoves: 4,
    vehicles: [
      { id: "hero", row: 2, col: 0, length: 2, orientation: "h", isHero: true, color: "#EF4444", label: "跑车" },
      { id: "v1", row: 0, col: 2, length: 3, orientation: "v", color: "#3B82F6", label: "巴士" },
      { id: "h1", row: 3, col: 2, length: 2, orientation: "h", color: "#10B981", label: "轿车" },
      { id: "v2", row: 2, col: 4, length: 2, orientation: "v", color: "#F59E0B", label: "吉普" },
      { id: "v3", row: 3, col: 0, length: 2, orientation: "v", color: "#8B5CF6", label: "货车" },
    ],
  },
  {
    id: "pe-03",
    name: "错峰变道",
    parMoves: 5,
    vehicles: [
      { id: "hero", row: 2, col: 0, length: 2, orientation: "h", isHero: true, color: "#EF4444", label: "跑车" },
      { id: "v1", row: 0, col: 2, length: 3, orientation: "v", color: "#3B82F6", label: "巴士" },
      { id: "v3", row: 3, col: 0, length: 2, orientation: "v", color: "#6366F1", label: "商务" },
      { id: "h1", row: 3, col: 2, length: 2, orientation: "h", color: "#10B981", label: "轿车" },
      { id: "v2", row: 2, col: 4, length: 2, orientation: "v", color: "#F59E0B", label: "吉普" },
      { id: "h2", row: 0, col: 3, length: 2, orientation: "h", color: "#06B6D4", label: "房车" },
      { id: "h3", row: 5, col: 3, length: 2, orientation: "h", color: "#EC4899", label: "皮卡" },
    ],
  },
  {
    id: "pe-04",
    name: "地库突围",
    parMoves: 6,
    vehicles: [
      { id: "hero", row: 2, col: 0, length: 2, orientation: "h", isHero: true, color: "#EF4444", label: "跑车" },
      { id: "v1", row: 0, col: 2, length: 3, orientation: "v", color: "#3B82F6", label: "巴士" },
      { id: "v0", row: 3, col: 0, length: 2, orientation: "v", color: "#6366F1", label: "商务" },
      { id: "h1", row: 3, col: 2, length: 2, orientation: "h", color: "#10B981", label: "轿车" },
      { id: "v2", row: 2, col: 4, length: 2, orientation: "v", color: "#F59E0B", label: "吉普" },
      { id: "h2", row: 0, col: 3, length: 2, orientation: "h", color: "#06B6D4", label: "房车" },
      { id: "h3", row: 5, col: 3, length: 2, orientation: "h", color: "#EC4899", label: "皮卡" },
      { id: "v4", row: 1, col: 5, length: 3, orientation: "v", color: "#A855F7", label: "重卡" },
    ],
  },
  {
    id: "pe-05",
    name: "高峰堵车",
    parMoves: 7,
    vehicles: [
      { id: "hero", row: 2, col: 0, length: 2, orientation: "h", isHero: true, color: "#EF4444", label: "跑车" },
      { id: "h0", row: 3, col: 0, length: 2, orientation: "h", color: "#6366F1", label: "商务" },
      { id: "v1", row: 0, col: 2, length: 3, orientation: "v", color: "#3B82F6", label: "巴士" },
      { id: "h1", row: 3, col: 2, length: 2, orientation: "h", color: "#10B981", label: "轿车" },
      { id: "v2", row: 2, col: 4, length: 2, orientation: "v", color: "#F59E0B", label: "吉普" },
      { id: "h2", row: 0, col: 3, length: 2, orientation: "h", color: "#06B6D4", label: "房车" },
      { id: "h3", row: 4, col: 3, length: 2, orientation: "h", color: "#EC4899", label: "皮卡" },
      { id: "h4", row: 5, col: 4, length: 2, orientation: "h", color: "#14B8A6", label: "电车" },
      { id: "v4", row: 1, col: 5, length: 3, orientation: "v", color: "#A855F7", label: "重卡" },
    ],
  },
  {
    id: "pe-06",
    name: "王牌倒车",
    parMoves: 9,
    vehicles: [
      { id: "hero", row: 2, col: 1, length: 2, orientation: "h", isHero: true, color: "#EF4444", label: "跑车" },
      { id: "v0", row: 0, col: 0, length: 3, orientation: "v", color: "#6366F1", label: "货车" },
      { id: "v6", row: 3, col: 2, length: 2, orientation: "v", color: "#06B6D4", label: "吉普" },
      { id: "h1", row: 3, col: 3, length: 2, orientation: "h", color: "#10B981", label: "轿车" },
      { id: "v1", row: 0, col: 3, length: 3, orientation: "v", color: "#3B82F6", label: "巴士" },
      { id: "v2", row: 1, col: 5, length: 3, orientation: "v", color: "#A855F7", label: "重卡" },
      { id: "h2", row: 4, col: 4, length: 2, orientation: "h", color: "#F59E0B", label: "房车" },
      { id: "h3", row: 5, col: 3, length: 2, orientation: "h", color: "#EC4899", label: "皮卡" },
    ],
  },
];

export function clampParkEscapeScore(value: number): number {
  return Math.max(0, Math.min(MAX_PARK_ESCAPE_SCORE, Math.round(value)));
}

export function buildOccupancyGrid(
  vehicles: readonly ParkVehicle[],
): (string | null)[][] | null {
  const grid: (string | null)[][] = Array.from({ length: PARK_GRID_SIZE }, () =>
    Array.from({ length: PARK_GRID_SIZE }, () => null),
  );
  for (const v of vehicles) {
    for (let i = 0; i < v.length; i += 1) {
      const r = v.orientation === "v" ? v.row + i : v.row;
      const c = v.orientation === "h" ? v.col + i : v.col;
      if (r < 0 || r >= PARK_GRID_SIZE || c < 0 || c >= PARK_GRID_SIZE) {
        return null;
      }
      if (grid[r]![c] !== null) {
        return null;
      }
      grid[r]![c] = v.id;
    }
  }
  return grid;
}

export function isParkEscapeSolved(vehicles: readonly ParkVehicle[]): boolean {
  const hero = vehicles.find((v) => v.isHero || v.id === "hero");
  if (!hero || hero.orientation !== "h") return false;
  return hero.row === PARK_EXIT_ROW && hero.col + hero.length - 1 === PARK_EXIT_COL;
}

export function getVehicleSlideBounds(
  vehicles: readonly ParkVehicle[],
  vehicleId: string,
): { readonly minDelta: number; readonly maxDelta: number } {
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) return { minDelta: 0, maxDelta: 0 };
  const grid = buildOccupancyGrid(vehicles);
  if (!grid) return { minDelta: 0, maxDelta: 0 };

  let minDelta = 0;
  let maxDelta = 0;
  if (vehicle.orientation === "h") {
    while (vehicle.col + minDelta - 1 >= 0 && grid[vehicle.row]![vehicle.col + minDelta - 1] === null) {
      minDelta -= 1;
    }
    while (
      vehicle.col + vehicle.length + maxDelta < PARK_GRID_SIZE &&
      grid[vehicle.row]![vehicle.col + vehicle.length + maxDelta] === null
    ) {
      maxDelta += 1;
    }
  } else {
    while (vehicle.row + minDelta - 1 >= 0 && grid[vehicle.row + minDelta - 1]![vehicle.col] === null) {
      minDelta -= 1;
    }
    while (
      vehicle.row + vehicle.length + maxDelta < PARK_GRID_SIZE &&
      grid[vehicle.row + vehicle.length + maxDelta]![vehicle.col] === null
    ) {
      maxDelta += 1;
    }
  }
  return { minDelta, maxDelta };
}

export function slideParkVehicle(
  vehicles: readonly ParkVehicle[],
  vehicleId: string,
  delta: number,
): ParkVehicle[] | null {
  if (!Number.isInteger(delta) || delta === 0) return null;
  const bounds = getVehicleSlideBounds(vehicles, vehicleId);
  if (delta < bounds.minDelta || delta > bounds.maxDelta) return null;
  return vehicles.map((v) => {
    if (v.id !== vehicleId) return v;
    return v.orientation === "h"
      ? { ...v, col: v.col + delta }
      : { ...v, row: v.row + delta };
  });
}

export function computeParkParBonus(moves: number, parMoves: number): number {
  if (moves <= parMoves) return PARK_PAR_BONUS;
  if (moves <= parMoves + 2) return PARK_GOOD_BONUS;
  if (moves <= parMoves + 5) return PARK_FAIR_BONUS;
  return 0;
}

function encodeParkState(vehicles: readonly ParkVehicle[]): string {
  return vehicles.map((v) => `${v.row},${v.col}`).join("|");
}

export function solveParkEscapeLevel(
  initialVehicles: readonly ParkVehicle[],
  maxStates = 6000,
): ParkSolveResult {
  if (!buildOccupancyGrid(initialVehicles)) {
    return { solvable: false, minMoves: -1, solution: [] };
  }
  if (isParkEscapeSolved(initialVehicles)) {
    return { solvable: true, minMoves: 0, solution: [] };
  }

  interface QueueNode {
    readonly state: readonly ParkVehicle[];
    readonly path: readonly ParkSolveStep[];
  }

  const startKey = encodeParkState(initialVehicles);
  const visited = new Set<string>([startKey]);
  const queue: QueueNode[] = [{ state: initialVehicles, path: [] }];
  let head = 0;

  while (head < queue.length && visited.size <= maxStates) {
    const node = queue[head]!;
    head += 1;

    for (const v of node.state) {
      const bounds = getVehicleSlideBounds(node.state, v.id);
      for (let d = bounds.minDelta; d <= bounds.maxDelta; d += 1) {
        if (d === 0) continue;
        const next = slideParkVehicle(node.state, v.id, d);
        if (!next) continue;
        const key = encodeParkState(next);
        if (visited.has(key)) continue;
        const nextPath = [...node.path, { vehicleId: v.id, delta: d }];
        if (isParkEscapeSolved(next)) {
          return { solvable: true, minMoves: nextPath.length, solution: nextPath };
        }
        visited.add(key);
        queue.push({ state: next, path: nextPath });
      }
    }
  }

  return { solvable: false, minMoves: -1, solution: [] };
}

export class ParkEscapeController {
  levelIndex = 0;
  clearedLevels = 0;
  moves = 0;
  vehicles: ParkVehicle[] = [];
  selectedVehicleId = "hero";
  statusMessage = "选中车辆后点击方向键、空位或拖动，助红跑车驶出右侧出口";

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
      maxScore: MAX_PARK_ESCAPE_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({ clearedLevels: this.clearedLevels }),
      onFinish: () => this.onUi?.(),
    });
    this.loadLevel(0);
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

  currentLevel(): ParkLevelDef {
    return PARK_ESCAPE_LEVELS[this.levelIndex % PARK_ESCAPE_LEVELS.length]!;
  }

  private loadLevel(index: number): void {
    this.levelIndex = index % PARK_ESCAPE_LEVELS.length;
    const def = this.currentLevel();
    this.vehicles = def.vehicles.map((v) => ({ ...v }));
    this.selectedVehicleId = "hero";
    this.moves = 0;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.clearedLevels = 0;
    this.loadLevel(0);
    const def = this.currentLevel();
    this.statusMessage = `第 1 关「${def.name}」· 参考 ${def.parMoves} 步脱困`;
    this.timer.start();
    this.onUi?.();
  }

  selectVehicle(vehicleId: string): boolean {
    if (!this.timer.syncClock()) return false;
    const found = this.vehicles.find((v) => v.id === vehicleId);
    if (!found) return false;
    this.selectedVehicleId = vehicleId;
    this.statusMessage = `已选中「${found.label}」(${found.orientation === "h" ? "左右滑移" : "上下滑移"})`;
    this.onUi?.();
    return true;
  }

  slideSelected(delta: number): boolean {
    return this.slideById(this.selectedVehicleId, delta);
  }

  slideById(vehicleId: string, delta: number): boolean {
    if (!this.timer.syncClock()) return false;
    const next = slideParkVehicle(this.vehicles, vehicleId, delta);
    if (!next) return false;

    this.vehicles = next;
    this.selectedVehicleId = vehicleId;
    this.moves += 1;

    if (isParkEscapeSolved(this.vehicles)) {
      const def = this.currentLevel();
      this.clearedLevels += 1;
      const nextCombo = this.combo + 1;
      const parBonus = computeParkParBonus(this.moves, def.parMoves);
      const comboBonus = Math.min(20, Math.max(0, nextCombo - 1) * 5);
      const gained = PARK_LEVEL_CLEAR_BASE + parBonus + comboBonus;
      const clearedName = def.name;
      this.loadLevel(this.levelIndex + 1);
      this.statusMessage = `「${clearedName}」红车脱困 +${gained}！挑战「${this.currentLevel().name}」`;
      this.timer.addScore(gained, nextCombo, { syncClock: false });
    } else {
      const moved = this.vehicles.find((v) => v.id === vehicleId);
      this.statusMessage = `已挪动「${moved?.label ?? vehicleId}」· 第 ${this.moves} 步`;
    }

    this.onUi?.();
    return true;
  }

  tapEmptyCell(row: number, col: number): boolean {
    if (!this.timer.syncClock()) return false;
    const selected = this.vehicles.find((v) => v.id === this.selectedVehicleId);
    if (!selected) return false;
    let delta = 0;
    if (selected.orientation === "h" && row === selected.row) {
      if (col < selected.col) {
        delta = col - selected.col;
      } else if (col >= selected.col + selected.length) {
        delta = col - (selected.col + selected.length - 1);
      }
    } else if (selected.orientation === "v" && col === selected.col) {
      if (row < selected.row) {
        delta = row - selected.row;
      } else if (row >= selected.row + selected.length) {
        delta = row - (selected.row + selected.length - 1);
      }
    }
    if (delta === 0) return false;
    return this.slideById(selected.id, delta);
  }

  resetCurrentLevel(): boolean {
    if (!this.timer.syncClock()) return false;
    const def = this.currentLevel();
    this.vehicles = def.vehicles.map((v) => ({ ...v }));
    this.selectedVehicleId = "hero";
    this.moves = 0;
    this.statusMessage = `已重置「${def.name}」（参考 ${def.parMoves} 步）`;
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
    this.clearedLevels = 0;
    this.loadLevel(0);
    this.statusMessage = "选中车辆后点击方向键、空位或拖动，助红跑车驶出右侧出口";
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

export const parkEscapeModule: GameModule = {
  manifest: parkEscapeManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: ParkEscapeSkinConfig = resolveParkEscapeSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "park-escape";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:6px 12px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:302px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const stagePill = doc.createElement("span");
    const movesPill = doc.createElement("span");
    topBar.appendChild(stagePill);
    topBar.appendChild(movesPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:302px;display:flex;align-items:center;justify-content:space-between;gap:6px;";
    const dirGroup = doc.createElement("div");
    dirGroup.style.cssText = "display:flex;align-items:center;gap:6px;";
    const prevBtn = doc.createElement("button");
    prevBtn.type = "button";
    prevBtn.dataset["action"] = "slide-neg";
    const nextBtn = doc.createElement("button");
    nextBtn.type = "button";
    nextBtn.dataset["action"] = "slide-pos";
    dirGroup.appendChild(prevBtn);
    dirGroup.appendChild(nextBtn);

    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-level";
    resetBtn.textContent = "↺ 重置本关";
    controlsRow.appendChild(dirGroup);
    controlsRow.appendChild(resetBtn);

    const CELL_PX = 40;
    const GAP_PX = 4;
    const PAD_PX = 8;
    const STEP_PX = CELL_PX + GAP_PX;
    const GRID_PX = PARK_GRID_SIZE * CELL_PX + (PARK_GRID_SIZE - 1) * GAP_PX;

    let dragState: {
      readonly vehicleId: string;
      readonly orientation: VehicleOrientation;
      readonly startX: number;
      readonly startY: number;
      readonly element: HTMLButtonElement;
      readonly wasSelected: boolean;
    } | null = null;

    const clearDragState = () => {
      if (!dragState) return;
      const { element, wasSelected } = dragState;
      dragState = null;
      if (!wasSelected) {
        element.style.border = "1.5px solid rgba(255,255,255,0.28)";
        element.style.boxShadow = "0 4px 10px rgba(0,0,0,0.45)";
        element.style.zIndex = "2";
      }
    };

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const def = ctrl.currentLevel();
      const selected = ctrl.vehicles.find((v) => v.id === ctrl.selectedVehicleId);
      const bounds = selected
        ? getVehicleSlideBounds(ctrl.vehicles, selected.id)
        : { minDelta: 0, maxDelta: 0 };

      stagePill.textContent = `第 ${ctrl.clearedLevels + 1} 关 · ${def.name}`;
      stagePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(9,14,26,0.86);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;

      movesPill.textContent = `步数 ${ctrl.moves} · 参考 ${def.parMoves}`;
      movesPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(9,14,26,0.86);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `position:relative;width:${GRID_PX + PAD_PX * 2}px;height:${GRID_PX + PAD_PX * 2}px;border-radius:18px;background:linear-gradient(160deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.5),0 0 22px ${skin.themePrimary}33;box-sizing:border-box;`;
      boardFrame.textContent = "";

      // Exit gate indicator at row 2 right edge
      const exitGate = doc.createElement("div");
      exitGate.dataset["role"] = "exit-gate";
      exitGate.textContent = "EXIT";
      exitGate.style.cssText = `position:absolute;right:-10px;top:${PAD_PX + PARK_EXIT_ROW * STEP_PX + 4}px;height:${CELL_PX - 8}px;padding:0 5px;border-radius:6px;background:${skin.accentColor};color:#090E1A;font-size:9px;font-weight:900;display:flex;align-items:center;justify-content:center;letter-spacing:0.5px;box-shadow:0 0 12px ${skin.accentColor};pointer-events:none;z-index:4;`;
      boardFrame.appendChild(exitGate);

      // Compute reachable empty cells for selected vehicle
      const reachableKeys = new Set<string>();
      if (selected) {
        for (let d = bounds.minDelta; d <= bounds.maxDelta; d += 1) {
          if (d === 0) continue;
          if (selected.orientation === "h") {
            const targetCol = d < 0 ? selected.col + d : selected.col + selected.length - 1 + d;
            reachableKeys.add(`${selected.row},${targetCol}`);
          } else {
            const targetRow = d < 0 ? selected.row + d : selected.row + selected.length - 1 + d;
            reachableKeys.add(`${targetRow},${selected.col}`);
          }
        }
      }

      // Render 6x6 parking bay cells
      for (let r = 0; r < PARK_GRID_SIZE; r += 1) {
        for (let c = 0; c < PARK_GRID_SIZE; c += 1) {
          const isReachable = reachableKeys.has(`${r},${c}`);
          const isExitLane = r === PARK_EXIT_ROW;
          const cell = doc.createElement("button");
          cell.type = "button";
          cell.dataset["cellRow"] = String(r);
          cell.dataset["cellCol"] = String(c);
          if (isReachable) cell.dataset["reachable"] = "1";
          cell.setAttribute(
            "aria-label",
            `车位第${r + 1}行第${c + 1}列${isExitLane && c === PARK_EXIT_COL ? "出口" : isReachable ? "可滑移目标" : ""}`,
          );
          cell.style.cssText = `position:absolute;left:${PAD_PX + c * STEP_PX}px;top:${PAD_PX + r * STEP_PX}px;width:${CELL_PX}px;height:${CELL_PX}px;border-radius:8px;border:${isReachable ? `1.5px dashed ${skin.accentColor}` : isExitLane ? `1px solid ${skin.accentColor}38` : "1px solid rgba(255,255,255,0.08)"};background:${isReachable ? `${skin.accentColor}26` : isExitLane ? "rgba(250,204,21,0.08)" : "rgba(15,23,42,0.55)"};cursor:${isReachable ? "pointer" : "default"};padding:0;color:${skin.accentColor};font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;`;
          cell.textContent = isReachable ? "·" : isExitLane && c === PARK_EXIT_COL ? "➔" : "";
          if (isReachable) {
            cell.addEventListener("click", () => ctrl.tapEmptyCell(r, c));
          }
          boardFrame.appendChild(cell);
        }
      }

      // Render vehicles
      for (const v of ctrl.vehicles) {
        const isSel = v.id === ctrl.selectedVehicleId;
        const w = v.orientation === "h" ? v.length * CELL_PX + (v.length - 1) * GAP_PX : CELL_PX;
        const h = v.orientation === "v" ? v.length * CELL_PX + (v.length - 1) * GAP_PX : CELL_PX;
        const baseColor = v.isHero ? skin.themePrimary : v.color;

        const car = doc.createElement("button");
        car.type = "button";
        car.dataset["vehicleId"] = v.id;
        car.dataset["selected"] = isSel ? "1" : "0";
        car.setAttribute(
          "aria-label",
          `${v.label}${v.isHero ? "红跑车" : ""}${v.orientation === "h" ? "横向" : "纵向"}，${isSel ? "已选中" : "点击选中"}`,
        );
        car.style.cssText = `position:absolute;left:${PAD_PX + v.col * STEP_PX}px;top:${PAD_PX + v.row * STEP_PX}px;width:${w}px;height:${h}px;border-radius:11px;border:${isSel ? `2px solid ${skin.accentColor}` : "1.5px solid rgba(255,255,255,0.28)"};background:linear-gradient(145deg,${baseColor},${skin.themeBgBottom});color:#FFFBEB;font-size:11px;font-weight:900;display:flex;align-items:center;justify-content:center;gap:3px;cursor:grab;padding:0;box-shadow:${isSel ? `0 0 14px ${skin.accentColor}88` : "0 4px 10px rgba(0,0,0,0.45)"};z-index:${isSel ? 3 : 2};touch-action:none;`;
        car.textContent = v.isHero ? "★ 跑车 ➔" : v.orientation === "h" ? `◀ ${v.label} ▶` : v.label;

        car.addEventListener("click", () => ctrl.selectVehicle(v.id));
        car.addEventListener("pointerdown", (ev) => {
          if (ctrl.phase !== "playing") return;
          const pe = ev as PointerEvent;
          clearDragState();
          dragState = {
            vehicleId: v.id,
            orientation: v.orientation,
            startX: pe.clientX ?? 0,
            startY: pe.clientY ?? 0,
            element: car,
            wasSelected: v.id === ctrl.selectedVehicleId,
          };
          car.style.border = `2px solid ${skin.accentColor}`;
          car.style.boxShadow = `0 0 14px ${skin.accentColor}88`;
          car.style.zIndex = "3";
        });
        boardFrame.appendChild(car);
      }

      const isH = (selected?.orientation ?? "h") === "h";
      prevBtn.textContent = isH ? "◀ 左移" : "▲ 上移";
      nextBtn.textContent = isH ? "右移 ▶" : "下移 ▼";
      prevBtn.disabled = bounds.minDelta === 0;
      nextBtn.disabled = bounds.maxDelta === 0;

      const btnBase = (enabled: boolean) =>
        `height:32px;padding:0 12px;border-radius:999px;border:1px solid ${enabled ? skin.accentColor : "rgba(255,255,255,0.18)"};background:${enabled ? `linear-gradient(135deg,${skin.themePrimary},${skin.themeBgTop})` : "rgba(15,23,42,0.55)"};color:${enabled ? "#FFFBEB" : "rgba(148,163,184,0.5)"};font-size:12px;font-weight:800;cursor:${enabled ? "pointer" : "not-allowed"};`;
      prevBtn.style.cssText = btnBase(bounds.minDelta < 0);
      nextBtn.style.cssText = btnBase(bounds.maxDelta > 0);

      resetBtn.style.cssText = `height:32px;padding:0 12px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;
    };

    const ctrl = new ParkEscapeController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    prevBtn.addEventListener("click", () => ctrl.slideSelected(-1));
    nextBtn.addEventListener("click", () => ctrl.slideSelected(1));
    resetBtn.addEventListener("click", () => ctrl.resetCurrentLevel());

    const onPointerCancel = () => {
      clearDragState();
    };
    doc.addEventListener("pointercancel", onPointerCancel);

    const onPointerUp = (ev: Event) => {
      if (!dragState) return;
      const state = dragState;
      clearDragState();
      if (ctrl.phase !== "playing") return;
      const pe = ev as PointerEvent;
      const dx = (pe.clientX ?? 0) - state.startX;
      const dy = (pe.clientY ?? 0) - state.startY;
      const axisDist = state.orientation === "h" ? dx : dy;
      if (Math.abs(axisDist) < 18) {
        ctrl.selectVehicle(state.vehicleId);
        return;
      }
      const rawSteps = Math.round(axisDist / STEP_PX);
      const steps = rawSteps === 0 ? (axisDist > 0 ? 1 : -1) : rawSteps;
      const bounds = getVehicleSlideBounds(ctrl.vehicles, state.vehicleId);
      const clamped = Math.max(bounds.minDelta, Math.min(bounds.maxDelta, steps));
      if (clamped !== 0) {
        ctrl.slideById(state.vehicleId, clamped);
      } else {
        ctrl.selectVehicle(state.vehicleId);
      }
    };
    doc.addEventListener("pointerup", onPointerUp);

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      const selected = ctrl.vehicles.find((v) => v.id === ctrl.selectedVehicleId);
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.resetCurrentLevel();
      } else if (selected?.orientation === "h" && event.key === "ArrowLeft") {
        event.preventDefault();
        ctrl.slideSelected(-1);
      } else if (selected?.orientation === "h" && event.key === "ArrowRight") {
        event.preventDefault();
        ctrl.slideSelected(1);
      } else if (selected?.orientation === "v" && event.key === "ArrowUp") {
        event.preventDefault();
        ctrl.slideSelected(-1);
      } else if (selected?.orientation === "v" && event.key === "ArrowDown") {
        event.preventDefault();
        ctrl.slideSelected(1);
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
        if (!destroyed) {
          clearDragState();
          ctrl.start();
        }
      },
      pause: () => {
        if (!destroyed) {
          clearDragState();
          ctrl.pause();
        }
      },
      resume: () => {
        if (!destroyed) ctrl.resume();
      },
      reset: () => {
        if (!destroyed) {
          clearDragState();
          ctrl.reset();
        }
      },
      setMuted: () => {},
      applySkin: (nextSkin) => {
        if (destroyed) return;
        skin = resolveParkEscapeSkin(nextSkin);
        sync();
      },
      dispatch: (_command: ShellCommand) => {},
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        clearDragState();
        ctrl.destroy();
        doc.removeEventListener("pointercancel", onPointerCancel);
        doc.removeEventListener("pointerup", onPointerUp);
        doc.removeEventListener("keydown", onKeyDown);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_PARK_ESCAPE_SKIN,
  engineParamsSchema,
  parkEscapeEngineParamsSchema,
  parkEscapeManifest,
  resolveParkEscapeSkin,
  type ParkEscapeEngineParams,
  type ParkEscapeSkinConfig,
};
