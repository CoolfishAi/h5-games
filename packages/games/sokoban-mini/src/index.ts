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
  DEFAULT_SOKOBAN_MINI_SKIN,
  engineParamsSchema,
  resolveSokobanMiniSkin,
  sokobanMiniEngineParamsSchema,
  sokobanMiniManifest,
  type SokobanMiniEngineParams,
  type SokobanMiniSkinConfig,
} from "./manifest.js";

export const MAX_SOKOBAN_MINI_SCORE = 2000;
export const SOKOBAN_BOX_TARGET_POINTS = 15;
export const SOKOBAN_LEVEL_CLEAR_BASE = 40;
export const SOKOBAN_PAR_BONUS = 20;
export const SOKOBAN_GOOD_BONUS = 10;
export const SOKOBAN_COMBO_STEP = 5;
export const SOKOBAN_MAX_COMBO_BONUS = 20;

export type SokobanDirection = "up" | "down" | "left" | "right";

export interface SokobanPos {
  readonly r: number;
  readonly c: number;
}

export interface SokobanLevelDef {
  readonly id: string;
  readonly name: string;
  readonly parSteps: number;
  readonly rows: readonly string[];
}

export interface ParsedSokobanLevel {
  readonly height: number;
  readonly width: number;
  readonly walls: ReadonlySet<string>;
  readonly targets: ReadonlySet<string>;
  readonly player: SokobanPos;
  readonly boxes: readonly string[];
}

export interface SokobanSolveResult {
  readonly solvable: boolean;
  readonly minSteps: number;
  readonly moves: readonly SokobanDirection[];
}

export function skKey(r: number, c: number): string {
  return `${r},${c}`;
}

export const SOKOBAN_MINI_LEVELS: readonly SokobanLevelDef[] = [
  {
    id: "sk-01",
    name: "双箱入位",
    parSteps: 4,
    rows: [
      "#####",
      "#   #",
      "#@$.#",
      "# $.#",
      "#####",
    ],
  },
  {
    id: "sk-02",
    name: "绕行推箱",
    parSteps: 9,
    rows: [
      "#####",
      "#. @#",
      "# $ #",
      "# $.#",
      "#####",
    ],
  },
  {
    id: "sk-03",
    name: "石柱回廊",
    parSteps: 13,
    rows: [
      "######",
      "#. @ #",
      "# $#$#",
      "#    #",
      "#   .#",
      "######",
    ],
  },
  {
    id: "sk-04",
    name: "转角货道",
    parSteps: 14,
    rows: [
      "######",
      "#.  .#",
      "# $$ #",
      "# #@ #",
      "#    #",
      "######",
    ],
  },
  {
    id: "sk-05",
    name: "三箱解锁",
    parSteps: 7,
    rows: [
      "######",
      "# .. #",
      "# $$ #",
      "# $@ #",
      "#.   #",
      "######",
    ],
  },
  {
    id: "sk-06",
    name: "仓管大师",
    parSteps: 11,
    rows: [
      "######",
      "#.   #",
      "# $$ #",
      "#.$@ #",
      "# .  #",
      "######",
    ],
  },
];

export function clampSokobanMiniScore(value: number): number {
  return Math.max(0, Math.min(MAX_SOKOBAN_MINI_SCORE, Math.round(value)));
}

export function parseSokobanLevel(def: SokobanLevelDef): ParsedSokobanLevel {
  const height = def.rows.length;
  const width = def.rows[0]?.length ?? 0;
  const walls = new Set<string>();
  const targets = new Set<string>();
  const boxes: string[] = [];
  let player: SokobanPos = { r: 1, c: 1 };

  for (let r = 0; r < height; r += 1) {
    const rowStr = def.rows[r]!;
    for (let c = 0; c < width; c += 1) {
      const ch = rowStr[c] ?? " ";
      const key = skKey(r, c);
      if (ch === "#") walls.add(key);
      else if (ch === ".") targets.add(key);
      else if (ch === "$") boxes.push(key);
      else if (ch === "@") player = { r, c };
      else if (ch === "*") {
        targets.add(key);
        boxes.push(key);
      } else if (ch === "+") {
        targets.add(key);
        player = { r, c };
      }
    }
  }

  boxes.sort();
  return { height, width, walls, targets, player, boxes };
}

const DIR_DELTAS: Readonly<Record<SokobanDirection, readonly [number, number]>> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

export function stepSokobanState(
  walls: ReadonlySet<string>,
  player: SokobanPos,
  boxes: readonly string[],
  dir: SokobanDirection,
): { readonly player: SokobanPos; readonly boxes: string[]; readonly pushedTo: string | null } | null {
  const [dr, dc] = DIR_DELTAS[dir];
  const nr = player.r + dr;
  const nc = player.c + dc;
  const nextKey = skKey(nr, nc);
  if (walls.has(nextKey)) return null;

  const boxIdx = boxes.indexOf(nextKey);
  if (boxIdx >= 0) {
    const br = nr + dr;
    const bc = nc + dc;
    const boxDest = skKey(br, bc);
    if (walls.has(boxDest) || boxes.includes(boxDest)) {
      return null;
    }
    const nextBoxes = [...boxes];
    nextBoxes[boxIdx] = boxDest;
    nextBoxes.sort();
    return { player: { r: nr, c: nc }, boxes: nextBoxes, pushedTo: boxDest };
  }

  return { player: { r: nr, c: nc }, boxes: [...boxes], pushedTo: null };
}

export function isSokobanSolved(
  targets: ReadonlySet<string>,
  boxes: readonly string[],
): boolean {
  if (boxes.length === 0 || boxes.length !== targets.size) return false;
  return boxes.every((b) => targets.has(b));
}

export function computeSokobanParBonus(steps: number, parSteps: number): number {
  if (steps <= parSteps) return SOKOBAN_PAR_BONUS;
  if (steps <= parSteps + 3) return SOKOBAN_GOOD_BONUS;
  return 0;
}

export function solveSokobanLevel(
  def: SokobanLevelDef,
  maxStates = 15000,
): SokobanSolveResult {
  const parsed = parseSokobanLevel(def);
  if (isSokobanSolved(parsed.targets, parsed.boxes)) {
    return { solvable: true, minSteps: 0, moves: [] };
  }

  interface Node {
    readonly player: SokobanPos;
    readonly boxes: readonly string[];
    readonly path: readonly SokobanDirection[];
  }

  const encode = (p: SokobanPos, b: readonly string[]) =>
    `${p.r},${p.c}|${b.join(";")}`;

  const visited = new Set<string>([encode(parsed.player, parsed.boxes)]);
  const queue: Node[] = [
    { player: parsed.player, boxes: parsed.boxes, path: [] },
  ];
  let head = 0;
  const dirs: readonly SokobanDirection[] = ["up", "down", "left", "right"];

  while (head < queue.length && visited.size <= maxStates) {
    const cur = queue[head]!;
    head += 1;

    for (const dir of dirs) {
      const next = stepSokobanState(parsed.walls, cur.player, cur.boxes, dir);
      if (!next) continue;
      const key = encode(next.player, next.boxes);
      if (visited.has(key)) continue;
      const nextPath = [...cur.path, dir];
      if (isSokobanSolved(parsed.targets, next.boxes)) {
        return { solvable: true, minSteps: nextPath.length, moves: nextPath };
      }
      visited.add(key);
      queue.push({ player: next.player, boxes: next.boxes, path: nextPath });
    }
  }

  return { solvable: false, minSteps: -1, moves: [] };
}

interface SokobanUndoFrame {
  readonly player: SokobanPos;
  readonly boxes: readonly string[];
  readonly steps: number;
}

export class SokobanMiniController {
  levelIndex = 0;
  clearedLevels = 0;
  steps = 0;
  parsed: ParsedSokobanLevel;
  player: SokobanPos;
  boxes: string[];
  undoStack: SokobanUndoFrame[] = [];
  statusMessage = "用方向键、滑动或点按相邻格将所有木箱推上绿灯目标位";

  private scoredTargets = new Set<string>();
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
      maxScore: MAX_SOKOBAN_MINI_SCORE,
      now,
      onEmit,
      getFinishMetrics: () => ({ clearedLevels: this.clearedLevels }),
      onFinish: () => this.onUi?.(),
    });
    this.parsed = parseSokobanLevel(SOKOBAN_MINI_LEVELS[0]!);
    this.player = { ...this.parsed.player };
    this.boxes = [...this.parsed.boxes];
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

  currentLevel(): SokobanLevelDef {
    return SOKOBAN_MINI_LEVELS[this.levelIndex % SOKOBAN_MINI_LEVELS.length]!;
  }

  private loadLevel(index: number): void {
    this.levelIndex = index % SOKOBAN_MINI_LEVELS.length;
    this.parsed = parseSokobanLevel(this.currentLevel());
    this.player = { ...this.parsed.player };
    this.boxes = [...this.parsed.boxes];
    this.steps = 0;
    this.undoStack = [];
    this.scoredTargets = new Set<string>();
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.clearedLevels = 0;
    this.loadLevel(0);
    const def = this.currentLevel();
    this.statusMessage = `第 1 关「${def.name}」· 参考 ${def.parSteps} 步入库`;
    this.timer.start();
    this.onUi?.();
  }

  move(dir: SokobanDirection): boolean {
    if (!this.timer.syncClock()) return false;
    const next = stepSokobanState(this.parsed.walls, this.player, this.boxes, dir);
    if (!next) return false;

    this.undoStack.push({
      player: { ...this.player },
      boxes: [...this.boxes],
      steps: this.steps,
    });
    this.player = next.player;
    this.boxes = next.boxes;
    this.steps += 1;

    let padGain = 0;
    if (
      next.pushedTo &&
      this.parsed.targets.has(next.pushedTo) &&
      !this.scoredTargets.has(next.pushedTo)
    ) {
      this.scoredTargets.add(next.pushedTo);
      padGain = SOKOBAN_BOX_TARGET_POINTS;
    }

    if (isSokobanSolved(this.parsed.targets, this.boxes)) {
      const def = this.currentLevel();
      const clearedName = def.name;
      this.clearedLevels += 1;
      const nextCombo = this.combo + 1;
      const parBonus = computeSokobanParBonus(this.steps, def.parSteps);
      const comboBonus = Math.min(
        SOKOBAN_MAX_COMBO_BONUS,
        Math.max(0, nextCombo - 1) * SOKOBAN_COMBO_STEP,
      );
      const totalGain = padGain + SOKOBAN_LEVEL_CLEAR_BASE + parBonus + comboBonus;
      this.loadLevel(this.levelIndex + 1);
      this.statusMessage = `「${clearedName}」满仓过关 +${totalGain}！挑战「${this.currentLevel().name}」`;
      this.timer.addScore(totalGain, nextCombo, { syncClock: false });
      this.onUi?.();
      return true;
    }

    if (padGain > 0) {
      this.statusMessage = `木箱入位 +${padGain}！继续推完剩余木箱`;
      this.timer.addScore(padGain, this.combo, { syncClock: false });
    } else {
      this.statusMessage = `第 ${this.steps} 步 · 参考 ${this.currentLevel().parSteps} 步`;
    }
    this.onUi?.();
    return true;
  }

  tapCell(row: number, col: number): boolean {
    if (!this.timer.syncClock()) return false;
    const dr = row - this.player.r;
    const dc = col - this.player.c;
    if (Math.abs(dr) + Math.abs(dc) !== 1) return false;
    if (dr === -1) return this.move("up");
    if (dr === 1) return this.move("down");
    if (dc === -1) return this.move("left");
    return this.move("right");
  }

  undo(): boolean {
    if (!this.timer.syncClock()) return false;
    const frame = this.undoStack.pop();
    if (!frame) return false;
    this.player = { ...frame.player };
    this.boxes = [...frame.boxes];
    this.steps = frame.steps;
    this.statusMessage = `已撤回 1 步（当前第 ${this.steps} 步）`;
    this.onUi?.();
    return true;
  }

  resetCurrentLevel(): boolean {
    if (!this.timer.syncClock()) return false;
    const def = this.currentLevel();
    this.parsed = parseSokobanLevel(def);
    this.player = { ...this.parsed.player };
    this.boxes = [...this.parsed.boxes];
    this.steps = 0;
    this.undoStack = [];
    this.statusMessage = `已重置「${def.name}」（参考 ${def.parSteps} 步）`;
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
    this.statusMessage = "用方向键、滑动或点按相邻格将所有木箱推上绿灯目标位";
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

export const sokobanMiniModule: GameModule = {
  manifest: sokobanMiniManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    const win = doc.defaultView;
    let skin: SokobanMiniSkinConfig = resolveSokobanMiniSkin(ctx.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.dataset["engine"] = "sokoban-mini";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:4px 12px;box-sizing:border-box;user-select:none;";

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const levelPill = doc.createElement("span");
    const stepsPill = doc.createElement("span");
    topBar.appendChild(levelPill);
    topBar.appendChild(stepsPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:6px;";

    const dpad = doc.createElement("div");
    dpad.style.cssText = "display:flex;align-items:center;gap:4px;";
    const dirBtns: Array<{ readonly dir: SokobanDirection; readonly label: string; readonly btn: HTMLButtonElement }> = [
      { dir: "left", label: "◀", btn: doc.createElement("button") },
      { dir: "up", label: "▲", btn: doc.createElement("button") },
      { dir: "down", label: "▼", btn: doc.createElement("button") },
      { dir: "right", label: "▶", btn: doc.createElement("button") },
    ];
    for (const item of dirBtns) {
      item.btn.type = "button";
      item.btn.dataset["dir"] = item.dir;
      item.btn.textContent = item.label;
      item.btn.setAttribute("aria-label", `向${item.dir}移动`);
      dpad.appendChild(item.btn);
    }

    const actions = doc.createElement("div");
    actions.style.cssText = "display:flex;align-items:center;gap:4px;";
    const undoBtn = doc.createElement("button");
    undoBtn.type = "button";
    undoBtn.dataset["action"] = "undo-step";
    undoBtn.textContent = "撤回";
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-level";
    resetBtn.textContent = "重置";
    actions.appendChild(undoBtn);
    actions.appendChild(resetBtn);

    controlsRow.appendChild(dpad);
    controlsRow.appendChild(actions);

    let swipeStart: { readonly x: number; readonly y: number } | null = null;
    const clearSwipe = () => {
      swipeStart = null;
    };

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const def = ctrl.currentLevel();
      const { height, width, walls, targets } = ctrl.parsed;
      const cellPx = width >= 6 ? 40 : 46;
      const boxSet = new Set(ctrl.boxes);

      levelPill.textContent = `仓库 ${ctrl.levelIndex + 1}/${SOKOBAN_MINI_LEVELS.length} · ${def.name}`;
      levelPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(23,11,4,0.88);border:1px solid ${skin.themePrimary};color:#FEF3C7;`;

      stepsPill.textContent = `步数 ${ctrl.steps} · 参考 ${def.parSteps}`;
      stepsPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(23,11,4,0.88);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `display:grid;grid-template-columns:repeat(${width},${cellPx}px);grid-template-rows:repeat(${height},${cellPx}px);gap:3px;padding:10px;border-radius:18px;background:linear-gradient(155deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.52),0 0 22px ${skin.themePrimary}33;touch-action:none;`;
      boardFrame.textContent = "";

      for (let r = 0; r < height; r += 1) {
        for (let c = 0; c < width; c += 1) {
          const key = skKey(r, c);
          const isWall = walls.has(key);
          const isTarget = targets.has(key);
          const isBox = boxSet.has(key);
          const isPlayer = ctrl.player.r === r && ctrl.player.c === c;
          const isAdj =
            !isWall &&
            Math.abs(r - ctrl.player.r) + Math.abs(c - ctrl.player.c) === 1;

          const cell = doc.createElement("button");
          cell.type = "button";
          cell.dataset["row"] = String(r);
          cell.dataset["col"] = String(c);
          cell.dataset["kind"] = isWall
            ? "wall"
            : isPlayer
              ? "player"
              : isBox
                ? isTarget
                  ? "box-on-target"
                  : "box"
                : isTarget
                  ? "target"
                  : "floor";
          cell.setAttribute(
            "aria-label",
            `第${r + 1}行第${c + 1}列${isWall ? "墙壁" : isPlayer ? "推箱员" : isBox ? (isTarget ? "已入位木箱" : "木箱") : isTarget ? "目标位" : "空地"}`,
          );

          const bg = isWall
            ? "linear-gradient(145deg,#475569,#1E293B)"
            : isTarget
              ? `${skin.accentColor}24`
              : "rgba(15,23,42,0.52)";
          const border = isWall
            ? "1px solid rgba(148,163,184,0.35)"
            : isTarget
              ? `1.5px dashed ${skin.accentColor}`
              : "1px solid rgba(255,255,255,0.08)";

          cell.style.cssText = `position:relative;width:${cellPx}px;height:${cellPx}px;border-radius:9px;border:${border};background:${bg};padding:0;display:flex;align-items:center;justify-content:center;cursor:${isAdj ? "pointer" : "default"};`;

          if (isBox) {
            const crate = doc.createElement("span");
            crate.textContent = isTarget ? "✓" : "箱";
            crate.style.cssText = `width:${cellPx - 8}px;height:${cellPx - 8}px;border-radius:8px;background:${isTarget ? `linear-gradient(145deg,${skin.accentColor},#15803D)` : `linear-gradient(145deg,${skin.themePrimary},#92400E)`};border:2px solid ${isTarget ? "#DCFCE7" : "#FDE68A"};color:#FFFBEB;font-size:15px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:${isTarget ? `0 0 12px ${skin.accentColor}` : "0 3px 6px rgba(0,0,0,0.45)"};`;
            cell.appendChild(crate);
          } else if (isPlayer) {
            const worker = doc.createElement("span");
            worker.textContent = "工";
            worker.style.cssText = `width:${cellPx - 10}px;height:${cellPx - 10}px;border-radius:999px;background:radial-gradient(circle at 35% 28%,#38BDF8 0%,#0284C7 65%,#0C4A6E 100%);border:2px solid #FFFBEB;color:#FFFBEB;font-size:14px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 0 10px rgba(56,189,248,0.8);`;
            cell.appendChild(worker);
          } else if (isTarget) {
            const pad = doc.createElement("span");
            pad.style.cssText = `width:12px;height:12px;border-radius:999px;background:${skin.accentColor};box-shadow:0 0 8px ${skin.accentColor};display:block;`;
            cell.appendChild(pad);
          }

          if (isAdj) {
            cell.addEventListener("click", () => ctrl.tapCell(r, c));
          }
          boardFrame.appendChild(cell);
        }
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      for (const item of dirBtns) {
        item.btn.style.cssText = `width:34px;height:32px;border-radius:10px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themePrimary},${skin.themeBgTop});color:#FFFBEB;font-size:13px;font-weight:900;cursor:pointer;padding:0;`;
      }

      const canUndo = ctrl.undoStack.length > 0;
      undoBtn.disabled = !canUndo;
      undoBtn.style.cssText = `height:32px;padding:0 10px;border-radius:999px;border:1px solid ${canUndo ? skin.accentColor : "rgba(255,255,255,0.2)"};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${canUndo ? skin.accentColor : "rgba(148,163,184,0.5)"};font-size:11px;font-weight:800;cursor:${canUndo ? "pointer" : "not-allowed"};white-space:nowrap;`;
      resetBtn.style.cssText = `height:32px;padding:0 10px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;`;
    };

    const ctrl = new SokobanMiniController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    for (const item of dirBtns) {
      item.btn.addEventListener("click", () => ctrl.move(item.dir));
    }
    undoBtn.addEventListener("click", () => ctrl.undo());
    resetBtn.addEventListener("click", () => ctrl.resetCurrentLevel());

    const onBoardPointerDown = (ev: Event) => {
      if (ctrl.phase !== "playing") return;
      const pe = ev as PointerEvent;
      swipeStart = { x: pe.clientX ?? 0, y: pe.clientY ?? 0 };
    };
    boardFrame.addEventListener("pointerdown", onBoardPointerDown);

    const onPointerCancel = () => {
      clearSwipe();
    };
    doc.addEventListener("pointercancel", onPointerCancel);

    const onWindowBlur = () => {
      if (destroyed) return;
      clearSwipe();
    };
    win?.addEventListener("blur", onWindowBlur);

    const onPointerUp = (ev: Event) => {
      if (!swipeStart) return;
      const origin = swipeStart;
      clearSwipe();
      if (ctrl.phase !== "playing") return;
      const pe = ev as PointerEvent;
      const dx = (pe.clientX ?? 0) - origin.x;
      const dy = (pe.clientY ?? 0) - origin.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      if (Math.abs(dx) >= Math.abs(dy)) {
        ctrl.move(dx > 0 ? "right" : "left");
      } else {
        ctrl.move(dy > 0 ? "down" : "up");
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
      if (event.key === "ArrowUp" || event.key === "w" || event.key === "W") {
        event.preventDefault();
        ctrl.move("up");
      } else if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
        event.preventDefault();
        ctrl.move("down");
      } else if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
        event.preventDefault();
        ctrl.move("left");
      } else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
        event.preventDefault();
        ctrl.move("right");
      } else if (event.key === "z" || event.key === "Z") {
        event.preventDefault();
        ctrl.undo();
      } else if (event.key === "r" || event.key === "R") {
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

    return {
      start: () => {
        if (!destroyed) {
          clearSwipe();
          ctrl.start();
        }
      },
      pause: () => {
        if (!destroyed) {
          clearSwipe();
          ctrl.pause();
        }
      },
      resume: () => {
        if (!destroyed) ctrl.resume();
      },
      reset: () => {
        if (!destroyed) {
          clearSwipe();
          ctrl.reset();
        }
      },
      setMuted: () => {},
      applySkin: (nextSkin) => {
        if (destroyed) return;
        skin = resolveSokobanMiniSkin(nextSkin);
        sync();
      },
      dispatch: (_command: ShellCommand) => {},
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        clearSwipe();
        ctrl.destroy();
        boardFrame.removeEventListener("pointerdown", onBoardPointerDown);
        doc.removeEventListener("pointercancel", onPointerCancel);
        doc.removeEventListener("pointerup", onPointerUp);
        doc.removeEventListener("keydown", onKeyDown);
        win?.removeEventListener("blur", onWindowBlur);
        root.remove();
      },
    };
  },
};

export {
  DEFAULT_SOKOBAN_MINI_SKIN,
  engineParamsSchema,
  resolveSokobanMiniSkin,
  sokobanMiniEngineParamsSchema,
  sokobanMiniManifest,
  type SokobanMiniEngineParams,
  type SokobanMiniSkinConfig,
};
