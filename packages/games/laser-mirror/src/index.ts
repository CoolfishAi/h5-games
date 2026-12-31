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
  DEFAULT_LASER_MIRROR_SKIN,
  engineParamsSchema,
  laserMirrorEngineParamsSchema,
  laserMirrorManifest,
  resolveLaserMirrorSkin,
  type LaserMirrorEngineParams,
  type LaserMirrorSkinConfig,
} from "./manifest.js";

export const LASER_GRID_SIZE = 5;
export const MAX_LASER_MIRROR_SCORE = 2000;
export const LASER_CLEAR_BASE = 30;
export const LASER_FAST_BONUS_TOP = 20;
export const LASER_FAST_BONUS_MID = 12;
export const LASER_FAST_BONUS_LOW = 6;

export type LaserDir = "up" | "down" | "left" | "right";
export type MirrorKind = "/" | "\\";

export interface GridPos {
  readonly row: number;
  readonly col: number;
}

export interface LaserEmitter extends GridPos {
  readonly dir: LaserDir;
}

export interface LaserMirrorCell extends GridPos {
  readonly kind: MirrorKind;
}

export interface LaserLevelDef {
  readonly id: string;
  readonly name: string;
  readonly emitter: LaserEmitter;
  readonly target: GridPos;
  readonly walls: readonly GridPos[];
  readonly mirrors: readonly LaserMirrorCell[];
  readonly solutionToggles: readonly number[];
}

export interface LaserPoint {
  readonly row: number;
  readonly col: number;
}

export interface LaserTraceResult {
  readonly points: readonly LaserPoint[];
  readonly hitTarget: boolean;
  readonly hitWall: boolean;
  readonly cycled: boolean;
  readonly bounces: number;
}

const DIR_DELTA: Readonly<Record<LaserDir, readonly [number, number]>> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

const DIR_ARROW: Readonly<Record<LaserDir, string>> = {
  up: "▲",
  down: "▼",
  left: "◀",
  right: "▶",
};

export function reflectLaserDir(dir: LaserDir, mirror: MirrorKind): LaserDir {
  if (mirror === "/") {
    switch (dir) {
      case "right":
        return "up";
      case "left":
        return "down";
      case "up":
        return "right";
      case "down":
        return "left";
    }
  }
  switch (dir) {
    case "right":
      return "down";
    case "left":
      return "up";
    case "up":
      return "left";
    case "down":
      return "right";
  }
}

export function toggleMirrorKind(kind: MirrorKind): MirrorKind {
  return kind === "/" ? "\\" : "/";
}

export function traceLaserBeam(
  level: Pick<LaserLevelDef, "emitter" | "target" | "walls">,
  mirrors: readonly LaserMirrorCell[],
): LaserTraceResult {
  const wallSet = new Set(level.walls.map((w) => `${w.row},${w.col}`));
  const mirrorMap = new Map<string, MirrorKind>();
  for (const m of mirrors) {
    mirrorMap.set(`${m.row},${m.col}`, m.kind);
  }

  let r = level.emitter.row;
  let c = level.emitter.col;
  let dir: LaserDir = level.emitter.dir;
  const points: LaserPoint[] = [{ row: r, col: c }];
  const visited = new Set<string>([`${r},${c},${dir}`]);
  let bounces = 0;

  const maxSteps = LASER_GRID_SIZE * LASER_GRID_SIZE * 4 + 4;
  for (let step = 0; step < maxSteps; step += 1) {
    const [dr, dc] = DIR_DELTA[dir];
    const nr = r + dr;
    const nc = c + dc;

    if (nr < 0 || nr >= LASER_GRID_SIZE || nc < 0 || nc >= LASER_GRID_SIZE) {
      points.push({ row: r + dr * 0.5, col: c + dc * 0.5 });
      return { points, hitTarget: false, hitWall: false, cycled: false, bounces };
    }

    const cellKey = `${nr},${nc}`;
    if (wallSet.has(cellKey)) {
      points.push({ row: r + dr * 0.5, col: c + dc * 0.5 });
      return { points, hitTarget: false, hitWall: true, cycled: false, bounces };
    }

    if (nr === level.target.row && nc === level.target.col) {
      points.push({ row: nr, col: nc });
      return { points, hitTarget: true, hitWall: false, cycled: false, bounces };
    }

    if (nr === level.emitter.row && nc === level.emitter.col) {
      points.push({ row: nr, col: nc });
      return { points, hitTarget: false, hitWall: false, cycled: true, bounces };
    }

    r = nr;
    c = nc;

    const mirrorKind = mirrorMap.get(cellKey);
    if (mirrorKind !== undefined) {
      points.push({ row: r, col: c });
      dir = reflectLaserDir(dir, mirrorKind);
      bounces += 1;
    }

    const stateKey = `${r},${c},${dir}`;
    if (visited.has(stateKey)) {
      points.push({ row: r, col: c });
      return { points, hitTarget: false, hitWall: false, cycled: true, bounces };
    }
    visited.add(stateKey);
  }

  return { points, hitTarget: false, hitWall: false, cycled: true, bounces };
}

export const LASER_MIRROR_LEVELS: readonly LaserLevelDef[] = [
  {
    id: "lm-01",
    name: "初次折射",
    emitter: { row: 0, col: 0, dir: "right" },
    target: { row: 3, col: 0 },
    walls: [
      { row: 1, col: 1 },
      { row: 2, col: 2 },
    ],
    mirrors: [
      { row: 0, col: 3, kind: "/" },
      { row: 3, col: 3, kind: "/" },
    ],
    solutionToggles: [0],
  },
  {
    id: "lm-02",
    name: "双镜折光",
    emitter: { row: 4, col: 0, dir: "up" },
    target: { row: 3, col: 1 },
    walls: [
      { row: 2, col: 1 },
      { row: 4, col: 3 },
    ],
    mirrors: [
      { row: 1, col: 0, kind: "\\" },
      { row: 1, col: 3, kind: "/" },
      { row: 3, col: 3, kind: "/" },
    ],
    solutionToggles: [0, 1],
  },
  {
    id: "lm-03",
    name: "星环绕障",
    emitter: { row: 0, col: 0, dir: "down" },
    target: { row: 4, col: 4 },
    walls: [
      { row: 0, col: 2 },
      { row: 2, col: 3 },
      { row: 4, col: 1 },
    ],
    mirrors: [
      { row: 3, col: 0, kind: "/" },
      { row: 3, col: 2, kind: "\\" },
      { row: 1, col: 2, kind: "\\" },
      { row: 1, col: 4, kind: "\\" },
    ],
    solutionToggles: [0, 1, 2],
  },
  {
    id: "lm-04",
    name: "交叉光桥",
    emitter: { row: 2, col: 0, dir: "right" },
    target: { row: 4, col: 3 },
    walls: [
      { row: 1, col: 2 },
      { row: 3, col: 3 },
      { row: 0, col: 0 },
    ],
    mirrors: [
      { row: 2, col: 4, kind: "\\" },
      { row: 0, col: 4, kind: "/" },
      { row: 0, col: 1, kind: "\\" },
      { row: 4, col: 1, kind: "\\" },
    ],
    solutionToggles: [0, 1, 2],
  },
  {
    id: "lm-05",
    name: "五折棱阵",
    emitter: { row: 4, col: 4, dir: "up" },
    target: { row: 4, col: 2 },
    walls: [
      { row: 1, col: 0 },
      { row: 1, col: 3 },
      { row: 3, col: 3 },
    ],
    mirrors: [
      { row: 0, col: 4, kind: "/" },
      { row: 0, col: 2, kind: "\\" },
      { row: 2, col: 2, kind: "\\" },
      { row: 2, col: 0, kind: "\\" },
      { row: 4, col: 0, kind: "\\" },
    ],
    solutionToggles: [0, 1, 2, 3],
  },
  {
    id: "lm-06",
    name: "终极光网",
    emitter: { row: 0, col: 0, dir: "right" },
    target: { row: 4, col: 0 },
    walls: [
      { row: 3, col: 0 },
      { row: 3, col: 1 },
      { row: 4, col: 4 },
    ],
    mirrors: [
      { row: 0, col: 4, kind: "/" },
      { row: 2, col: 4, kind: "\\" },
      { row: 2, col: 1, kind: "/" },
      { row: 1, col: 1, kind: "\\" },
      { row: 1, col: 3, kind: "/" },
      { row: 4, col: 3, kind: "/" },
    ],
    solutionToggles: [0, 1, 2, 3, 4],
  },
];

export function verifyLaserLevelSolvable(level: LaserLevelDef): boolean {
  const occupied = new Set<string>();
  const addPos = (p: GridPos): boolean => {
    if (p.row < 0 || p.row >= LASER_GRID_SIZE || p.col < 0 || p.col >= LASER_GRID_SIZE) {
      return false;
    }
    const key = `${p.row},${p.col}`;
    if (occupied.has(key)) return false;
    occupied.add(key);
    return true;
  };
  if (!addPos(level.emitter) || !addPos(level.target)) return false;
  for (const w of level.walls) {
    if (!addPos(w)) return false;
  }
  for (const m of level.mirrors) {
    if (!addPos(m)) return false;
  }

  // Initial configuration must NOT already hit the target
  const initialTrace = traceLaserBeam(level, level.mirrors);
  if (initialTrace.hitTarget) return false;

  // Applying solutionToggles must hit the target
  const toggled = level.mirrors.map((m) => ({ ...m }));
  for (const idx of level.solutionToggles) {
    const mirror = toggled[idx];
    if (!mirror) return false;
    toggled[idx] = { ...mirror, kind: toggleMirrorKind(mirror.kind) };
  }
  return traceLaserBeam(level, toggled).hitTarget;
}

export function clampLaserMirrorScore(value: number): number {
  return Math.max(0, Math.min(MAX_LASER_MIRROR_SCORE, Math.round(value)));
}

export function computeLaserFastBonus(solveElapsedMs: number): number {
  if (solveElapsedMs <= 5000) return LASER_FAST_BONUS_TOP;
  if (solveElapsedMs <= 10000) return LASER_FAST_BONUS_MID;
  if (solveElapsedMs <= 16000) return LASER_FAST_BONUS_LOW;
  return 0;
}

export class LaserMirrorController {
  levelIndex = 0;
  clearedLevels = 0;
  togglesCount = 0;
  mirrors: LaserMirrorCell[] = [];
  trace: LaserTraceResult = { points: [], hitTarget: false, hitWall: false, cycled: false, bounces: 0 };
  statusMessage = "轻触 45° 棱镜翻转角度，引导激光避障击中水晶靶";

  private levelStartElapsedMs = 0;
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
      maxScore: MAX_LASER_MIRROR_SCORE,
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

  currentLevel(): LaserLevelDef {
    return LASER_MIRROR_LEVELS[this.levelIndex % LASER_MIRROR_LEVELS.length]!;
  }

  private loadLevel(index: number): void {
    this.levelIndex = index % LASER_MIRROR_LEVELS.length;
    const def = this.currentLevel();
    this.mirrors = def.mirrors.map((m) => ({ ...m }));
    this.togglesCount = 0;
    this.levelStartElapsedMs = this.timer.getSnapshot().elapsedMs;
    this.trace = traceLaserBeam(def, this.mirrors);
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.clearedLevels = 0;
    this.timer.start();
    this.loadLevel(0);
    this.statusMessage = `第 1 关「${this.currentLevel().name}」· 调整棱镜引导激光`;
    this.onUi?.();
  }

  toggleMirrorAt(mirrorIndex: number): boolean {
    if (!this.timer.syncClock()) return false;
    const mirror = this.mirrors[mirrorIndex];
    if (!mirror) return false;

    this.mirrors = this.mirrors.map((m, idx) =>
      idx === mirrorIndex ? { ...m, kind: toggleMirrorKind(m.kind) } : m,
    );
    this.togglesCount += 1;

    const def = this.currentLevel();
    this.trace = traceLaserBeam(def, this.mirrors);

    if (this.trace.hitTarget) {
      this.clearedLevels += 1;
      const nextCombo = this.combo + 1;
      const solveMs = Math.max(0, this.elapsedMs - this.levelStartElapsedMs);
      const fastBonus = computeLaserFastBonus(solveMs);
      const comboBonus = Math.min(15, Math.max(0, nextCombo - 1) * 5);
      const gained = LASER_CLEAR_BASE + fastBonus + comboBonus;
      const clearedName = def.name;
      this.loadLevel(this.levelIndex + 1);
      this.statusMessage = `「${clearedName}」光束贯通 +${gained}！挑战「${this.currentLevel().name}」`;
      this.timer.addScore(gained, nextCombo, { syncClock: false });
    } else if (this.trace.cycled) {
      this.statusMessage = "光束形成光学闭环，翻转棱镜导离循环";
    } else if (this.trace.hitWall) {
      this.statusMessage = `激光撞上屏障（已折射 ${this.trace.bounces} 次），继续调整`;
    } else {
      this.statusMessage = `激光射出边界（已折射 ${this.trace.bounces} 次），瞄准水晶靶`;
    }

    this.onUi?.();
    return true;
  }

  resetCurrentLevel(): boolean {
    if (!this.timer.syncClock()) return false;
    const def = this.currentLevel();
    this.mirrors = def.mirrors.map((m) => ({ ...m }));
    this.togglesCount = 0;
    this.trace = traceLaserBeam(def, this.mirrors);
    this.statusMessage = `已重置「${def.name}」，重新校准折射光路`;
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
    this.timer.reset();
    this.loadLevel(0);
    this.statusMessage = "轻触 45° 棱镜翻转角度，引导激光避障击中水晶靶";
    this.onUi?.();
  }

  stop(): void {
    this.timer.stop();
  }

  destroy(): void {
    this.timer.destroy();
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgNode(doc: Document, tag: string): Element {
  if (typeof doc.createElementNS === "function") {
    return doc.createElementNS(SVG_NS, tag);
  }
  return doc.createElement(tag);
}

export const laserMirrorModule: GameModule = {
  manifest: laserMirrorManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: LaserMirrorSkinConfig = resolveLaserMirrorSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "laser-mirror";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;padding:8px 12px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:288px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const levelPill = doc.createElement("span");
    const bouncePill = doc.createElement("span");
    topBar.appendChild(levelPill);
    topBar.appendChild(bouncePill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:288px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const clearedPill = doc.createElement("span");
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-level";
    resetBtn.textContent = "↺ 重置棱镜";
    controlsRow.appendChild(clearedPill);
    controlsRow.appendChild(resetBtn);

    const CELL_PX = 48;
    const GAP_PX = 5;
    const PAD_PX = 10;
    const STEP_PX = CELL_PX + GAP_PX;
    const TOTAL_PX = PAD_PX * 2 + LASER_GRID_SIZE * CELL_PX + (LASER_GRID_SIZE - 1) * GAP_PX;

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const def = ctrl.currentLevel();
      const wallSet = new Set(def.walls.map((w) => `${w.row},${w.col}`));
      const mirrorIndexByPos = new Map<string, number>();
      ctrl.mirrors.forEach((m, idx) => mirrorIndexByPos.set(`${m.row},${m.col}`, idx));

      levelPill.textContent = `第 ${ctrl.clearedLevels + 1} 关 · ${def.name}`;
      levelPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(7,9,28,0.86);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;

      bouncePill.textContent = `✦ 折射 ${ctrl.trace.bounces} 次`;
      bouncePill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(7,9,28,0.86);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `position:relative;width:${TOTAL_PX}px;height:${TOTAL_PX}px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.52),0 0 24px ${skin.themePrimary}38;box-sizing:border-box;`;
      boardFrame.textContent = "";

      const gridLayer = doc.createElement("div");
      gridLayer.style.cssText = `position:absolute;inset:${PAD_PX}px;display:grid;grid-template-columns:repeat(5,${CELL_PX}px);grid-template-rows:repeat(5,${CELL_PX}px);gap:${GAP_PX}px;z-index:1;`;

      for (let r = 0; r < LASER_GRID_SIZE; r += 1) {
        for (let c = 0; c < LASER_GRID_SIZE; c += 1) {
          const key = `${r},${c}`;
          const isEmitter = r === def.emitter.row && c === def.emitter.col;
          const isTarget = r === def.target.row && c === def.target.col;
          const isWall = wallSet.has(key);
          const mirrorIdx = mirrorIndexByPos.get(key);

          const cell = doc.createElement("button");
          cell.type = "button";
          cell.dataset["row"] = String(r);
          cell.dataset["col"] = String(c);

          if (isEmitter) {
            cell.dataset["kind"] = "emitter";
            cell.setAttribute("aria-label", `激光发射器，方向${def.emitter.dir}`);
            cell.textContent = DIR_ARROW[def.emitter.dir];
            cell.style.cssText = `width:${CELL_PX}px;height:${CELL_PX}px;border-radius:12px;border:2px solid ${skin.themePrimary};background:radial-gradient(circle,${skin.themePrimary}BB,${skin.themeBgBottom});color:#FFFBEB;font-size:20px;font-weight:900;display:flex;align-items:center;justify-content:center;padding:0;cursor:default;box-shadow:0 0 14px ${skin.themePrimary};`;
          } else if (isTarget) {
            cell.dataset["kind"] = "target";
            cell.setAttribute("aria-label", "水晶靶心");
            cell.textContent = "❖";
            cell.style.cssText = `width:${CELL_PX}px;height:${CELL_PX}px;border-radius:12px;border:2px solid ${skin.accentColor};background:radial-gradient(circle,${skin.accentColor}99,${skin.themeBgTop});color:#FFFBEB;font-size:22px;font-weight:900;display:flex;align-items:center;justify-content:center;padding:0;cursor:default;box-shadow:0 0 16px ${skin.accentColor};`;
          } else if (isWall) {
            cell.dataset["kind"] = "wall";
            cell.setAttribute("aria-label", "障碍墙");
            cell.textContent = "■";
            cell.style.cssText = `width:${CELL_PX}px;height:${CELL_PX}px;border-radius:10px;border:1px solid rgba(148,163,184,0.35);background:linear-gradient(145deg,#334155,#0F172A);color:rgba(148,163,184,0.55);font-size:18px;display:flex;align-items:center;justify-content:center;padding:0;cursor:default;`;
          } else if (mirrorIdx !== undefined) {
            const mirror = ctrl.mirrors[mirrorIdx]!;
            cell.dataset["kind"] = "mirror";
            cell.dataset["mirrorIndex"] = String(mirrorIdx);
            cell.dataset["mirrorDir"] = mirror.kind;
            cell.setAttribute(
              "aria-label",
              `棱镜第${r + 1}行第${c + 1}列，当前${mirror.kind}，点击翻转`,
            );
            cell.style.cssText = `position:relative;width:${CELL_PX}px;height:${CELL_PX}px;border-radius:12px;border:1.5px solid ${skin.accentColor}AA;background:rgba(15,23,42,0.72);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;box-shadow:inset 0 0 10px ${skin.themePrimary}33;z-index:3;`;

            const bar = doc.createElement("span");
            bar.style.cssText = `display:block;width:32px;height:6px;border-radius:999px;background:linear-gradient(90deg,${skin.accentColor},#FFFFFF,${skin.themePrimary});transform:rotate(${mirror.kind === "/" ? -45 : 45}deg);box-shadow:0 0 10px ${skin.accentColor};pointer-events:none;`;
            cell.appendChild(bar);
            cell.addEventListener("click", () => ctrl.toggleMirrorAt(mirrorIdx));
          } else {
            cell.dataset["kind"] = "empty";
            cell.style.cssText = `width:${CELL_PX}px;height:${CELL_PX}px;border-radius:10px;border:1px solid ${skin.themePrimary}26;background:rgba(7,9,28,0.45);padding:0;cursor:default;`;
          }

          gridLayer.appendChild(cell);
        }
      }
      boardFrame.appendChild(gridLayer);

      // SVG glowing laser beam overlay
      const svg = createSvgNode(doc, "svg");
      svg.setAttribute("data-role", "laser-svg");
      svg.setAttribute("viewBox", `0 0 ${TOTAL_PX} ${TOTAL_PX}`);
      svg.setAttribute("width", String(TOTAL_PX));
      svg.setAttribute("height", String(TOTAL_PX));
      svg.setAttribute(
        "style",
        "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;",
      );

      const coords = ctrl.trace.points
        .map((p) => `${(PAD_PX + p.col * STEP_PX + CELL_PX / 2).toFixed(1)},${(PAD_PX + p.row * STEP_PX + CELL_PX / 2).toFixed(1)}`)
        .join(" ");

      const outerGlow = createSvgNode(doc, "polyline");
      outerGlow.setAttribute("points", coords);
      outerGlow.setAttribute("fill", "none");
      outerGlow.setAttribute("stroke", skin.accentColor);
      outerGlow.setAttribute("stroke-width", "8");
      outerGlow.setAttribute("stroke-linecap", "round");
      outerGlow.setAttribute("stroke-linejoin", "round");
      outerGlow.setAttribute("stroke-opacity", "0.38");

      const midBeam = createSvgNode(doc, "polyline");
      midBeam.setAttribute("data-role", "laser-beam");
      midBeam.setAttribute("points", coords);
      midBeam.setAttribute("fill", "none");
      midBeam.setAttribute("stroke", skin.themePrimary);
      midBeam.setAttribute("stroke-width", "3.5");
      midBeam.setAttribute("stroke-linecap", "round");
      midBeam.setAttribute("stroke-linejoin", "round");

      const coreBeam = createSvgNode(doc, "polyline");
      coreBeam.setAttribute("points", coords);
      coreBeam.setAttribute("fill", "none");
      coreBeam.setAttribute("stroke", "#FFFFFF");
      coreBeam.setAttribute("stroke-width", "1.4");
      coreBeam.setAttribute("stroke-linecap", "round");
      coreBeam.setAttribute("stroke-linejoin", "round");

      svg.appendChild(outerGlow);
      svg.appendChild(midBeam);
      svg.appendChild(coreBeam);
      boardFrame.appendChild(svg);

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = ctrl.trace.cycled ? "#FDA4AF" : skin.accentColor;

      clearedPill.textContent = `已破阵 ${ctrl.clearedLevels} 关 · 击靶 +${LASER_CLEAR_BASE} 及速解奖`;
      clearedPill.style.cssText = `padding:5px 10px;border-radius:999px;background:rgba(7,9,28,0.8);border:1px solid rgba(255,255,255,0.16);color:#E2E8F0;font-size:10px;font-weight:700;`;

      resetBtn.style.cssText = `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;`;
    };

    const ctrl = new LaserMirrorController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    resetBtn.addEventListener("click", () => ctrl.resetCurrentLevel());

    const onKeyDown = (event: KeyboardEvent) => {
      if (ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.resetCurrentLevel();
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
        skin = resolveLaserMirrorSkin(nextSkin);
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
  DEFAULT_LASER_MIRROR_SKIN,
  engineParamsSchema,
  laserMirrorEngineParamsSchema,
  laserMirrorManifest,
  resolveLaserMirrorSkin,
  type LaserMirrorEngineParams,
  type LaserMirrorSkinConfig,
};
