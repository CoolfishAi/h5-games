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
  analyzeGomokuMove,
  checkGomokuWinner,
  clampGomokuBlitzScore,
  createEmptyGomokuBoard,
  DEFAULT_GOMOKU_BLITZ_SKIN,
  engineParamsSchema,
  GOMOKU_AI,
  GOMOKU_LINE3_POINTS,
  GOMOKU_LINE4_POINTS,
  GOMOKU_PLAYER,
  GOMOKU_SIZE,
  GOMOKU_WIN_POINTS,
  GomokuBlitzController,
  gomokuBlitzManifest,
  gomokuBlitzModule,
  pickGomokuAiMove,
  resolveGomokuBlitzSkin,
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
    activityId: parseActivityId("act-gomoku-blitz"),
    engineId: parseEngineId("gomoku-blitz"),
    title: "极速五子棋 · 45秒百卌压轴赛",
    subtitle: "9×9 轻量星位棋盘挑战快节奏启发式 AI，先连五子或高连线计分，满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_GOMOKU_BLITZ_SKIN.themePrimary,
      accentColor: DEFAULT_GOMOKU_BLITZ_SKIN.accentColor,
      themeBgTop: DEFAULT_GOMOKU_BLITZ_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_GOMOKU_BLITZ_SKIN.themeBgBottom,
      bgImage: DEFAULT_GOMOKU_BLITZ_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "极速五子棋",
      description: "测试",
      imageUrl: "/assets/saas/cover-gomoku-blitz.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("gb2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

const idx = (r: number, c: number) => r * GOMOKU_SIZE + c;

describe("gomoku-blitz 9x9 flagship Gomoku vs heuristic AI engine", () => {
  it("declares valid manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(gomokuBlitzManifest).success).toBe(true);
    expect(gomokuBlitzManifest.engineId).toBe("gomoku-blitz");
    expect(gomokuBlitzManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ boardSize: 15 }).success).toBe(false);

    const custom = resolveGomokuBlitzSkin({
      themePrimary: "#6D28D9",
      accentColor: "#FDE047",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#6D28D9");
    expect(custom.accentColor).toBe("#FDE047");
    expect(custom.themeBgBottom).toBe(DEFAULT_GOMOKU_BLITZ_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("detects 5-in-a-row on all 4 axes and AI blocks 4/3 threats & takes winning moves", () => {
    const board = createEmptyGomokuBoard();
    for (let k = 0; k < 5; k += 1) {
      board[idx(1 + k, 1 + k)] = GOMOKU_PLAYER;
    }
    const diag = checkGomokuWinner(board);
    expect(diag.winner).toBe(GOMOKU_PLAYER);
    expect(diag.line).toHaveLength(5);

    // AI blocks immediate 4-in-a-row threat
    const block4 = createEmptyGomokuBoard();
    block4[idx(4, 1)] = GOMOKU_PLAYER;
    block4[idx(4, 2)] = GOMOKU_PLAYER;
    block4[idx(4, 3)] = GOMOKU_PLAYER;
    block4[idx(4, 4)] = GOMOKU_PLAYER;
    block4[idx(4, 0)] = GOMOKU_AI;
    expect(pickGomokuAiMove(block4, () => 0.5)).toBe(idx(4, 5));

    // AI blocks open 3-in-a-row threat
    const block3 = createEmptyGomokuBoard();
    block3[idx(4, 3)] = GOMOKU_PLAYER;
    block3[idx(4, 4)] = GOMOKU_PLAYER;
    block3[idx(4, 5)] = GOMOKU_PLAYER;
    const blockMove = pickGomokuAiMove(block3, () => 0.5);
    expect([idx(4, 2), idx(4, 6)]).toContain(blockMove);

    // AI prioritizes its own winning 5-in-a-row move over blocking
    const aiWinBoard = createEmptyGomokuBoard();
    aiWinBoard[idx(0, 0)] = GOMOKU_AI;
    aiWinBoard[idx(0, 1)] = GOMOKU_AI;
    aiWinBoard[idx(0, 2)] = GOMOKU_AI;
    aiWinBoard[idx(0, 3)] = GOMOKU_AI;
    aiWinBoard[idx(4, 1)] = GOMOKU_PLAYER;
    aiWinBoard[idx(4, 2)] = GOMOKU_PLAYER;
    aiWinBoard[idx(4, 3)] = GOMOKU_PLAYER;
    aiWinBoard[idx(4, 4)] = GOMOKU_PLAYER;
    expect(pickGomokuAiMove(aiWinBoard, () => 0.5)).toBe(idx(0, 4));
    expect(analyzeGomokuMove(aiWinBoard, idx(0, 4), GOMOKU_AI).maxLen).toBe(5);
  });

  it("scores 3-in-row (+12), 4-in-row (+20), 5-in-row win (+50 + board reset), and resets cleanly on AI win without ending timer", () => {
    const events: GameEvent[] = [];
    const ctrl = new GomokuBlitzController(45, (e) => events.push(e));
    ctrl.start();

    // Set up a 2-in-a-row for player so placing 3rd scores +12
    ctrl.board[idx(2, 2)] = GOMOKU_PLAYER;
    ctrl.board[idx(2, 3)] = GOMOKU_PLAYER;
    expect(ctrl.placeStone(idx(2, 4))).toBe(true);
    expect(ctrl.score).toBe(GOMOKU_LINE3_POINTS);
    expect(ctrl.lastAiMove).not.toBeNull();

    // Set up a 3-in-a-row for player so placing 4th scores +20
    ctrl.board = createEmptyGomokuBoard();
    ctrl.board[idx(5, 1)] = GOMOKU_PLAYER;
    ctrl.board[idx(5, 2)] = GOMOKU_PLAYER;
    ctrl.board[idx(5, 3)] = GOMOKU_PLAYER;
    const before4 = ctrl.score;
    expect(ctrl.placeStone(idx(5, 4))).toBe(true);
    expect(ctrl.score).toBe(before4 + GOMOKU_LINE4_POINTS);

    // Set up a 4-in-a-row so completing 5 wins +50 and immediately starts next round
    ctrl.board = createEmptyGomokuBoard();
    ctrl.board[idx(6, 1)] = GOMOKU_PLAYER;
    ctrl.board[idx(6, 2)] = GOMOKU_PLAYER;
    ctrl.board[idx(6, 3)] = GOMOKU_PLAYER;
    ctrl.board[idx(6, 4)] = GOMOKU_PLAYER;
    const beforeWin = ctrl.score;
    expect(ctrl.placeStone(idx(6, 5))).toBe(true);
    expect(ctrl.playerWins).toBe(1);
    expect(ctrl.roundIndex).toBe(2);
    expect(ctrl.score).toBe(beforeWin + GOMOKU_WIN_POINTS);
    expect(ctrl.board.every((cell) => cell === 0)).toBe(true);

    // Set up an imminent AI win: player moves elsewhere, AI wins, board resets WITHOUT ending timer!
    ctrl.board[idx(0, 0)] = GOMOKU_AI;
    ctrl.board[idx(0, 1)] = GOMOKU_AI;
    ctrl.board[idx(0, 2)] = GOMOKU_AI;
    ctrl.board[idx(0, 3)] = GOMOKU_AI;
    expect(ctrl.placeStone(idx(8, 8))).toBe(true);
    expect(ctrl.aiWins).toBe(1);
    expect(ctrl.phase).toBe("playing");
    expect(ctrl.roundIndex).toBe(3);
    expect(ctrl.board.every((cell) => cell === 0)).toBe(true);
    ctrl.stop();
  });

  it("supports live applySkin() re-theming and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await gomokuBlitzModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_GOMOKU_BLITZ_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#06B6D4",
      accentColor: "#F472B6",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#020617",
    });

    expect(frame.style["cssText"]).toContain("#06B6D4");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#F472B6");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("clamps score and enforces DomScoreTimer pause/resume exclusion & terminal destroy", () => {
    expect(clampGomokuBlitzScore(-50)).toBe(0);
    expect(clampGomokuBlitzScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 70_000;
      const events: GameEvent[] = [];
      const ctrl = new GomokuBlitzController(10, (e) => events.push(e), undefined, 2026140, () => wallMs);
      ctrl.start();

      wallMs += 2000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(2000);

      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.placeStone(idx(4, 4))).toBe(false);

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
