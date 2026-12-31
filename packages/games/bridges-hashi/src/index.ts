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
  bridgesHashiEngineParamsSchema,
  bridgesHashiManifest,
  DEFAULT_BRIDGES_HASHI_SKIN,
  engineParamsSchema,
  resolveBridgesHashiSkin,
  type BridgesHashiEngineParams,
  type BridgesHashiSkinConfig,
} from "./manifest.js";

export const HASHI_GRID_SIZE = 5;
export const MAX_BRIDGES_HASHI_SCORE = 2000;
export const HASHI_SOLVE_BASE_POINTS = 50;
export const HASHI_COMBO_STEP = 5;
export const HASHI_MAX_COMBO_BONUS = 25;

export interface HashiIsland {
  readonly id: number;
  readonly row: number;
  readonly col: number;
  readonly required: number;
}

export interface HashiBridgeSpec {
  readonly a: number;
  readonly b: number;
  readonly count: 1 | 2;
}

export interface HashiLevelDef {
  readonly id: string;
  readonly name: string;
  readonly islands: readonly HashiIsland[];
  readonly solution: readonly HashiBridgeSpec[];
}

export interface HashiSegment {
  readonly key: string;
  readonly a: number;
  readonly b: number;
  readonly orientation: "h" | "v";
  readonly rowA: number;
  readonly colA: number;
  readonly rowB: number;
  readonly colB: number;
}

export interface HashiHintTarget {
  readonly segmentKey: string;
  readonly a: number;
  readonly b: number;
  readonly targetCount: 0 | 1 | 2;
  readonly currentCount: number;
}

export function makeHashiSegmentKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export const BRIDGES_HASHI_LEVELS: readonly HashiLevelDef[] = [
  {
    id: "bh-01",
    name: "珊瑚四岛",
    islands: [
      { id: 0, row: 0, col: 0, required: 3 },
      { id: 1, row: 0, col: 4, required: 2 },
      { id: 2, row: 4, col: 0, required: 2 },
      { id: 3, row: 4, col: 4, required: 1 },
    ],
    solution: [
      { a: 0, b: 1, count: 2 },
      { a: 0, b: 2, count: 1 },
      { a: 2, b: 3, count: 1 },
    ],
  },
  {
    id: "bh-02",
    name: "十字星礁",
    islands: [
      { id: 0, row: 0, col: 0, required: 2 },
      { id: 1, row: 0, col: 2, required: 3 },
      { id: 2, row: 2, col: 0, required: 2 },
      { id: 3, row: 2, col: 2, required: 6 },
      { id: 4, row: 2, col: 4, required: 2 },
      { id: 5, row: 4, col: 2, required: 1 },
    ],
    solution: [
      { a: 0, b: 1, count: 1 },
      { a: 0, b: 2, count: 1 },
      { a: 1, b: 3, count: 2 },
      { a: 2, b: 3, count: 1 },
      { a: 3, b: 4, count: 2 },
      { a: 3, b: 5, count: 1 },
    ],
  },
  {
    id: "bh-03",
    name: "双湾灯塔",
    islands: [
      { id: 0, row: 0, col: 0, required: 3 },
      { id: 1, row: 0, col: 2, required: 3 },
      { id: 2, row: 0, col: 4, required: 2 },
      { id: 3, row: 2, col: 0, required: 2 },
      { id: 4, row: 2, col: 4, required: 3 },
      { id: 5, row: 4, col: 2, required: 2 },
      { id: 6, row: 4, col: 4, required: 3 },
    ],
    solution: [
      { a: 0, b: 1, count: 1 },
      { a: 0, b: 3, count: 2 },
      { a: 1, b: 2, count: 1 },
      { a: 1, b: 5, count: 1 },
      { a: 2, b: 4, count: 1 },
      { a: 4, b: 6, count: 2 },
      { a: 5, b: 6, count: 1 },
    ],
  },
  {
    id: "bh-04",
    name: "碧海回廊",
    islands: [
      { id: 0, row: 0, col: 0, required: 3 },
      { id: 1, row: 0, col: 2, required: 3 },
      { id: 2, row: 0, col: 4, required: 3 },
      { id: 3, row: 2, col: 0, required: 4 },
      { id: 4, row: 2, col: 2, required: 4 },
      { id: 5, row: 2, col: 4, required: 3 },
      { id: 6, row: 4, col: 0, required: 3 },
      { id: 7, row: 4, col: 2, required: 3 },
    ],
    solution: [
      { a: 0, b: 1, count: 2 },
      { a: 0, b: 3, count: 1 },
      { a: 1, b: 2, count: 1 },
      { a: 2, b: 5, count: 2 },
      { a: 3, b: 4, count: 2 },
      { a: 3, b: 6, count: 1 },
      { a: 4, b: 5, count: 1 },
      { a: 4, b: 7, count: 1 },
      { a: 6, b: 7, count: 2 },
    ],
  },
  {
    id: "bh-05",
    name: "群岛航网",
    islands: [
      { id: 0, row: 0, col: 0, required: 3 },
      { id: 1, row: 0, col: 2, required: 5 },
      { id: 2, row: 0, col: 4, required: 3 },
      { id: 3, row: 2, col: 0, required: 4 },
      { id: 4, row: 2, col: 2, required: 5 },
      { id: 5, row: 2, col: 4, required: 4 },
      { id: 6, row: 4, col: 0, required: 3 },
      { id: 7, row: 4, col: 2, required: 4 },
      { id: 8, row: 4, col: 4, required: 3 },
    ],
    solution: [
      { a: 0, b: 1, count: 2 },
      { a: 0, b: 3, count: 1 },
      { a: 1, b: 2, count: 1 },
      { a: 1, b: 4, count: 2 },
      { a: 2, b: 5, count: 2 },
      { a: 3, b: 4, count: 1 },
      { a: 3, b: 6, count: 2 },
      { a: 4, b: 5, count: 1 },
      { a: 4, b: 7, count: 1 },
      { a: 5, b: 8, count: 1 },
      { a: 6, b: 7, count: 1 },
      { a: 7, b: 8, count: 2 },
    ],
  },
];

export function clampBridgesHashiScore(value: number): number {
  return Math.max(0, Math.min(MAX_BRIDGES_HASHI_SCORE, Math.round(value)));
}

export function computeHashiSegments(
  islands: readonly HashiIsland[],
): readonly HashiSegment[] {
  const byPos = new Map<string, HashiIsland>();
  for (const isl of islands) {
    byPos.set(`${isl.row},${isl.col}`, isl);
  }

  const segments: HashiSegment[] = [];
  const seen = new Set<string>();

  for (const isl of islands) {
    // Look right
    for (let c = isl.col + 1; c < HASHI_GRID_SIZE; c += 1) {
      const target = byPos.get(`${isl.row},${c}`);
      if (target) {
        const key = makeHashiSegmentKey(isl.id, target.id);
        if (!seen.has(key)) {
          seen.add(key);
          segments.push({
            key,
            a: Math.min(isl.id, target.id),
            b: Math.max(isl.id, target.id),
            orientation: "h",
            rowA: isl.row,
            colA: isl.col,
            rowB: target.row,
            colB: target.col,
          });
        }
        break;
      }
    }
    // Look down
    for (let r = isl.row + 1; r < HASHI_GRID_SIZE; r += 1) {
      const target = byPos.get(`${r},${isl.col}`);
      if (target) {
        const key = makeHashiSegmentKey(isl.id, target.id);
        if (!seen.has(key)) {
          seen.add(key);
          segments.push({
            key,
            a: Math.min(isl.id, target.id),
            b: Math.max(isl.id, target.id),
            orientation: "v",
            rowA: isl.row,
            colA: isl.col,
            rowB: target.row,
            colB: target.col,
          });
        }
        break;
      }
    }
  }

  return segments;
}

export function doHashiSegmentsCross(s1: HashiSegment, s2: HashiSegment): boolean {
  if (s1.orientation === s2.orientation) return false;
  const h = s1.orientation === "h" ? s1 : s2;
  const v = s1.orientation === "v" ? s1 : s2;
  const hMinC = Math.min(h.colA, h.colB);
  const hMaxC = Math.max(h.colA, h.colB);
  const vMinR = Math.min(v.rowA, v.rowB);
  const vMaxR = Math.max(v.rowA, v.rowB);
  return v.colA > hMinC && v.colA < hMaxC && h.rowA > vMinR && h.rowA < vMaxR;
}

export function computeIslandDegrees(
  islands: readonly HashiIsland[],
  segments: readonly HashiSegment[],
  bridges: Readonly<Record<string, number>>,
): ReadonlyMap<number, number> {
  const degrees = new Map<number, number>();
  for (const isl of islands) {
    degrees.set(isl.id, 0);
  }
  for (const seg of segments) {
    const cnt = bridges[seg.key] ?? 0;
    if (cnt > 0) {
      degrees.set(seg.a, (degrees.get(seg.a) ?? 0) + cnt);
      degrees.set(seg.b, (degrees.get(seg.b) ?? 0) + cnt);
    }
  }
  return degrees;
}

export function isHashiConnected(
  islands: readonly HashiIsland[],
  segments: readonly HashiSegment[],
  bridges: Readonly<Record<string, number>>,
): boolean {
  if (islands.length <= 1) return true;
  const adj = new Map<number, number[]>();
  for (const isl of islands) {
    adj.set(isl.id, []);
  }
  for (const seg of segments) {
    if ((bridges[seg.key] ?? 0) > 0) {
      adj.get(seg.a)?.push(seg.b);
      adj.get(seg.b)?.push(seg.a);
    }
  }

  const visited = new Set<number>([islands[0]!.id]);
  const queue: number[] = [islands[0]!.id];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head]!;
    head += 1;
    for (const next of adj.get(cur) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited.size === islands.length;
}

export function hasCrossingBridges(
  segments: readonly HashiSegment[],
  bridges: Readonly<Record<string, number>>,
): boolean {
  const active = segments.filter((s) => (bridges[s.key] ?? 0) > 0);
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      if (doHashiSegmentsCross(active[i]!, active[j]!)) {
        return true;
      }
    }
  }
  return false;
}

export function isHashiSolved(
  level: HashiLevelDef,
  segments: readonly HashiSegment[],
  bridges: Readonly<Record<string, number>>,
): boolean {
  if (hasCrossingBridges(segments, bridges)) return false;
  const degrees = computeIslandDegrees(level.islands, segments, bridges);
  for (const isl of level.islands) {
    if ((degrees.get(isl.id) ?? 0) !== isl.required) {
      return false;
    }
  }
  return isHashiConnected(level.islands, segments, bridges);
}

export class BridgesHashiController {
  levelIndex = 0;
  clearedLevels = 0;
  segments: readonly HashiSegment[] = [];
  bridges: Record<string, number> = {};
  selectedIslandId: number | null = null;
  hintTarget: HashiHintTarget | null = null;
  statusMessage = "点击两座相邻岛屿或直接点击航道，搭建 1～2 座跨海桥";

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
      maxScore: MAX_BRIDGES_HASHI_SCORE,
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

  currentLevel(): HashiLevelDef {
    return BRIDGES_HASHI_LEVELS[this.levelIndex % BRIDGES_HASHI_LEVELS.length]!;
  }

  private loadLevel(index: number): void {
    this.levelIndex = index % BRIDGES_HASHI_LEVELS.length;
    const def = this.currentLevel();
    this.segments = computeHashiSegments(def.islands);
    this.bridges = {};
    for (const seg of this.segments) {
      this.bridges[seg.key] = 0;
    }
    this.selectedIslandId = null;
    this.hintTarget = null;
  }

  start(): void {
    if (this.timer.isDestroyed) return;
    this.clearedLevels = 0;
    this.loadLevel(0);
    const def = this.currentLevel();
    this.statusMessage = `第 1 岛群「${def.name}」· 让每座岛桥数达标且全连通`;
    this.timer.start();
    this.onUi?.();
  }

  tapIsland(islandId: number): boolean {
    if (!this.timer.syncClock()) return false;
    const def = this.currentLevel();
    if (!def.islands.some((i) => i.id === islandId)) return false;

    if (this.selectedIslandId === null) {
      this.selectedIslandId = islandId;
      this.statusMessage = "已选中岛屿，再点同排/同列可见邻岛连桥";
      this.onUi?.();
      return true;
    }

    if (this.selectedIslandId === islandId) {
      this.selectedIslandId = null;
      this.statusMessage = "已取消选中，可点岛屿或直接点击航道连桥";
      this.onUi?.();
      return true;
    }

    const key = makeHashiSegmentKey(this.selectedIslandId, islandId);
    const seg = this.segments.find((s) => s.key === key);
    if (!seg) {
      this.selectedIslandId = islandId;
      this.statusMessage = "两岛不直接相通，已切换选中该岛屿";
      this.onUi?.();
      return true;
    }

    this.selectedIslandId = null;
    return this.cycleBridgeInternal(seg);
  }

  toggleSegment(segmentKey: string): boolean {
    if (!this.timer.syncClock()) return false;
    const seg = this.segments.find((s) => s.key === segmentKey);
    if (!seg) return false;
    this.selectedIslandId = null;
    return this.cycleBridgeInternal(seg);
  }

  private cycleBridgeInternal(seg: HashiSegment): boolean {
    const current = this.bridges[seg.key] ?? 0;
    const nextCount = (current + 1) % 3;

    if (nextCount > 0) {
      const blockedBy = this.segments.find(
        (other) =>
          other.key !== seg.key &&
          (this.bridges[other.key] ?? 0) > 0 &&
          doHashiSegmentsCross(seg, other),
      );
      if (blockedBy) {
        this.statusMessage = "桥梁不可交叉！请先拆除相交航道的桥梁";
        this.onUi?.();
        return false;
      }
    }

    this.bridges = { ...this.bridges, [seg.key]: nextCount };
    this.hintTarget = null;
    this.checkCompletionOrReport(
      nextCount === 0
        ? "已拆除该航道桥梁"
        : `已搭建 ${nextCount === 1 ? "单" : "双"}座跨海桥`,
    );
    return true;
  }

  requestHint(): HashiHintTarget | null {
    if (!this.timer.syncClock()) return null;
    const def = this.currentLevel();
    const solMap = new Map<string, 1 | 2>();
    for (const edge of def.solution) {
      solMap.set(makeHashiSegmentKey(edge.a, edge.b), edge.count);
    }
    const islandById = new Map<number, HashiIsland>();
    for (const isl of def.islands) {
      islandById.set(isl.id, isl);
    }

    const missingCandidates: HashiHintTarget[] = [];
    for (const edge of def.solution) {
      const key = makeHashiSegmentKey(edge.a, edge.b);
      const seg = this.segments.find((s) => s.key === key);
      if (!seg) continue;
      const cur = this.bridges[key] ?? 0;
      if (cur < edge.count) {
        missingCandidates.push({
          segmentKey: key,
          a: seg.a,
          b: seg.b,
          targetCount: edge.count,
          currentCount: cur,
        });
      }
    }

    const excessCandidates: HashiHintTarget[] = [];
    for (const seg of this.segments) {
      const cur = this.bridges[seg.key] ?? 0;
      const target = (solMap.get(seg.key) ?? 0) as 0 | 1 | 2;
      if (cur > target) {
        excessCandidates.push({
          segmentKey: seg.key,
          a: seg.a,
          b: seg.b,
          targetCount: target,
          currentCount: cur,
        });
      }
    }

    let picked: HashiHintTarget | null = null;
    if (missingCandidates.length > 0) {
      const firstMissing = missingCandidates[0]!;
      const missingSeg = this.segments.find((s) => s.key === firstMissing.segmentKey);
      const blockingExcess = missingSeg
        ? excessCandidates.find((ex) => {
            const exSeg = this.segments.find((s) => s.key === ex.segmentKey);
            return exSeg !== undefined && doHashiSegmentsCross(missingSeg, exSeg);
          })
        : undefined;
      picked = blockingExcess ?? firstMissing;
    } else if (excessCandidates.length > 0) {
      picked = excessCandidates[0]!;
    }

    if (!picked) {
      this.hintTarget = null;
      this.onUi?.();
      return null;
    }

    this.hintTarget = picked;
    this.selectedIslandId = null;
    this.timer.resetCombo({ emit: true, syncClock: false });

    const formatIsland = (id: number): string => {
      const isl = islandById.get(id);
      return isl ? `岛#${id + 1}(${isl.row + 1}行${isl.col + 1}列)` : `岛#${id + 1}`;
    };
    const labelA = formatIsland(picked.a);
    const labelB = formatIsland(picked.b);
    if (picked.currentCount < picked.targetCount) {
      this.statusMessage = `航标提示：请连接 ${labelA} 与 ${labelB}（搭${picked.targetCount === 2 ? "双" : "单"}桥）`;
    } else if (picked.targetCount === 0) {
      this.statusMessage = `航标提示：${labelA} 与 ${labelB} 之间有阻挡/多余桥梁，请点击拆除`;
    } else {
      this.statusMessage = `航标提示：${labelA} 与 ${labelB} 只需单桥，请点击调整`;
    }
    this.onUi?.();
    return picked;
  }

  resetCurrentLevel(): boolean {
    if (!this.timer.syncClock()) return false;
    for (const seg of this.segments) {
      this.bridges[seg.key] = 0;
    }
    this.bridges = { ...this.bridges };
    this.selectedIslandId = null;
    this.hintTarget = null;
    this.statusMessage = `已重置「${this.currentLevel().name}」全部桥梁`;
    this.timer.resetCombo({ emit: true, syncClock: false });
    this.onUi?.();
    return true;
  }

  private checkCompletionOrReport(defaultMsg: string): void {
    const def = this.currentLevel();
    if (isHashiSolved(def, this.segments, this.bridges)) {
      const clearedName = def.name;
      this.clearedLevels += 1;
      const nextCombo = this.combo + 1;
      const comboBonus = Math.min(
        HASHI_MAX_COMBO_BONUS,
        Math.max(0, nextCombo - 1) * HASHI_COMBO_STEP,
      );
      const gained = HASHI_SOLVE_BASE_POINTS + comboBonus;
      this.loadLevel(this.levelIndex + 1);
      this.statusMessage = `「${clearedName}」全岛连通 +${gained}！前往「${this.currentLevel().name}」`;
      this.timer.addScore(gained, nextCombo, { syncClock: false });
      this.onUi?.();
      return;
    }

    const degrees = computeIslandDegrees(def.islands, this.segments, this.bridges);
    const allDegreesMatch = def.islands.every(
      (i) => (degrees.get(i.id) ?? 0) === i.required,
    );
    if (allDegreesMatch && !isHashiConnected(def.islands, this.segments, this.bridges)) {
      this.statusMessage = "桥数均已达标，但群岛未完全连通为一个整体！";
    } else {
      this.statusMessage = defaultMsg;
    }
    this.onUi?.();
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
    this.statusMessage = "点击两座相邻岛屿或直接点击航道，搭建 1～2 座跨海桥";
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

export const bridgesHashiModule: GameModule = {
  manifest: bridgesHashiManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: BridgesHashiSkinConfig = resolveBridgesHashiSkin(ctx.snapshot.skin);
    let destroyed = false;

    const root = doc.createElement("div");
    root.dataset["engine"] = "bridges-hashi";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:6px 12px;box-sizing:border-box;user-select:none;";

    const styleEl = doc.createElement("style");
    styleEl.textContent =
      "@keyframes hashi-hint-pulse{0%,100%{transform:scale(1.06);box-shadow:0 0 14px #F59E0B,0 0 24px rgba(251,191,36,0.75);}50%{transform:scale(1.16);box-shadow:0 0 22px #FDE047,0 0 34px rgba(245,158,11,0.95);}}" +
      "@keyframes hashi-guide-glow{0%,100%{opacity:0.78;filter:drop-shadow(0 0 6px #F59E0B);}50%{opacity:1;filter:drop-shadow(0 0 12px #FDE047);}}";
    root.appendChild(styleEl);

    const topBar = doc.createElement("div");
    topBar.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:800;";
    const levelPill = doc.createElement("span");
    const progressPill = doc.createElement("span");
    topBar.appendChild(levelPill);
    topBar.appendChild(progressPill);

    const boardFrame = doc.createElement("div");
    boardFrame.dataset["role"] = "board-frame";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:11px;font-weight:700;text-align:center;";

    const controlsRow = doc.createElement("div");
    controlsRow.style.cssText =
      "width:100%;max-width:296px;display:flex;align-items:center;justify-content:space-between;gap:8px;";
    const hintBtn = doc.createElement("button");
    hintBtn.type = "button";
    hintBtn.dataset["action"] = "hint-bridge";
    hintBtn.textContent = "提示一桥";
    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.dataset["action"] = "reset-level";
    resetBtn.textContent = "↺ 重置本岛";
    controlsRow.appendChild(hintBtn);
    controlsRow.appendChild(resetBtn);

    const STEP = 54;
    const PAD = 32;
    const FRAME_SIZE = PAD * 2 + (HASHI_GRID_SIZE - 1) * STEP;
    const ISLAND_DIAM = 40;

    const sync = () => {
      bindSkinCssVars(root, {
        themePrimary: skin.themePrimary,
        accentColor: skin.accentColor,
        themeBgTop: skin.themeBgTop,
        themeBgBottom: skin.themeBgBottom,
      });

      const def = ctrl.currentLevel();
      const degrees = computeIslandDegrees(def.islands, ctrl.segments, ctrl.bridges);
      const satisfiedCount = def.islands.filter(
        (i) => (degrees.get(i.id) ?? 0) === i.required,
      ).length;

      levelPill.textContent = `群岛 ${ctrl.levelIndex + 1}/${BRIDGES_HASHI_LEVELS.length} · ${def.name}`;
      levelPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(6,25,44,0.88);border:1px solid ${skin.themePrimary};color:#F0F9FF;`;

      progressPill.textContent = `达标 ${satisfiedCount}/${def.islands.length} 岛`;
      progressPill.style.cssText = `padding:4px 10px;border-radius:999px;background:rgba(6,25,44,0.88);border:1px solid ${skin.accentColor};color:${skin.accentColor};`;

      boardFrame.style.cssText = `position:relative;width:${FRAME_SIZE}px;height:${FRAME_SIZE}px;border-radius:20px;background:radial-gradient(circle at 50% 42%,${skin.themeBgTop}EE,${skin.themeBgBottom}FA);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.52),0 0 22px ${skin.themePrimary}3A;box-sizing:border-box;`;
      boardFrame.textContent = "";

      // Render clickable bridge slots between aligned visible islands
      for (const seg of ctrl.segments) {
        const count = ctrl.bridges[seg.key] ?? 0;
        const isHintSegment = ctrl.hintTarget?.segmentKey === seg.key;
        const x1 = PAD + seg.colA * STEP;
        const y1 = PAD + seg.rowA * STEP;
        const x2 = PAD + seg.colB * STEP;
        const y2 = PAD + seg.rowB * STEP;
        const isH = seg.orientation === "h";

        const slotBtn = doc.createElement("button");
        slotBtn.type = "button";
        slotBtn.dataset["segmentKey"] = seg.key;
        slotBtn.dataset["bridgeCount"] = String(count);
        slotBtn.dataset["hint"] = isHintSegment ? "1" : "0";
        slotBtn.setAttribute(
          "aria-label",
          `航道${seg.a}至${seg.b}当前${count}座桥${isHintSegment ? "提示目标" : ""}，点击切换`,
        );

        const length = isH ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
        const left = isH ? Math.min(x1, x2) + ISLAND_DIAM / 2 - 4 : x1 - 14;
        const top = isH ? y1 - 14 : Math.min(y1, y2) + ISLAND_DIAM / 2 - 4;
        const width = isH ? Math.max(16, length - ISLAND_DIAM + 8) : 28;
        const height = isH ? 28 : Math.max(16, length - ISLAND_DIAM + 8);

        slotBtn.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;border:none;padding:0;background:transparent;display:flex;flex-direction:${isH ? "column" : "row"};align-items:center;justify-content:center;gap:5px;cursor:pointer;z-index:${isHintSegment ? 3 : count > 0 ? 2 : 1};`;

        if (isHintSegment) {
          const guide = doc.createElement("span");
          guide.dataset["role"] = "hint-guide";
          guide.style.cssText = isH
            ? "position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);height:10px;border-top:3px dashed #FBBF24;border-bottom:3px dashed #F59E0B;border-radius:999px;box-shadow:0 0 12px rgba(245,158,11,0.92),0 0 20px rgba(251,191,36,0.55);animation:hashi-guide-glow 1.1s ease-in-out infinite;pointer-events:none;"
            : "position:absolute;top:0;bottom:0;left:50%;transform:translateX(-50%);width:10px;border-left:3px dashed #FBBF24;border-right:3px dashed #F59E0B;border-radius:999px;box-shadow:0 0 12px rgba(245,158,11,0.92),0 0 20px rgba(251,191,36,0.55);animation:hashi-guide-glow 1.1s ease-in-out infinite;pointer-events:none;";
          slotBtn.appendChild(guide);
        }

        if (count === 0) {
          if (!isHintSegment) {
            const lane = doc.createElement("span");
            lane.style.cssText = isH
              ? `width:100%;height:2px;border-top:2px dashed rgba(186,230,253,0.22);pointer-events:none;`
              : `height:100%;width:2px;border-left:2px dashed rgba(186,230,253,0.22);pointer-events:none;`;
            slotBtn.appendChild(lane);
          }
        } else {
          for (let k = 0; k < count; k += 1) {
            const beam = doc.createElement("span");
            beam.style.cssText = isH
              ? `width:100%;height:5px;border-radius:999px;background:linear-gradient(90deg,${skin.accentColor},#FEF08A,${skin.accentColor});box-shadow:0 0 8px ${skin.accentColor}99;pointer-events:none;`
              : `height:100%;width:5px;border-radius:999px;background:linear-gradient(180deg,${skin.accentColor},#FEF08A,${skin.accentColor});box-shadow:0 0 8px ${skin.accentColor}99;pointer-events:none;`;
            slotBtn.appendChild(beam);
          }
        }

        slotBtn.addEventListener("click", () => ctrl.toggleSegment(seg.key));
        boardFrame.appendChild(slotBtn);
      }

      // Render islands on top
      const selectedNeighbors = new Set<number>();
      if (ctrl.selectedIslandId !== null) {
        for (const seg of ctrl.segments) {
          if (seg.a === ctrl.selectedIslandId) selectedNeighbors.add(seg.b);
          else if (seg.b === ctrl.selectedIslandId) selectedNeighbors.add(seg.a);
        }
      }

      for (const isl of def.islands) {
        const deg = degrees.get(isl.id) ?? 0;
        const satisfied = deg === isl.required;
        const over = deg > isl.required;
        const isSel = ctrl.selectedIslandId === isl.id;
        const isCandidate = selectedNeighbors.has(isl.id);
        const isHintEndpoint =
          ctrl.hintTarget !== null &&
          (ctrl.hintTarget.a === isl.id || ctrl.hintTarget.b === isl.id);
        const cx = PAD + isl.col * STEP;
        const cy = PAD + isl.row * STEP;

        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["islandId"] = String(isl.id);
        btn.dataset["degree"] = String(deg);
        btn.dataset["required"] = String(isl.required);
        btn.dataset["satisfied"] = satisfied ? "1" : "0";
        btn.dataset["hintEndpoint"] = isHintEndpoint ? "1" : "0";
        btn.setAttribute(
          "aria-label",
          `岛屿${isl.id}需要${isl.required}座桥当前${deg}座${satisfied ? "已满足" : over ? "超出" : ""}${isHintEndpoint ? "提示端点" : ""}`,
        );

        const bg = satisfied
          ? "radial-gradient(circle at 32% 28%,#34D399 0%,#059669 65%,#064E3B 100%)"
          : over
            ? "radial-gradient(circle at 32% 28%,#FB7185 0%,#E11D48 65%,#881337 100%)"
            : `radial-gradient(circle at 32% 28%,#38BDF8 0%,${skin.themePrimary} 60%,${skin.themeBgTop} 100%)`;
        const border = isSel
          ? `3px solid ${skin.accentColor}`
          : isHintEndpoint
            ? "3px solid #FBBF24"
            : satisfied
              ? "2.5px solid #6EE7B7"
              : over
                ? "2.5px solid #FDA4AF"
                : isCandidate
                  ? `2px dashed ${skin.accentColor}`
                  : "2px solid rgba(255,255,255,0.45)";
        const shadow = isSel
          ? `0 0 16px ${skin.accentColor}`
          : isHintEndpoint
            ? "0 0 18px #F59E0B,0 0 28px rgba(251,191,36,0.8)"
            : satisfied
              ? "0 0 14px rgba(52,211,153,0.75)"
              : "0 4px 10px rgba(0,0,0,0.45)";
        const animation = isHintEndpoint
          ? "hashi-hint-pulse 1.05s ease-in-out infinite"
          : "none";

        btn.style.cssText = `position:absolute;left:${cx - ISLAND_DIAM / 2}px;top:${cy - ISLAND_DIAM / 2}px;width:${ISLAND_DIAM}px;height:${ISLAND_DIAM}px;border-radius:999px;border:${border};background:${bg};color:#FFFBEB;font-size:17px;font-weight:900;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0;cursor:pointer;z-index:4;box-shadow:${shadow};transform:${isSel ? "scale(1.1)" : "none"};animation:${animation};transition:transform 0.1s ease;`;
        btn.textContent = String(isl.required);

        btn.addEventListener("click", () => ctrl.tapIsland(isl.id));
        boardFrame.appendChild(btn);
      }

      statusLine.textContent = ctrl.statusMessage;
      statusLine.style.color = skin.accentColor;

      const btnStyle = `height:32px;padding:0 14px;border-radius:999px;border:1px solid ${skin.accentColor};background:linear-gradient(135deg,${skin.themeBgTop},${skin.themeBgBottom});color:${skin.accentColor};font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;`;
      hintBtn.style.cssText = btnStyle;
      resetBtn.style.cssText = btnStyle;
    };

    const ctrl = new BridgesHashiController(
      ctx.snapshot.rules.gameDurationSec ?? 45,
      (e) => ctx.emit(e),
      sync,
    );

    hintBtn.addEventListener("click", () => ctrl.requestHint());
    resetBtn.addEventListener("click", () => ctrl.resetCurrentLevel());

    const onKeyDown = (event: KeyboardEvent) => {
      if (destroyed || ctrl.phase !== "playing") return;
      const target = event.target;
      if (target && typeof target === "object" && "tagName" in target) {
        const tag = String(target.tagName).toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      }
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        ctrl.resetCurrentLevel();
      } else if (event.key === "h" || event.key === "H") {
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
        skin = resolveBridgesHashiSkin(nextSkin);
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
  bridgesHashiEngineParamsSchema,
  bridgesHashiManifest,
  DEFAULT_BRIDGES_HASHI_SKIN,
  engineParamsSchema,
  resolveBridgesHashiSkin,
  type BridgesHashiEngineParams,
  type BridgesHashiSkinConfig,
};
