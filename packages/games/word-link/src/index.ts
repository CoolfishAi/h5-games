import type {
  GameEvent,
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  DEFAULT_WORD_LINK_SKIN,
  engineParamsSchema,
  resolveWordLinkSkin,
  wordLinkEngineParamsSchema,
  wordLinkManifest,
  type WordLinkEngineParams,
  type WordLinkSkinConfig,
} from "./manifest.js";

export const WORD_GRID_SIZE = 3;
export const WORD_TILE_COUNT = 9;
export const WORD_VERSE_LENGTH = 5;
export const MAX_WORD_LINK_SCORE = 2000;
export const WORD_CHAR_POINTS = 8;
export const WORD_VERSE_BONUS = 35;

export interface WordLinkVerse {
  readonly id: string;
  readonly verse: string;
  readonly hint: string;
  readonly decoys: readonly [string, string, string, string];
}

export interface WordLinkTile {
  readonly index: number;
  readonly char: string;
  used: boolean;
}

/**
 * Curated bank of 12 famous 5-character Chinese poetry verses with 4 non-overlapping decoys each.
 */
export const WORD_LINK_VERSES: readonly WordLinkVerse[] = [
  {
    id: "wl-01",
    verse: "床前明月光",
    hint: "李白《静夜思》· 疑是地上霜",
    decoys: ["霜", "风", "云", "秋"],
  },
  {
    id: "wl-02",
    verse: "春眠不觉晓",
    hint: "孟浩然《春晓》· 处处闻啼鸟",
    decoys: ["鸟", "花", "雨", "夜"],
  },
  {
    id: "wl-03",
    verse: "白日依山尽",
    hint: "王之涣《登鹳雀楼》· 欲穷千里目",
    decoys: ["楼", "烟", "云", "海"],
  },
  {
    id: "wl-04",
    verse: "黄河入海流",
    hint: "王之涣《登鹳雀楼》· 更上一层楼",
    decoys: ["山", "波", "江", "雪"],
  },
  {
    id: "wl-05",
    verse: "红豆生南国",
    hint: "王维《相思》· 春来发几枝",
    decoys: ["枝", "叶", "秋", "思"],
  },
  {
    id: "wl-06",
    verse: "举头望明月",
    hint: "李白《静夜思》· 低头思故乡",
    decoys: ["星", "霜", "云", "风"],
  },
  {
    id: "wl-07",
    verse: "低头思故乡",
    hint: "李白《静夜思》· 举头望明月",
    decoys: ["客", "归", "梦", "家"],
  },
  {
    id: "wl-08",
    verse: "汗滴禾下土",
    hint: "李绅《悯农》· 锄禾日当午",
    decoys: ["午", "田", "餐", "粒"],
  },
  {
    id: "wl-09",
    verse: "曲项向天歌",
    hint: "骆宾王《咏鹅》· 白毛浮绿水",
    decoys: ["鹅", "水", "波", "清"],
  },
  {
    id: "wl-10",
    verse: "野火烧不尽",
    hint: "白居易《赋得古原草送别》· 离离原上草",
    decoys: ["草", "烟", "秋", "风"],
  },
  {
    id: "wl-11",
    verse: "春风吹又生",
    hint: "白居易《赋得古原草送别》· 野火烧不尽",
    decoys: ["花", "叶", "雨", "新"],
  },
  {
    id: "wl-12",
    verse: "海内存知己",
    hint: "王勃《送杜少府之任蜀州》· 天涯若比邻",
    decoys: ["邻", "天", "涯", "友"],
  },
];

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampWordLinkScore(value: number): number {
  return Math.max(0, Math.min(MAX_WORD_LINK_SCORE, Math.round(value)));
}

export function verifyWordLinkVerse(entry: WordLinkVerse): boolean {
  const chars = [...entry.verse];
  if (chars.length !== WORD_VERSE_LENGTH) return false;
  if (entry.decoys.length !== 4) return false;
  const all = new Set([...chars, ...entry.decoys]);
  return all.size === WORD_TILE_COUNT;
}

export function buildShuffledBambooTiles(
  entry: WordLinkVerse,
  seed: number,
): WordLinkTile[] {
  const chars = [...entry.verse, ...entry.decoys];
  const rng = createMulberry32(seed);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }
  return chars.map((char, index) => ({
    index,
    char,
    used: false,
  }));
}

export class WordLinkController {
  score = 0;
  combo = 0;
  elapsedMs = 0;
  verseIndex = 0;
  clearedVerses = 0;
  progress = 0;
  tiles: WordLinkTile[] = [];
  wrongTileIndex: number | null = null;
  statusMessage = "依序轻点竹简，诵出五言佳句";
  phase: "idle" | "playing" | "paused" | "ended" = "idle";

  private timer: ReturnType<typeof setInterval> | null = null;
  private lastWallMs: number | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(
    private readonly durSec: number,
    private readonly onEmit: (e: GameEvent) => void,
    private readonly onUi?: () => void,
    private readonly baseSeed = 202619,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.loadVerse(0);
  }

  currentVerse(): WordLinkVerse {
    return WORD_LINK_VERSES[this.verseIndex % WORD_LINK_VERSES.length]!;
  }

  expectedChar(): string {
    return [...this.currentVerse().verse][this.progress] ?? "";
  }

  private clearFlashTimer(): void {
    if (this.flashTimer !== null) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
  }

  private loadVerse(index: number): void {
    this.verseIndex = index % WORD_LINK_VERSES.length;
    this.progress = 0;
    this.wrongTileIndex = null;
    this.clearFlashTimer();
    this.tiles = buildShuffledBambooTiles(
      this.currentVerse(),
      this.baseSeed + index * 4999,
    );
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
    this.clearedVerses = 0;
    this.loadVerse(0);
    this.statusMessage = "按诗句顺序点选竹简文字";
    this.phase = "playing";
    const totalMs = Math.max(1, this.durSec * 1000);
    this.onEmit({ kind: "progress", remainingMs: totalMs, elapsedMs: 0, progress: 0 });
    this.onEmit({ kind: "score", score: 0, delta: 0, combo: 0 });
    this.startInterval();
    this.onUi?.();
  }

  tapTile(tileIndex: number): boolean {
    this.syncWallClock();
    if (this.destroyed || this.phase !== "playing") return false;
    const tile = this.tiles[tileIndex];
    if (!tile || tile.used) return false;

    const target = this.expectedChar();
    if (tile.char !== target) {
      const hadCombo = this.combo > 0;
      this.combo = 0;
      this.wrongTileIndex = tileIndex;
      this.statusMessage = "字序有误，细品提示再接龙";
      if (hadCombo) {
        this.onEmit({ kind: "score", score: this.score, delta: 0, combo: 0 });
      }
      this.clearFlashTimer();
      this.flashTimer = setTimeout(() => {
        this.flashTimer = null;
        this.wrongTileIndex = null;
        if (!this.destroyed) this.onUi?.();
      }, 320);
      this.onUi?.();
      return false;
    }

    tile.used = true;
    this.wrongTileIndex = null;
    this.clearFlashTimer();
    this.progress += 1;
    this.combo += 1;

    let gained = WORD_CHAR_POINTS;
    if (this.progress >= WORD_VERSE_LENGTH) {
      this.clearedVerses += 1;
      const comboBonus = Math.min(20, Math.max(0, this.combo - 1) * 2);
      gained += WORD_VERSE_BONUS + comboBonus;
      const completed = this.currentVerse().verse;
      this.loadVerse(this.verseIndex + 1);
      this.statusMessage = `「${completed}」吟成 +${gained}！`;
    } else {
      this.statusMessage = `接龙「${tile.char}」+${WORD_CHAR_POINTS} (${this.progress}/${WORD_VERSE_LENGTH})`;
    }

    const nextScore = clampWordLinkScore(this.score + gained);
    const delta = nextScore - this.score;
    this.score = nextScore;
    this.onEmit({
      kind: "score",
      score: this.score,
      delta,
      combo: this.combo,
    });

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
        metrics: { clearedVerses: this.clearedVerses },
      });
      this.onUi?.();
    }
  }

  pause(): void {
    if (this.destroyed || this.phase !== "playing") return;
    this.syncWallClock();
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.wrongTileIndex = null;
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
    this.clearedVerses = 0;
    this.loadVerse(0);
    this.statusMessage = "依序轻点竹简，诵出五言佳句";
    this.onUi?.();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.lastWallMs = null;
    this.clearFlashTimer();
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
  }
}

export const wordLinkModule: GameModule = {
  manifest: wordLinkManifest,
  mount(ctx: GameRuntimeContext): GameRuntime {
    const doc = ctx.container.ownerDocument;
    let skin: WordLinkSkinConfig = resolveWordLinkSkin(ctx.snapshot.skin);

    const root = doc.createElement("div");
    root.dataset["engine"] = "word-link";
    root.style.cssText =
      "width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px 14px;box-sizing:border-box;user-select:none;";

    const hintBadge = doc.createElement("div");
    hintBadge.dataset["role"] = "hint-badge";

    const slotsRow = doc.createElement("div");
    slotsRow.dataset["role"] = "answer-slots";
    slotsRow.style.cssText =
      "display:flex;align-items:center;justify-content:center;gap:8px;";

    const gridFrame = doc.createElement("div");
    gridFrame.dataset["role"] = "bamboo-grid";

    const statusLine = doc.createElement("div");
    statusLine.dataset["role"] = "status-line";
    statusLine.style.cssText = "font-size:12px;font-weight:700;text-align:center;";

    const sync = () => {
      const entry = ctrl.currentVerse();
      const verseChars = [...entry.verse];

      hintBadge.textContent = `飞花提示 · ${entry.hint}`;
      hintBadge.style.cssText = `max-width:304px;padding:6px 14px;border-radius:999px;background:rgba(25,11,4,0.86);border:1px solid ${skin.accentColor}99;color:${skin.accentColor};font-size:11px;font-weight:800;text-align:center;box-shadow:0 6px 16px rgba(0,0,0,0.34);`;

      slotsRow.textContent = "";
      for (let i = 0; i < WORD_VERSE_LENGTH; i += 1) {
        const revealed = i < ctrl.progress;
        const isCurrent = i === ctrl.progress;
        const slot = doc.createElement("div");
        slot.dataset["slotIndex"] = String(i);
        slot.textContent = revealed ? verseChars[i]! : isCurrent ? "·" : "";
        slot.style.cssText = `width:44px;height:44px;border-radius:12px;border:${revealed ? `2px solid ${skin.accentColor}` : isCurrent ? `2px dashed ${skin.accentColor}` : `1px solid ${skin.themePrimary}88`};background:${revealed ? `linear-gradient(145deg,${skin.themePrimary},${skin.themeBgTop})` : "rgba(25,11,4,0.78)"};color:${revealed ? "#FFFBEB" : skin.accentColor};font-size:21px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:${revealed ? `0 0 12px ${skin.accentColor}55` : "none"};`;
        slotsRow.appendChild(slot);
      }

      gridFrame.style.cssText = `display:grid;grid-template-columns:repeat(3,76px);grid-template-rows:repeat(3,76px);gap:10px;padding:12px;border-radius:20px;background:linear-gradient(160deg,${skin.themeBgTop}EE,${skin.themeBgBottom}F6);border:2px solid ${skin.themePrimary};box-shadow:0 16px 32px rgba(0,0,0,0.48);`;
      gridFrame.textContent = "";

      for (const tile of ctrl.tiles) {
        const isWrong = ctrl.wrongTileIndex === tile.index;
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.dataset["tileIndex"] = String(tile.index);
        btn.dataset["char"] = tile.char;
        btn.disabled = tile.used;
        btn.textContent = tile.char;
        btn.setAttribute("aria-label", `竹简文字${tile.char}`);

        btn.style.cssText = tile.used
          ? `width:76px;height:76px;border-radius:14px;border:1px solid ${skin.themePrimary}44;background:rgba(25,11,4,0.45);color:rgba(254,240,138,0.28);font-size:28px;font-weight:900;cursor:default;display:flex;align-items:center;justify-content:center;`
          : isWrong
            ? `width:76px;height:76px;border-radius:14px;border:2px solid #FB7185;background:linear-gradient(165deg,rgba(159,18,57,0.72),rgba(69,26,3,0.92));color:#FECDD3;font-size:28px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px rgba(251,113,133,0.55);`
            : `width:76px;height:76px;border-radius:14px;border:2px solid ${skin.accentColor}CC;background:linear-gradient(165deg,${skin.themePrimary}E6,${skin.themeBgTop}FA);color:${skin.accentColor};font-size:28px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 16px rgba(0,0,0,0.38),inset 0 2px 6px rgba(254,240,138,0.26);`;

        if (!tile.used) {
          btn.addEventListener("click", () => ctrl.tapTile(tile.index));
        }
        gridFrame.appendChild(btn);
      }

      statusLine.textContent = `${ctrl.statusMessage} · 已成 ${ctrl.clearedVerses} 句`;
      statusLine.style.color = skin.accentColor;
    };

    const ctrl = new WordLinkController(
      ctx.snapshot.rules.gameDurationSec ?? 40,
      (e) => ctx.emit(e),
      sync,
    );

    root.appendChild(hintBadge);
    root.appendChild(slotsRow);
    root.appendChild(gridFrame);
    root.appendChild(statusLine);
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
        skin = resolveWordLinkSkin(nextSkin);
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
  DEFAULT_WORD_LINK_SKIN,
  engineParamsSchema,
  resolveWordLinkSkin,
  wordLinkEngineParamsSchema,
  wordLinkManifest,
  type WordLinkEngineParams,
  type WordLinkSkinConfig,
};
