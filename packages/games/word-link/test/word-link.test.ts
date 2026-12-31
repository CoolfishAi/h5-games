import { describe, expect, it } from "vitest";
import {
  GameEngineManifestSchema,
  parseActivityId,
  parseEngineId,
  parsePrizeId,
  type ActivitySnapshot,
  type GameEvent,
} from "@h5-games/contract";
import {
  buildShuffledBambooTiles,
  clampWordLinkScore,
  DEFAULT_WORD_LINK_SKIN,
  engineParamsSchema,
  resolveWordLinkSkin,
  verifyWordLinkVerse,
  WORD_CHAR_POINTS,
  WORD_LINK_VERSES,
  WORD_TILE_COUNT,
  WORD_VERSE_BONUS,
  WORD_VERSE_LENGTH,
  WordLinkController,
  wordLinkManifest,
  wordLinkModule,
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
  createElement(tag: string): StubEl;
  addEventListener(type: string, fn: (e?: unknown) => void): void;
  removeEventListener(type: string, fn: (e?: unknown) => void): void;
}

function createFakeDom(): { container: StubEl; findAll: (pred: (el: StubEl) => boolean) => StubEl[] } {
  const doc: StubDoc = {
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
    addEventListener() {},
    removeEventListener() {},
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
  return { container, findAll };
}

function makeSnapshot(durationSec = 40): ActivitySnapshot {
  return {
    activityId: parseActivityId("act-word-link"),
    engineId: parseEngineId("word-link"),
    title: "诗词飞花令接龙 · 40秒国风吟诵",
    subtitle: "从九宫竹简中按序点选经典吉祥诗句，满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_WORD_LINK_SKIN.themePrimary,
      accentColor: DEFAULT_WORD_LINK_SKIN.accentColor,
      themeBgTop: DEFAULT_WORD_LINK_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_WORD_LINK_SKIN.themeBgBottom,
      bgImage: DEFAULT_WORD_LINK_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "诗词飞花令接龙",
      description: "测试",
      imageUrl: "/assets/saas/cover-word-link.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("wl2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("word-link Chinese poetry DOM puzzle engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(wordLinkManifest).success).toBe(true);
    expect(wordLinkManifest.engineId).toBe("word-link");
    expect(wordLinkManifest.mode).toBe("score");
    expect(wordLinkManifest.logicalWidth).toBe(390);
    expect(wordLinkManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ verseCount: 12 }).success).toBe(false);

    const custom = resolveWordLinkSkin({
      themePrimary: "#D97706",
      accentColor: "#FFFBEB",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#D97706");
    expect(custom.accentColor).toBe("#FFFBEB");
    expect(custom.themeBgTop).toBe(DEFAULT_WORD_LINK_SKIN.themeBgTop);
    expect(custom.bgImage).toBe("");
  });

  it("validates all 12 curated 5-character verses have 9 completely distinct bamboo tiles", () => {
    expect(WORD_LINK_VERSES).toHaveLength(12);
    for (const entry of WORD_LINK_VERSES) {
      expect(verifyWordLinkVerse(entry)).toBe(true);
      const tiles = buildShuffledBambooTiles(entry, 12345);
      expect(tiles).toHaveLength(WORD_TILE_COUNT);
      const chars = new Set(tiles.map((t) => t.char));
      expect(chars.size).toBe(WORD_TILE_COUNT);
      for (const ch of [...entry.verse]) {
        expect(chars.has(ch)).toBe(true);
      }
    }
  });

  it("scores +8 per ordered character, resets combo on wrong tap, and awards +35 + combo on verse clear", () => {
    const events: GameEvent[] = [];
    const ctrl = new WordLinkController(40, (e) => events.push(e));
    ctrl.start();

    const firstVerse = [...ctrl.currentVerse().verse];
    // Tap first character correctly
    const firstTile = ctrl.tiles.find((t) => t.char === firstVerse[0])!;
    expect(ctrl.tapTile(firstTile.index)).toBe(true);
    expect(ctrl.score).toBe(WORD_CHAR_POINTS);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.progress).toBe(1);

    // Wrong tap resets combo and sets wrongTileIndex
    const wrongTile = ctrl.tiles.find((t) => !t.used && t.char !== firstVerse[1])!;
    expect(ctrl.tapTile(wrongTile.index)).toBe(false);
    expect(ctrl.combo).toBe(0);
    expect(ctrl.wrongTileIndex).toBe(wrongTile.index);
    expect(ctrl.progress).toBe(1);

    // Complete remaining 4 characters cleanly (combo reaches 4 -> comboBonus = (4-1)*2 = 6)
    for (let i = 1; i < WORD_VERSE_LENGTH; i += 1) {
      const target = ctrl.tiles.find((t) => !t.used && t.char === firstVerse[i])!;
      expect(ctrl.tapTile(target.index)).toBe(true);
    }

    expect(ctrl.clearedVerses).toBe(1);
    expect(ctrl.verseIndex).toBe(1);
    expect(ctrl.progress).toBe(0);
    expect(ctrl.score).toBe(5 * WORD_CHAR_POINTS + WORD_VERSE_BONUS + 6);
    ctrl.stop();
  });

  it("supports live applySkin re-theming and clean destroy()", async () => {
    const { container, findAll } = createFakeDom();
    const runtime = await wordLinkModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(40),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const grid = findAll((el) => el.dataset["role"] === "bamboo-grid")[0]!;
    expect(grid.style["cssText"]).toContain(DEFAULT_WORD_LINK_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#0F766E",
      accentColor: "#A7F3D0",
      themeBgTop: "#134E4A",
      themeBgBottom: "#042F2E",
    });

    expect(grid.style["cssText"]).toContain("#0F766E");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#A7F3D0");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
  });

  it("clamps score to [0, 2000] and emits progress + finish on timer end", () => {
    expect(clampWordLinkScore(-15)).toBe(0);
    expect(clampWordLinkScore(8888)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new WordLinkController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1996;
    const target = ctrl.tiles.find((t) => t.char === ctrl.expectedChar())!;
    ctrl.tapTile(target.index);
    expect(ctrl.score).toBe(2000);

    ctrl.tick(1050);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    const finish = events.find((e) => e.kind === "finish");
    expect(finish).toBeDefined();
    if (finish?.kind === "finish") {
      expect(finish.score).toBe(2000);
    }
    ctrl.stop();
  });

  it("enforces wall-clock deadline under throttled callbacks, excludes paused time, emits combo=0 on miss, and stays terminal after destroy()", () => {
    let wallMs = 50_000;
    const events: GameEvent[] = [];
    const ctrl = new WordLinkController(10, (e) => events.push(e), undefined, 202619, () => wallMs);
    ctrl.start();

    const firstTile = ctrl.tiles.find((t) => t.char === ctrl.expectedChar())!;
    expect(ctrl.tapTile(firstTile.index)).toBe(true);
    expect(ctrl.combo).toBe(1);

    const wrongTile = ctrl.tiles.find((t) => !t.used && t.char !== ctrl.expectedChar())!;
    expect(ctrl.tapTile(wrongTile.index)).toBe(false);
    expect(events[events.length - 1]).toEqual({ kind: "score", score: 8, delta: 0, combo: 0 });
    expect(ctrl.wrongTileIndex).toBe(wrongTile.index);

    wallMs += 3000;
    ctrl.pause();
    expect(ctrl.phase).toBe("paused");
    expect(ctrl.wrongTileIndex).toBeNull();
    expect(ctrl.elapsedMs).toBe(3000);
    wallMs += 30_000;
    expect(ctrl.tapTile(wrongTile.index)).toBe(false);

    ctrl.resume();
    expect(ctrl.phase).toBe("playing");

    wallMs += 8000;
    const nextTile = ctrl.tiles.find((t) => !t.used && t.char === ctrl.expectedChar())!;
    const scoreBeforeExpire = ctrl.score;
    expect(ctrl.tapTile(nextTile.index)).toBe(false);
    expect(ctrl.phase).toBe("ended");
    expect(ctrl.score).toBe(scoreBeforeExpire);
    expect(events.some((e) => e.kind === "finish")).toBe(true);

    ctrl.destroy();
    ctrl.start();
    expect(ctrl.phase).toBe("ended");
  });
});
