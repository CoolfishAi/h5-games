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
  CHESS_KNIGHT_BOARDS,
  ChessKnightController,
  chessKnightManifest,
  chessKnightModule,
  clampChessKnightScore,
  DEFAULT_CHESS_KNIGHT_SKIN,
  engineParamsSchema,
  getValidKnightMoves,
  isKnightStep,
  KNIGHT_BOARD_CLEAR_BONUS,
  KNIGHT_JUMP_POINTS,
  KNIGHT_TREASURE_POINTS,
  resolveChessKnightSkin,
  verifyKnightBoardSolvable,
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
    activityId: parseActivityId("act-chess-knight"),
    engineId: parseEngineId("chess-knight"),
    title: "骑士巡游夺宝 · 45秒百廿压轴赛",
    subtitle: "5×5 霓虹棋盘按日字格跃动收集皇冠，满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_CHESS_KNIGHT_SKIN.themePrimary,
      accentColor: DEFAULT_CHESS_KNIGHT_SKIN.accentColor,
      themeBgTop: DEFAULT_CHESS_KNIGHT_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_CHESS_KNIGHT_SKIN.themeBgBottom,
      bgImage: DEFAULT_CHESS_KNIGHT_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "骑士巡游夺宝",
      description: "测试",
      imageUrl: "/assets/saas/cover-chess-knight.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("ck2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("chess-knight 5x5 DOM tactical puzzle engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(chessKnightManifest).success).toBe(true);
    expect(chessKnightManifest.engineId).toBe("chess-knight");
    expect(chessKnightManifest.mode).toBe("score");
    expect(chessKnightManifest.logicalWidth).toBe(390);
    expect(chessKnightManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ boardSize: 8 }).success).toBe(false);

    const custom = resolveChessKnightSkin({
      themePrimary: "#6D28D9",
      accentColor: "#FDE047",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#6D28D9");
    expect(custom.accentColor).toBe("#FDE047");
    expect(custom.themeBgBottom).toBe(DEFAULT_CHESS_KNIGHT_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("verifies all 6 curated 5x5 knight boards have 100% solvable L-move treasure chains", () => {
    expect(CHESS_KNIGHT_BOARDS).toHaveLength(6);
    expect(isKnightStep(12, 1)).toBe(true);
    expect(isKnightStep(12, 13)).toBe(false);
    expect(getValidKnightMoves(12, new Set([12]))).toEqual([1, 3, 5, 9, 15, 19, 21, 23]);

    for (const def of CHESS_KNIGHT_BOARDS) {
      expect(def.treasures.length).toBeGreaterThanOrEqual(5);
      expect(def.treasures.length).toBeLessThanOrEqual(6);
      expect(verifyKnightBoardSolvable(def)).toBe(true);
    }
  });

  it("scores jumps +10, treasures +20 + combo, clears all 6 boards with +60 bonus, and prevents reset farming", () => {
    const events: GameEvent[] = [];
    const ctrl = new ChessKnightController(45, (e) => events.push(e));
    ctrl.start();

    // Reject non-L move
    expect(ctrl.moveTo(13)).toBe(false);

    // Jump to first treasure on Board 1 (12 -> 1), then reset board and re-jump: must not double-score!
    expect(ctrl.moveTo(1)).toBe(true);
    expect(ctrl.score).toBe(KNIGHT_JUMP_POINTS + KNIGHT_TREASURE_POINTS);
    expect(ctrl.moveTo(12)).toBe(false); // already visited

    expect(ctrl.resetCurrentBoard()).toBe(true);
    expect(ctrl.knightPos).toBe(12);
    expect(ctrl.combo).toBe(0);
    expect(ctrl.moveTo(1)).toBe(true);
    expect(ctrl.score).toBe(KNIGHT_JUMP_POINTS + KNIGHT_TREASURE_POINTS);

    // Finish Board 1 via remaining solutionPath steps
    const b1 = CHESS_KNIGHT_BOARDS[0]!;
    for (const step of b1.solutionPath.slice(2)) {
      expect(ctrl.moveTo(step)).toBe(true);
    }
    expect(ctrl.clearedBoards).toBe(1);
    expect(ctrl.boardIndex).toBe(1);

    // Complete Boards 2..6 along verified solutionPath
    for (let b = 1; b < CHESS_KNIGHT_BOARDS.length; b += 1) {
      const def = CHESS_KNIGHT_BOARDS[b]!;
      const beforeClear = ctrl.score;
      for (const step of def.solutionPath.slice(1)) {
        expect(ctrl.moveTo(step)).toBe(true);
      }
      expect(ctrl.clearedBoards).toBe(b + 1);
      expect(ctrl.score).toBeGreaterThanOrEqual(
        beforeClear +
          (def.solutionPath.length - 1) * KNIGHT_JUMP_POINTS +
          def.treasures.length * KNIGHT_TREASURE_POINTS +
          KNIGHT_BOARD_CLEAR_BONUS,
      );
    }
    ctrl.stop();
  });

  it("supports live applySkin re-theming and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await chessKnightModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_CHESS_KNIGHT_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#2563EB",
      accentColor: "#34D399",
      themeBgTop: "#172554",
      themeBgBottom: "#020617",
    });

    expect(frame.style["cssText"]).toContain("#2563EB");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#34D399");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("clamps score to [0, 2000] and emits progress + finish on timer end", () => {
    expect(clampChessKnightScore(-100)).toBe(0);
    expect(clampChessKnightScore(9999)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new ChessKnightController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1995;
    ctrl.moveTo(1);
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
      let wallMs = 30_000;
      const events: GameEvent[] = [];
      const ctrl = new ChessKnightController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();
      for (let i = 1; i <= 5; i += 1) {
        wallMs += 500;
        ctrl.resetCurrentBoard();
        vi.advanceTimersByTime(100);
      }
      expect(ctrl.elapsedMs).toBe(2500);

      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.moveTo(1)).toBe(false);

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
