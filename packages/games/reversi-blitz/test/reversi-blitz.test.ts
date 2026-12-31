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
  applyReversiMove,
  chooseAiReversiMove,
  clampReversiScore,
  countReversiDiscs,
  createInitialReversiBoard,
  DEFAULT_REVERSI_BLITZ_SKIN,
  engineParamsSchema,
  getReversiFlips,
  getValidReversiMoves,
  REVERSI_FLIP_POINTS,
  REVERSI_TIE_BONUS,
  REVERSI_WIN_BONUS,
  ReversiBlitzController,
  reversiBlitzManifest,
  reversiBlitzModule,
  resolveReversiBlitzSkin,
  type ReversiCell,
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

function makeSnapshot(durationSec = 45): ActivitySnapshot {
  return {
    activityId: parseActivityId("act-reversi-blitz"),
    engineId: parseEngineId("reversi-blitz"),
    title: "极速黑白翻转棋 · 45秒智胜对弈",
    subtitle: "4×4 迷你翻转棋夹击翻盘，翻转金子连击满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_REVERSI_BLITZ_SKIN.themePrimary,
      accentColor: DEFAULT_REVERSI_BLITZ_SKIN.accentColor,
      themeBgTop: DEFAULT_REVERSI_BLITZ_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_REVERSI_BLITZ_SKIN.themeBgBottom,
      bgImage: DEFAULT_REVERSI_BLITZ_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "极速黑白翻转棋",
      description: "测试",
      imageUrl: "/assets/saas/cover-reversi-blitz.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("rb2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("reversi-blitz 4x4 DOM board engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(reversiBlitzManifest).success).toBe(true);
    expect(reversiBlitzManifest.engineId).toBe("reversi-blitz");
    expect(reversiBlitzManifest.mode).toBe("score");
    expect(reversiBlitzManifest.logicalWidth).toBe(390);
    expect(reversiBlitzManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ aiLevel: 2 }).success).toBe(false);

    const custom = resolveReversiBlitzSkin({
      themePrimary: "#059669",
      accentColor: "#FDE047",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#059669");
    expect(custom.accentColor).toBe("#FDE047");
    expect(custom.themeBgBottom).toBe(DEFAULT_REVERSI_BLITZ_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("computes exact 8-direction Othello flips and valid moves on 4x4 board", () => {
    const board = createInitialReversiBoard(0);
    expect(countReversiDiscs(board)).toEqual({ gold: 2, obsidian: 2, empty: 12 });

    // Initial legal moves for Gold (1) with (1,1)=2, (1,2)=1, (2,1)=1, (2,2)=2:
    // (0,1)=1 flips (1,1)=5; (1,0)=4 flips (1,1)=5; (2,3)=11 flips (2,2)=10; (3,2)=14 flips (2,2)=10
    const moves = getValidReversiMoves(board, 1);
    expect([...moves.keys()].sort((a, b) => a - b)).toEqual([1, 4, 11, 14]);
    expect(getReversiFlips(board, 0, 1)).toEqual([]);

    // Diagonal + orthogonal multi-flip check
    const customBoard: ReversiCell[] = [
      0, 2, 1, 0,
      2, 2, 0, 0,
      1, 0, 1, 0,
      0, 0, 0, 0,
    ];
    // Placing Gold at (0,0) flips (0,1)=1, (1,0)=4, and diagonal (1,1)=5!
    const flips = getReversiFlips(customBoard, 0, 1).sort((a, b) => a - b);
    expect(flips).toEqual([1, 4, 5]);
    const applied = applyReversiMove(customBoard, 0, 1)!;
    expect(applied.board[0]).toBe(1);
    expect(applied.board[1]).toBe(1);
    expect(applied.board[4]).toBe(1);
    expect(applied.board[5]).toBe(1);
    expect(chooseAiReversiMove(board)).not.toBeNull();
  });

  it("scores +12 per flipped disc + combo, handles AI replies, auto-passes, and awards win/tie bonus cleanly", () => {
    const events: GameEvent[] = [];
    const ctrl = new ReversiBlitzController(45, (e) => events.push(e), undefined, 0);
    ctrl.start();

    // First legal player move at index 1 flips 1 obsidian disc -> +12, then AI immediately replies (aiDelayMs=0)
    expect(ctrl.placePlayerDisc(1)).toBe(true);
    expect(ctrl.score).toBe(REVERSI_FLIP_POINTS);
    expect(ctrl.turn).toBe(1);

    // Test auto-pass when AI has no legal moves but player does
    // Row 0: [0, 2, 1, 1], Row 1..3 filled with 1 except index 0 and 15
    ctrl.board = [
      0, 2, 1, 1,
      1, 1, 1, 1,
      1, 1, 1, 1,
      1, 1, 2, 0,
    ];
    ctrl.turn = 1;
    ctrl.combo = 0;
    // Player plays 0 -> flips 1; AI has NO legal move left (only index 15 is empty, surrounded by 1s & 2 at 14 -> wait (3,2)=2,(3,1)=1 so 15 is valid for player, not AI!)
    expect(getValidReversiMoves(ctrl.board, 2).size).toBe(0);
    expect(ctrl.placePlayerDisc(0)).toBe(true);
    // AI auto-passed -> still player's turn!
    expect(ctrl.turn).toBe(1);
    expect(ctrl.statusMessage).toContain("连下");

    // Completing the board (index 15 flips 14) gives Gold 16:0 win -> +12 + comboBonus(3) + 45 win bonus and deals board 2!
    const scoreBeforeWin = ctrl.score;
    expect(ctrl.placePlayerDisc(15)).toBe(true);
    expect(ctrl.boardsWon).toBe(1);
    expect(ctrl.boardNumber).toBe(2);
    expect(ctrl.score).toBe(scoreBeforeWin + REVERSI_FLIP_POINTS + 3 + REVERSI_WIN_BONUS);
    expect(countReversiDiscs(ctrl.board)).toEqual({ gold: 2, obsidian: 2, empty: 12 });

    // Verify tie bonus (+20): 1 empty square at 0, placing Gold flips only (0,1) to make 8 Gold vs 8 Obsidian
    ctrl.board = [
      0, 2, 1, 2,
      2, 2, 1, 1,
      2, 2, 2, 1,
      2, 1, 1, 2,
    ];
    // Currently: Gold=6, Obsidian=9, Empty=1 -> playing 0 flips only 1 -> Gold=8, Obsidian=8!
    ctrl.turn = 1;
    ctrl.combo = 0;
    const scoreBeforeTie = ctrl.score;
    expect(ctrl.placePlayerDisc(0)).toBe(true);
    expect(ctrl.score).toBe(scoreBeforeTie + REVERSI_FLIP_POINTS + REVERSI_TIE_BONUS);
    expect(ctrl.boardNumber).toBe(3);
    ctrl.stop();
  });

  it("supports live applySkin re-theming and clean destroy()", async () => {
    const { container, findAll } = createFakeDom();
    const runtime = await reversiBlitzModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_REVERSI_BLITZ_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#06B6D4",
      accentColor: "#F97316",
      themeBgTop: "#083344",
      themeBgBottom: "#020617",
    });

    expect(frame.style["cssText"]).toContain("#06B6D4");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#F97316");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
  });

  it("clamps score to [0, 2000] and finishes cleanly when duration expires", () => {
    expect(clampReversiScore(-10)).toBe(0);
    expect(clampReversiScore(3500)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new ReversiBlitzController(1, (e) => events.push(e), undefined, 0);
    ctrl.start();
    ctrl.score = 1995;
    ctrl.placePlayerDisc(1);
    expect(ctrl.score).toBe(2000);

    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    const finish = events.find((e) => e.kind === "finish");
    expect(finish).toBeDefined();
    if (finish?.kind === "finish") {
      expect(finish.score).toBe(2000);
    }
    ctrl.stop();
  });

  it("enforces wall-clock deadline under throttled callbacks, avoids coincident-input drift, excludes paused time, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 60_000;
      const events: GameEvent[] = [];
      const ctrl = new ReversiBlitzController(10, (e) => events.push(e), undefined, 0, () => wallMs);
      ctrl.start();
      for (let i = 1; i <= 5; i += 1) {
        wallMs += 500;
        const firstMove = [...ctrl.getValidPlayerMoves().keys()][0];
        if (firstMove !== undefined) ctrl.placePlayerDisc(firstMove);
        vi.advanceTimersByTime(100);
      }
      expect(ctrl.elapsedMs).toBe(2500);

      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.placePlayerDisc(1)).toBe(false);

      ctrl.resume();
      wallMs += 2500;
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
