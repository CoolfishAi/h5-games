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
  DEFAULT_PIPE_CONNECT_SKIN,
  engineParamsSchema,
  pipeConnectEngineParamsSchema,
  pipeConnectManifest,
  resolvePipeConnectSkin,
  type PipeConnectEngineParams,
  type PipeConnectSkinConfig,
} from "./manifest.js";

export const PIPE_GRID_SIZE = 4;
export const PIPE_CELL_COUNT = 16;
export const PIPE_SOURCE_INDEX = 0;
export const PIPE_TARGET_INDEX = 15;
export const MAX_PIPE_SCORE = 2000;
export const PIPE_CIRCUIT_BASE_POINTS = 55;

export type PipeTileType = "straight" | "elbow" | "tee" | "cross";
export type PipeRotation = 0 | 1 | 2 | 3;

export interface PipeTileSpec {
  readonly type: PipeTileType;
  readonly solvedRotation: PipeRotation;
  readonly initialRotation: PipeRotation;
}

export interface PipeTileState {
  readonly type: PipeTileType;
  rotation: PipeRotation;
}

export interface PipeCircuitLevel {
  readonly id: string;
  readonly label: string;
  readonly tiles: readonly PipeTileSpec[];
}

function tile(
  type: PipeTileType,
  solvedRotation: PipeRotation,
  initialRotation: PipeRotation,
): PipeTileSpec {
  return { type, solvedRotation, initialRotation };
}

/**
 * Curated bank of 6 guaranteed-solvable 4x4 pipe circuits.
 * Ports at rotation 0:
 * - straight: top(0), bottom(2)
 * - elbow: top(0), right(1)
 * - tee: top(0), right(1), bottom(2)
 * - cross: top(0), right(1), bottom(2), left(3)
 */
export const PIPE_CIRCUIT_LEVELS: readonly PipeCircuitLevel[] = [
  {
    id: "pc4-01",
    label: "光束折线",
    tiles: [
      // Row 0: (0,0)->(0,1)->(0,2)
      tile("straight", 1, 0), tile("straight", 1, 0), tile("elbow", 2, 1), tile("elbow", 3, 2),
      // Row 1: (1,1)<-(1,2)
      tile("elbow", 0, 1), tile("elbow", 1, 0), tile("elbow", 3, 2), tile("straight", 0, 1),
      // Row 2: (2,1)->(2,2)->(2,3)
      tile("tee", 2, 1), tile("elbow", 0, 3), tile("straight", 1, 0), tile("elbow", 2, 0),
      // Row 3: (3,3) target
      tile("elbow", 1, 2), tile("straight", 1, 0), tile("elbow", 3, 1), tile("straight", 0, 1),
    ],
  },
  {
    id: "pc4-02",
    label: "阶梯回路",
    tiles: [
      // Path: (0,0)->(1,0)->(1,1)->(2,1)->(2,2)->(3,2)->(3,3)
      tile("straight", 0, 1), tile("elbow", 2, 0), tile("straight", 1, 0), tile("elbow", 3, 1),
      tile("elbow", 0, 2), tile("elbow", 2, 0), tile("tee", 1, 3), tile("straight", 0, 1),
      tile("straight", 0, 1), tile("tee", 0, 1), tile("elbow", 2, 1), tile("elbow", 3, 0),
      tile("elbow", 0, 2), tile("straight", 1, 0), tile("elbow", 0, 3), tile("straight", 1, 0),
    ],
  },
  {
    id: "pc4-03",
    label: "外环高压",
    tiles: [
      // Path: (0,0)->(0,1)->(0,2)->(0,3)->(1,3)->(2,3)->(3,3)
      tile("straight", 1, 0), tile("tee", 1, 3), tile("straight", 1, 0), tile("elbow", 2, 1),
      tile("elbow", 1, 2), tile("cross", 0, 0), tile("elbow", 3, 1), tile("straight", 0, 1),
      tile("straight", 0, 1), tile("elbow", 0, 2), tile("straight", 1, 0), tile("tee", 2, 0),
      tile("elbow", 0, 1), tile("straight", 1, 0), tile("elbow", 3, 2), tile("straight", 0, 1),
    ],
  },
  {
    id: "pc4-04",
    label: "底线超导",
    tiles: [
      // Path: (0,0)->(1,0)->(2,0)->(3,0)->(3,1)->(3,2)->(2,2)->(2,3)->(3,3)
      tile("straight", 0, 1), tile("elbow", 2, 0), tile("straight", 1, 0), tile("elbow", 3, 1),
      tile("straight", 0, 1), tile("elbow", 0, 3), tile("elbow", 2, 1), tile("straight", 0, 1),
      tile("tee", 0, 2), tile("elbow", 3, 0), tile("elbow", 1, 3), tile("elbow", 2, 0),
      tile("elbow", 0, 2), tile("straight", 1, 0), tile("elbow", 3, 1), tile("straight", 0, 1),
    ],
  },
  {
    id: "pc4-05",
    label: "十字枢纽",
    tiles: [
      // Path: (0,0)->(0,1)->(1,1)->(1,2 cross)->(2,2)->(2,3)->(3,3)
      tile("straight", 1, 0), tile("elbow", 2, 1), tile("elbow", 2, 0), tile("straight", 0, 1),
      tile("elbow", 1, 3), tile("elbow", 0, 2), tile("cross", 0, 0), tile("elbow", 3, 1),
      tile("straight", 0, 1), tile("elbow", 1, 0), tile("tee", 0, 2), tile("elbow", 2, 1),
      tile("elbow", 0, 2), tile("straight", 1, 0), tile("elbow", 3, 1), tile("straight", 0, 1),
    ],
  },
  {
    id: "pc4-06",
    label: "蛇形中继",
    tiles: [
      // Path: (0,0)->(1,0)->(2,0)->(2,1)->(1,1)->(0,1)->(0,2)->(1,2)->(1,3)->(2,3)->(3,3)
      tile("straight", 0, 1), tile("elbow", 1, 0), tile("elbow", 2, 0), tile("elbow", 3, 2),
      tile("straight", 0, 1), tile("straight", 0, 1), tile("elbow", 0, 2), tile("elbow", 2, 0),
      tile("elbow", 0, 3), tile("elbow", 3, 1), tile("straight", 1, 0), tile("straight", 0, 1),
      tile("elbow", 1, 2), tile("straight", 1, 0), tile("elbow", 3, 0), tile("straight", 0, 1),
    ],
  },
];

const BASE_PORTS: Readonly<Record<PipeTileType, readonly number[]>> = {
  straight: [0, 2],
  elbow: [0, 1],
  tee: [0, 1, 2],
  cross: [0, 1, 2, 3],
};

export function clampPipeScore(value: number): number {
  return Math.max(0, Math.min(MAX_PIPE_SCORE, Math.round(value)));
}

/**
 * Returns open directions (0=top, 1=right, 2=bottom, 3=left) for a pipe tile.
 */
export function getPipePorts(
  type: PipeTileType,
  rotation: PipeRotation,
): readonly number[] {
  return BASE_PORTS[type].map((dir) => (dir + rotation) % 4);
}

/**
 * Runs live BFS from power source (0,0) across mutually aligned pipe ports.
 */
export function computeEnergizedTiles(
  tiles: readonly PipeTileState[],
): Set<number> {
  const energized = new Set<number>();
  if (tiles.length !== PIPE_CELL_COUNT) return energized;

  const queue: number[] = [PIPE_SOURCE_INDEX];
  energized.add(PIPE_SOURCE_INDEX);

  const offsets: readonly { readonly dr: number; readonly dc: number; readonly opposite: number }[] = [
    { dr: -1, dc: 0, opposite: 2 },
    { dr: 0, dc: 1, opposite: 3 },
    { dr: 1, dc: 0, opposite: 0 },
    { dr: 0, dc: -1, opposite: 1 },
  ];

  while (queue.length > 0) {
    const idx = queue.shift()!;
    const current = tiles[idx]!;
    const r = Math.floor(idx / PIPE_GRID_SIZE);
    const c = idx % PIPE_GRID_SIZE;
    const ports = getPipePorts(current.type, current.rotation);

    for (const dir of ports) {
      const step = offsets[dir]!;
      const nr = r + step.dr;
      const nc = c + step.dc;
      if (nr < 0 || nr >= PIPE_GRID_SIZE || nc < 0 || nc >= PIPE_GRID_SIZE) {
        continue;
      }
      const nextIdx = nr * PIPE_GRID_SIZE + nc;
      if (energized.has(nextIdx)) continue;
      const neighbor = tiles[nextIdx]!;
      const neighborPorts = getPipePorts(neighbor.type, neighbor.rotation);
      if (neighborPorts.includes(step.opposite)) {
        energized.add(nextIdx);
        queue.push(nextIdx);
      }
    }
  }

  return energized;
}

function nextPipeRotation(rotation: PipeRotation): PipeRotation {
  if (rotation === 0) return 1;
  if (rotation === 1) return 2;
  if (rotation === 2) return 3;
  return 0;
}

export class PipeConnectController {
  levelIndex = 0;
  solvedCount = 0;
  tiles: PipeTileState[] = [];
  energized = new Set<number>();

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
      maxScore: MAX_PIPE_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({ circuitsCompleted: this.solvedCount }),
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

  set combo(value: number) {
    this.timer.setScore(this.score, value);
  }

  get elapsedMs(): number {
    return this.timer.getSnapshot().elapsedMs;
  }

  currentLevel(): PipeCircuitLevel {
    return PIPE_CIRCUIT_LEVELS[this.levelIndex % PIPE_CIRCUIT_LEVELS.length]!;
  }

  private loadLevel(index: number): void {
    this.levelIndex = index % PIPE_CIRCUIT_LEVELS.length;
    const level = this.currentLevel();
    this.tiles = level.tiles.map((spec) => ({
      type: spec.type,
      rotation: spec.initialRotation,
    }));
    this.energized = computeEnergizedTiles(this.tiles);
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.solvedCount = 0;
    this.loadLevel(0);
    this.timer.start();
    this.onUi?.();
  }

  rotate(index: number): boolean {
    if (!this.timer.syncClock()) return false;
    const tileState = this.tiles[index];
    if (!tileState) return false;
    tileState.rotation = nextPipeRotation(tileState.rotation);
    this.energized = computeEnergizedTiles(this.tiles);

    if (this.energized.has(PIPE_TARGET_INDEX)) {
      const nextCombo = this.combo + 1;
      this.solvedCount += 1;
      const comboBonus = Math.min(35, (nextCombo - 1) * 10);
      const award = PIPE_CIRCUIT_BASE_POINTS + comboBonus;
      this.loadLevel(this.levelIndex + 1);
      this.timer.addScore(award, nextCombo, { syncClock: false });
      this.onUi?.();
      return true;
    }

    this.onUi?.();
    return false;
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
    this.loadLevel(0);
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

function createPipeSvg(
  doc: Document,
  type: PipeTileType,
  rotation: PipeRotation,
  energized: boolean,
  skin: PipeConnectSkinConfig,
): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = doc.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.style.cssText = `width:100%;height:100%;display:block;transform:rotate(${rotation * 90}deg);transition:transform 0.14s ease;`;

  const outerColor = energized ? skin.themePrimary : "#334155";
  const innerColor = energized ? skin.accentColor : "#64748B";

  const drawPath = (d: string, width: number, stroke: string) => {
    const p = doc.createElementNS(ns, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", stroke);
    p.setAttribute("stroke-width", String(width));
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.appendChild(p);
  };

  let paths: string[];
  if (type === "straight") {
    paths = ["M 32 0 L 32 64"];
  } else if (type === "elbow") {
    paths = ["M 32 0 Q 32 32 64 32"];
  } else if (type === "tee") {
    paths = ["M 32 0 L 32 64", "M 32 32 L 64 32"];
  } else {
    paths = ["M 32 0 L 32 64", "M 0 32 L 64 32"];
  }

  for (const d of paths) {
    drawPath(d, 16, outerColor);
  }
  for (const d of paths) {
    drawPath(d, 7, innerColor);
  }

  const hub = doc.createElementNS(ns, "circle");
  hub.setAttribute("cx", "32");
  hub.setAttribute("cy", "32");
  hub.setAttribute("r", "7");
  hub.setAttribute("fill", energized ? skin.accentColor : "#475569");
  svg.appendChild(hub);

  return svg;
}

export const pipeConnectModule: GameModule = {
  manifest: pipeConnectManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: PipeConnectSkinConfig = resolvePipeConnectSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:12px 14px;box-sizing:border-box;user-select:none;";

    const headerRow = doc.createElement("div");
    headerRow.style.cssText =
      "width:100%;max-width:292px;display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:800;";
    const levelPill = doc.createElement("span");
    const powerPill = doc.createElement("span");
    headerRow.appendChild(levelPill);
    headerRow.appendChild(powerPill);

    const grid = doc.createElement("div");
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(4,64px);grid-template-rows:repeat(4,64px);gap:6px;padding:10px;border-radius:18px;box-shadow:0 14px 32px rgba(0,0,0,0.48);";

    const hintLine = doc.createElement("div");
    hintLine.style.cssText =
      "font-size:12px;font-weight:700;color:#cbd5e1;text-align:center;";
    hintLine.textContent = "点击管道顺时针旋转 90°，将⚡电源接通至★核心";

    const sync = () => {
      if (destroyed) return;
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });
      const level = ctrl.currentLevel();
      levelPill.textContent = `电路 #${ctrl.solvedCount + 1} · ${level.label}`;
      levelPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(2,6,23,0.78);border:1px solid ${skin.themePrimary};color:#F8FAFC;`;
      powerPill.textContent = `⚡ 通电 ${ctrl.energized.size}/16`;
      powerPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(2,6,23,0.78);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      grid.style.background = `linear-gradient(160deg, ${skin.themeBgTop}E8, ${skin.themeBgBottom}F5)`;
      grid.style.border = `2px solid ${skin.themePrimary}`;
      grid.textContent = "";

      for (let i = 0; i < PIPE_CELL_COUNT; i += 1) {
        const t = ctrl.tiles[i]!;
        const isEnergized = ctrl.energized.has(i);
        const isSource = i === PIPE_SOURCE_INDEX;
        const isTarget = i === PIPE_TARGET_INDEX;

        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["tileIndex"] = String(i);
        btn.setAttribute(
          "aria-label",
          `${isSource ? "电源起点" : isTarget ? "黄金核心" : `管道${i + 1}`}`,
        );
        btn.style.cssText = `position:relative;width:64px;height:64px;padding:0;border-radius:12px;border:2px solid ${isSource || isTarget ? skin.accentColor : isEnergized ? skin.themePrimary : "rgba(148,163,184,0.22)"};background:${isEnergized ? `${skin.themePrimary}26` : "rgba(15,23,42,0.78)"};box-shadow:${isEnergized ? `0 0 12px ${skin.themePrimary}55` : "none"};cursor:pointer;overflow:hidden;`;

        btn.appendChild(createPipeSvg(doc, t.type, t.rotation, isEnergized, skin));

        if (isSource || isTarget) {
          const badge = doc.createElement("span");
          badge.textContent = isSource ? "⚡" : "★";
          badge.style.cssText = `position:absolute;top:2px;left:4px;font-size:12px;font-weight:900;color:${skin.accentColor};text-shadow:0 1px 4px rgba(0,0,0,0.85);pointer-events:none;`;
          btn.appendChild(badge);
        }

        btn.addEventListener("click", () => ctrl.rotate(i));
        grid.appendChild(btn);
      }
    };

    let destroyed = false;

    const ctrl = new PipeConnectController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => {
        if (!destroyed) ctx.emit(e);
      },
      sync,
    );

    root.appendChild(headerRow);
    root.appendChild(grid);
    root.appendChild(hintLine);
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
        skin = resolvePipeConnectSkin(nextSkin);
        sync();
      },
      dispatch: (_command: ShellCommand) => {},
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        ctrl.destroy();
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_PIPE_CONNECT_SKIN,
  engineParamsSchema,
  pipeConnectEngineParamsSchema,
  pipeConnectManifest,
  resolvePipeConnectSkin,
  type PipeConnectEngineParams,
  type PipeConnectSkinConfig,
};
