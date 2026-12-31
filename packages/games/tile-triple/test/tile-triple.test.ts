import { describe, expect, it, vi } from "vitest";
import {
  GameEngineManifestSchema,
  parseActivityId,
  parseEngineId,
  parsePrizeId,
  type ActivitySnapshot,
  type GameEvent,
} from "@h5-games/contract";
import {
  clampTileTripleScore,
  dealTileTripleBoard,
  DEFAULT_TILE_TRIPLE_SKIN,
  engineParamsSchema,
  isTileTripleFree,
  resolveTileTripleSkin,
  TILE_TRIPLE_BOARD_COUNT,
  TILE_TRIPLE_CLEAR_BONUS,
  TILE_TRIPLE_MATCH_BASE,
  TILE_TRIPLE_SLOTS,
  TILE_TRIPLE_SYMBOLS,
  TILE_TRIPLE_TRAY_CAPACITY,
  TileTripleController,
  tileTripleManifest,
  tileTripleModule,
} from "../src/index.js";

interface StubEl {
  tagName: string;
  textContent: string;
  type: string;
  disabled: boolean;
  dataset: Record<string, string>;
  style: Record<string, string>;
  children: StubEl[];
  parentNode: StubEl | null;
  attributes: Record<string, string>;
  listeners: Record<string, Array<(e?: unknown) => void>>;
  ownerDocument: StubDoc;
  appendChild(child: StubEl): StubEl;
  remove(): void;
  setAttribute(k: string, v: string): void;
  addEventListener(type: string, fn: (e?: unknown) => void): void;
  removeEventListener(type: string, fn: (e?: unknown) => void): void;
}

interface StubDoc {
  listeners: Record<string, Array<(e?: unknown) => void>>;
  createElement(tag: string): StubEl;
  addEventListener(type: string, fn: (e?: unknown) => void): void;
  removeEventListener(type: string, fn: (e?: unknown) => void): void;
}

function createFakeDom(): { container: StubEl; doc: StubDoc; findAll: (pred: (el: StubEl) => boolean) => StubEl[] } {
  const doc: StubDoc = {
    listeners: {},
    createElement(tag: string): StubEl {
      const el: StubEl = {
        tagName: tag.toUpperCase(),
        textContent: "",
        type: "",
        disabled: false,
        dataset: {},
        style: { cssText: "" },
        children: [],
        parentNode: null,
        attributes: {},
        listeners: {},
        ownerDocument: doc,
        appendChild(child: StubEl) {
          child.parentNode = el;
          el.children.push(child);
          return child;
        },
        remove() {
          if (el.parentNode) {
            el.parentNode.children = el.parentNode.children.filter((c) => c !== el);
            el.parentNode = null;
          }
        },
        setAttribute(k: string, v: string) {
          el.attributes[k] = v;
        },
        addEventListener(type: string, fn: (e?: unknown) => void) {
          (el.listeners[type] ??= []).push(fn);
        },
        removeEventListener(type: string, fn: (e?: unknown) => void) {
          el.listeners[type] = (el.listeners[type] ?? []).filter((f) => f !== fn);
        },
      };
      let backingText = "";
      Object.defineProperty(el, "textContent", {
        get: () => backingText,
        set: (v: string) => {
          backingText = v;
          if (v === "") el.children = [];
        },
      });
      return el;
    },
    addEventListener(type: string, fn: (e?: unknown) => void) {
      (doc.listeners[type] ??= []).push(fn);
    },
    removeEventListener(type: string, fn: (e?: unknown) => void) {
      doc.listeners[type] = (doc.listeners[type] ?? []).filter((f) => f !== fn);
    },
  };
  const container = doc.createElement("div");
  const findAll = (pred: (el: StubEl) => boolean): StubEl[] => {
    const out: StubEl[] = [];
    const visit = (node: StubEl) => {
      if (pred(node)) out.push(node);
      for (const child of node.children) visit(child);
    };
    visit(container);
    return out;
  };
  return { container, doc, findAll };
}

function makeSnapshot(durationSec = 45): ActivitySnapshot {
  return {
    activityId: parseActivityId("act-tile-triple"),
    engineId: parseEngineId("tile-triple"),
    title: "国潮三消堆叠 · 45秒七槽清台",
    subtitle: "三层立体国潮叠牌与七格手牌槽自动三连消除",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_TILE_TRIPLE_SKIN.themePrimary,
      accentColor: DEFAULT_TILE_TRIPLE_SKIN.accentColor,
      themeBgTop: DEFAULT_TILE_TRIPLE_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_TILE_TRIPLE_SKIN.themeBgBottom,
      bgImage: DEFAULT_TILE_TRIPLE_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "国潮三消堆叠",
      description: "测试",
      imageUrl: "/assets/saas/cover-tile-triple.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("tp5-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("tile-triple 3-layer overlapping stack + 7-slot tray engine", () => {
  it("declares valid manifest, strict empty params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(tileTripleManifest).success).toBe(true);
    expect(tileTripleManifest.engineId).toBe("tile-triple");
    expect(tileTripleManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ traySize: 9 }).success).toBe(false);

    const custom = resolveTileTripleSkin({
      themePrimary: "#E11D48",
      accentColor: "#FEF08A",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#E11D48");
    expect(custom.accentColor).toBe("#FEF08A");
    expect(custom.themeBgBottom).toBe(DEFAULT_TILE_TRIPLE_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("deals 27-tile 3-layer boards with exact multiple-of-3 symbol counts and top-layer triple synergy", () => {
    expect(TILE_TRIPLE_SLOTS).toHaveLength(TILE_TRIPLE_BOARD_COUNT);
    expect(TILE_TRIPLE_SYMBOLS).toHaveLength(6);

    for (let seed = 100; seed < 120; seed += 1) {
      const board = dealTileTripleBoard(seed);
      expect(board).toHaveLength(TILE_TRIPLE_BOARD_COUNT);

      const counts = new Map<number, number>();
      for (const t of board) {
        counts.set(t.symbolIndex, (counts.get(t.symbolIndex) ?? 0) + 1);
      }
      for (const cnt of counts.values()) {
        expect(cnt % 3).toBe(0);
      }

      // Layer 2 (6 tiles) are free; Layer 1 & Layer 0 are blocked initially
      const freeTiles = board.filter((t) => isTileTripleFree(board, t.id));
      expect(freeTiles).toHaveLength(6);
      expect(freeTiles.every((t) => t.layer === 2)).toBe(true);

      // Guaranteed complete triple on Layer 2
      const topCounts = new Map<number, number>();
      for (const t of freeTiles) {
        topCounts.set(t.symbolIndex, (topCounts.get(t.symbolIndex) ?? 0) + 1);
      }
      expect(Math.max(...topCounts.values())).toBeGreaterThanOrEqual(3);
    }
  });

  it("blocks covered tiles, groups tray by symbol, auto-clears triples (+30 + combo), supports undo/shuffle, and handles full-clear + 7-slot penalty-free reset", () => {
    const events: GameEvent[] = [];
    const ctrl = new TileTripleController(45, (e) => events.push(e));
    ctrl.start();

    // Tapping a Layer 0 covered tile is rejected
    const covered = ctrl.tiles.find((t) => t.layer === 0)!;
    expect(ctrl.tapTile(covered.id)).toBe(false);

    // Find the guaranteed Layer 2 triple and match it!
    const topFree = ctrl.tiles.filter((t) => t.layer === 2);
    const symCounts = new Map<number, number[]>();
    for (const t of topFree) {
      (symCounts.get(t.symbolIndex) ?? (() => { const a: number[] = []; symCounts.set(t.symbolIndex, a); return a; })()).push(t.id);
    }
    const tripleIds = Array.from(symCounts.values()).find((ids) => ids.length === 3)!;

    expect(ctrl.tapTile(tripleIds[0]!)).toBe(true);
    expect(ctrl.trayIds).toHaveLength(1);
    // Test undo restores the tile cleanly
    expect(ctrl.undoLastPick()).toBe(true);
    expect(ctrl.trayIds).toHaveLength(0);

    // Pick all 3 -> auto-clears for +30!
    expect(ctrl.tapTile(tripleIds[0]!)).toBe(true);
    expect(ctrl.tapTile(tripleIds[1]!)).toBe(true);
    expect(ctrl.tapTile(tripleIds[2]!)).toBe(true);
    expect(ctrl.trayIds).toHaveLength(0);
    expect(ctrl.matchedTriples).toBe(1);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.score).toBe(TILE_TRIPLE_MATCH_BASE);

    // Verify full board clear awards +50 clear bonus and deals next board
    ctrl.tiles = ctrl.tiles.map((t, idx) =>
      idx < 3
        ? { ...t, layer: 2, gx: idx * 2, gy: 0, symbolIndex: 0, state: "board" }
        : { ...t, state: "cleared" },
    );
    ctrl.trayIds = [];
    const scoreBeforeClear = ctrl.score;
    expect(ctrl.tapTile(0)).toBe(true);
    expect(ctrl.tapTile(1)).toBe(true);
    expect(ctrl.tapTile(2)).toBe(true);
    expect(ctrl.clearedBoards).toBe(1);
    expect(ctrl.remainingBoardCount()).toBe(TILE_TRIPLE_BOARD_COUNT);
    expect(ctrl.score).toBe(
      scoreBeforeClear + TILE_TRIPLE_MATCH_BASE + 5 + TILE_TRIPLE_CLEAR_BONUS,
    );

    // Verify 7-slot overflow resets tray penalty-free with combo reset & fresh deal
    const scoreBeforeOverflow = ctrl.score;
    // Place 7 free non-tripling symbols (0,0,1,1,2,2,3) on Layer 2
    const overflowSyms = [0, 0, 1, 1, 2, 2, 3];
    ctrl.tiles = ctrl.tiles.map((t, idx) =>
      idx < 7
        ? { ...t, layer: 2, gx: idx * 2, gy: 0, symbolIndex: overflowSyms[idx]!, state: "board" }
        : { ...t, layer: 0, state: "board" },
    );
    ctrl.trayIds = [];
    for (let k = 0; k < TILE_TRIPLE_TRAY_CAPACITY - 1; k += 1) {
      expect(ctrl.tapTile(k)).toBe(true);
    }
    expect(ctrl.trayIds).toHaveLength(6);
    // 7th non-matching tile triggers penalty-free reset + fresh board
    expect(ctrl.tapTile(6)).toBe(true);
    expect(ctrl.trayIds).toHaveLength(0);
    expect(ctrl.combo).toBe(0);
    expect(ctrl.score).toBe(scoreBeforeOverflow);
    expect(ctrl.remainingBoardCount()).toBe(TILE_TRIPLE_BOARD_COUNT);

    // Shuffle preserves remaining count
    expect(ctrl.shuffleBoard()).toBe(true);
    expect(ctrl.remainingBoardCount()).toBe(TILE_TRIPLE_BOARD_COUNT);
    ctrl.stop();
  });

  it("supports live applySkin() updates and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await tileTripleModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_TILE_TRIPLE_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#E11D48",
      accentColor: "#FEF08A",
      themeBgTop: "#881337",
      themeBgBottom: "#220612",
    });

    expect(frame.style["cssText"]).toContain("#E11D48");
    const tray = findAll((el) => el.dataset["role"] === "tray-frame")[0]!;
    expect(tray.style["cssText"]).toContain("#FEF08A");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("enforces rush-expiry syncClock(), pause/resume exclusion, score clamping, and terminal destroy", () => {
    expect(clampTileTripleScore(-10)).toBe(0);
    expect(clampTileTripleScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 40_000;
      const events: GameEvent[] = [];
      const ctrl = new TileTripleController(10, (e) => events.push(e), undefined, 2026159, () => wallMs);
      ctrl.start();

      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(3000);

      const freeId = ctrl.tiles.find((t) => isTileTripleFree(ctrl.tiles, t.id))!.id;
      ctrl.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.tapTile(freeId)).toBe(false);

      ctrl.resume();
      // Rush-expiry: wall clock jumps past deadline BEFORE interval ticks
      wallMs += 8000;
      expect(ctrl.tapTile(freeId)).toBe(false);
      expect(ctrl.phase).toBe("ended");
      expect(ctrl.trayIds).toHaveLength(0);
      expect(events.some((e) => e.kind === "finish" && e.score === 0)).toBe(true);

      const ctrl2 = new TileTripleController(10, (e) => events.push(e), undefined, 2026159, () => wallMs);
      ctrl2.start();
      ctrl2.pause();
      ctrl2.destroy();
      const before = events.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events.length).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
