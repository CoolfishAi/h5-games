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
  applyHexClusterMerge,
  clampHexMergeScore,
  DEFAULT_HEX_MERGE_SKIN,
  engineParamsSchema,
  findHexCluster,
  generateSolvableHexBoard,
  hasMergeableHexCluster,
  HEX_CELL_COUNT,
  HEX_CELLS,
  HEX_NEIGHBORS,
  HEX_ROWS,
  HexMergeController,
  hexMergeManifest,
  hexMergeModule,
  resolveHexMergeSkin,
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
    activityId: parseActivityId("act-hex-merge"),
    engineId: parseEngineId("hex-merge"),
    title: "蜂巢六边合成 · 45秒宝石升阶赛",
    subtitle: "19 格六边形蜂巢盘点击同阶连通块合成升阶宝石，满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_HEX_MERGE_SKIN.themePrimary,
      accentColor: DEFAULT_HEX_MERGE_SKIN.accentColor,
      themeBgTop: DEFAULT_HEX_MERGE_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_HEX_MERGE_SKIN.themeBgBottom,
      bgImage: DEFAULT_HEX_MERGE_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "蜂巢六边合成",
      description: "测试",
      imageUrl: "/assets/saas/cover-hex-merge.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("hm2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("hex-merge 19-cell honeycomb merge engine", () => {
  it("declares valid manifest, strict empty params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(hexMergeManifest).success).toBe(true);
    expect(hexMergeManifest.engineId).toBe("hex-merge");
    expect(hexMergeManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ radius: 3 }).success).toBe(false);

    const custom = resolveHexMergeSkin({
      themePrimary: "#D97706",
      accentColor: "#22D3EE",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#D97706");
    expect(custom.accentColor).toBe("#22D3EE");
    expect(custom.themeBgBottom).toBe(DEFAULT_HEX_MERGE_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("builds a 19-cell radius-2 honeycomb (3-4-5-4-3) with symmetric 6-way axial neighbors", () => {
    expect(HEX_CELLS).toHaveLength(HEX_CELL_COUNT);
    expect(HEX_ROWS.map((r) => r.length)).toEqual([3, 4, 5, 4, 3]);
    expect(HEX_NEIGHBORS[9]).toHaveLength(6);
    expect(HEX_NEIGHBORS[0]).toHaveLength(3);
    for (let i = 0; i < HEX_CELL_COUNT; i += 1) {
      for (const n of HEX_NEIGHBORS[i]!) {
        expect(HEX_NEIGHBORS[n]).toContain(i);
      }
    }
  });

  it("performs BFS cluster merge, refills vacated cells, detects deadlock, and guarantees solvable deals", () => {
    const fixedBoard = Array.from({ length: HEX_CELL_COUNT }, (_, i) => i + 10);
    expect(hasMergeableHexCluster(fixedBoard)).toBe(false);

    // Build a 3-cell tier-2 cluster around center (9, 10, 4)
    fixedBoard[9] = 2;
    fixedBoard[10] = 2;
    fixedBoard[4] = 2;
    expect(hasMergeableHexCluster(fixedBoard)).toBe(true);
    expect(findHexCluster(fixedBoard, 9)).toEqual([4, 9, 10]);

    const outcome = applyHexClusterMerge(fixedBoard, 9, () => 0.1);
    expect(outcome.merged).toBe(true);
    expect(outcome.mergedFromTier).toBe(2);
    expect(outcome.mergedToTier).toBe(3);
    expect(outcome.board[9]).toBe(3);
    expect(outcome.board[10]).toBe(1);
    expect(outcome.board[4]).toBe(1);
    expect(outcome.basePoints).toBe(2 * 3 * 5);

    // Singleton cell cannot merge
    const singleton = applyHexClusterMerge(fixedBoard, 0, () => 0.1);
    expect(singleton.merged).toBe(false);

    // Solvable generator always produces at least one valid pair even with extreme RNG
    const board = generateSolvableHexBoard(() => 0.99);
    expect(board).toHaveLength(HEX_CELL_COUNT);
    expect(hasMergeableHexCluster(board)).toBe(true);
  });

  it("scores merges with combo bonuses and handles deadlock shuffle without losing score", () => {
    const events: GameEvent[] = [];
    const ctrl = new HexMergeController(45, (e) => events.push(e));
    ctrl.start();

    const firstMergeable = ctrl.board.findIndex((_, idx) => findHexCluster(ctrl.board, idx).length >= 2);
    expect(firstMergeable).toBeGreaterThanOrEqual(0);
    const expectedTier = ctrl.board[firstMergeable]!;
    const expectedSize = findHexCluster(ctrl.board, firstMergeable).length;

    expect(ctrl.tapCell(firstMergeable)).toBe(true);
    expect(ctrl.score).toBe(expectedTier * expectedSize * 5);
    expect(ctrl.combo).toBe(1);
    expect(ctrl.mergesCount).toBe(1);

    // Force a deadlock state and verify shuffleBoard keeps combo intact when deadlocked
    ctrl.board = Array.from({ length: HEX_CELL_COUNT }, (_, i) => i + 20);
    ctrl.hasAvailableMove = false;
    const scoreBeforeShuffle = ctrl.score;
    expect(ctrl.shuffleBoard()).toBe(true);
    expect(ctrl.hasAvailableMove).toBe(true);
    expect(ctrl.score).toBe(scoreBeforeShuffle);
    expect(ctrl.combo).toBe(1);

    // Manual shuffle when moves exist resets combo
    expect(ctrl.shuffleBoard()).toBe(true);
    expect(ctrl.combo).toBe(0);
    ctrl.stop();
  });

  it("supports reactive applySkin() and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await hexMergeModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_HEX_MERGE_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#10B981",
      accentColor: "#F472B6",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
    });

    expect(frame.style["cssText"]).toContain("#10B981");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#F472B6");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("clamps score and enforces DomScoreTimer pause/resume exclusion & terminal destroy", () => {
    expect(clampHexMergeScore(-50)).toBe(0);
    expect(clampHexMergeScore(5000)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      const ctrl = new HexMergeController(10, (e) => events.push(e), undefined, 2026136, () => wallMs);
      ctrl.start();

      wallMs += 2000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(2000);

      ctrl.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.tapCell(9)).toBe(false);

      ctrl.resume();
      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(ctrl.phase).toBe("playing");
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
