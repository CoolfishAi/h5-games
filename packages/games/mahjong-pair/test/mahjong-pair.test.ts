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
  clampMahjongPairScore,
  dealSolvableMahjongBoard,
  DEFAULT_MAHJONG_PAIR_SKIN,
  engineParamsSchema,
  findAvailableMahjongPairs,
  isMahjongTileFree,
  MAHJONG_CLEAR_BONUS,
  MAHJONG_COMBO_STEP,
  MAHJONG_LAYOUT_SLOTS,
  MAHJONG_PAIR_BASE,
  MAHJONG_PAIR_COUNT,
  MAHJONG_SYMBOLS,
  MAHJONG_TILE_COUNT,
  MahjongPairController,
  mahjongPairManifest,
  mahjongPairModule,
  resolveMahjongPairSkin,
  verifyMahjongSolvable,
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
    activityId: parseActivityId("act-mahjong-pair"),
    engineId: parseEngineId("mahjong-pair"),
    title: "国潮麻将连消 · 45秒双层清台",
    subtitle: "立体双层国潮麻将牌局，配对消除未压盖同花色麻将清台，满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_MAHJONG_PAIR_SKIN.themePrimary,
      accentColor: DEFAULT_MAHJONG_PAIR_SKIN.accentColor,
      themeBgTop: DEFAULT_MAHJONG_PAIR_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_MAHJONG_PAIR_SKIN.themeBgBottom,
      bgImage: DEFAULT_MAHJONG_PAIR_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "国潮麻将连消",
      description: "测试",
      imageUrl: "/assets/saas/cover-mahjong-pair.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("mp2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("mahjong-pair 2-layer Chinese Mahjong tile-matching engine", () => {
  it("declares valid manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(mahjongPairManifest).success).toBe(true);
    expect(mahjongPairManifest.engineId).toBe("mahjong-pair");
    expect(mahjongPairManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ layers: 3 }).success).toBe(false);

    const custom = resolveMahjongPairSkin({
      themePrimary: "#10B981",
      accentColor: "#FACC15",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#10B981");
    expect(custom.accentColor).toBe("#FACC15");
    expect(custom.themeBgBottom).toBe(DEFAULT_MAHJONG_PAIR_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("enforces uncovered + free-edge rules and deals 100% solvable 24-tile 2-layer layouts across seeds", () => {
    expect(MAHJONG_SYMBOLS).toHaveLength(MAHJONG_PAIR_COUNT);
    expect(MAHJONG_LAYOUT_SLOTS).toHaveLength(MAHJONG_TILE_COUNT);

    for (let s = 0; s < 100; s += 1) {
      const deal = dealSolvableMahjongBoard(2026139 + s * 7919);
      expect(verifyMahjongSolvable(deal)).toBe(true);
      expect(findAvailableMahjongPairs(deal.tiles).length).toBeGreaterThanOrEqual(1);

      // Layer 0 middle tiles covered by Layer 1 (e.g., row 1 col 0 -> id 4) must NOT be free initially
      expect(isMahjongTileFree(deal.tiles, 4)).toBe(false);
      // Layer 0 inner edge-blocked tile (row 0 col 1 -> id 1) must NOT be free initially
      expect(isMahjongTileFree(deal.tiles, 1)).toBe(false);
      // Layer 1 left edge tile (row 1 col 0 -> id 16) MUST be free initially
      expect(isMahjongTileFree(deal.tiles, 16)).toBe(true);
      // Layer 0 uncovered corner tile (row 0 col 0 -> id 0) MUST be free initially
      expect(isMahjongTileFree(deal.tiles, 0)).toBe(true);
    }
  });

  it("scores +15 + combo*4 on matches, awards +40 board clear bonus, and deals a fresh solvable board", () => {
    const events: GameEvent[] = [];
    const ctrl = new MahjongPairController(45, (e) => events.push(e), undefined, 2026139);
    ctrl.start();

    // Reject selecting covered tile (id 4 on layer 0 covered by layer 1)
    expect(ctrl.tapTile(4)).toBe(false);

    // Replay the guaranteed solution pairs of Deal 0
    const deal0 = dealSolvableMahjongBoard(2026139);
    let expectedScore = 0;
    for (let i = 0; i < deal0.solutionPairs.length; i += 1) {
      const [idA, idB] = deal0.solutionPairs[i]!;
      expect(ctrl.tapTile(idA)).toBe(true);
      expect(ctrl.tapTile(idB)).toBe(true);
      expectedScore += MAHJONG_PAIR_BASE + i * MAHJONG_COMBO_STEP;
    }
    expectedScore += MAHJONG_CLEAR_BONUS;

    expect(ctrl.clearedBoards).toBe(1);
    expect(ctrl.matchedPairs).toBe(MAHJONG_PAIR_COUNT);
    expect(ctrl.score).toBe(expectedScore);
    // Fresh board dealt immediately with 24 live tiles
    expect(ctrl.remainingTileCount()).toBe(MAHJONG_TILE_COUNT);
    expect(ctrl.hasAvailablePair).toBe(true);
    ctrl.stop();
  });

  it("supports reactive applySkin() and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await mahjongPairModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_MAHJONG_PAIR_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#DC2626",
      accentColor: "#F59E0B",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#1C0808",
    });

    expect(frame.style["cssText"]).toContain("#DC2626");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#F59E0B");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("clamps score and enforces DomScoreTimer pause/resume exclusion & terminal destroy", () => {
    expect(clampMahjongPairScore(-10)).toBe(0);
    expect(clampMahjongPairScore(5000)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 60_000;
      const events: GameEvent[] = [];
      const ctrl = new MahjongPairController(10, (e) => events.push(e), undefined, 2026139, () => wallMs);
      ctrl.start();

      wallMs += 2500;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(2500);

      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.tapTile(0)).toBe(false);

      ctrl.resume();
      wallMs += 2500;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(5000);

      ctrl.pause();
      ctrl.destroy();
      const before = events.length;
      ctrl.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events.length).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
