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
  applyXiangqiMove,
  areGeneralsFacing,
  buildXiangqiBoard,
  clampXiangqiEndgameScore,
  DEFAULT_XIANGQI_ENDGAME_SKIN,
  engineParamsSchema,
  findMateInOneMoves,
  getLegalXiangqiMovesForPiece,
  isSideInCheck,
  isXiangqiCheckmate,
  resolveXiangqiEndgameSkin,
  XIANGQI_ENDGAME_PUZZLES,
  XIANGQI_SOLVE_BASE_POINTS,
  XiangqiEndgameController,
  xiangqiEndgameManifest,
  xiangqiEndgameModule,
  xqIndex,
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
    activityId: parseActivityId("act-xiangqi-endgame"),
    engineId: parseEngineId("xiangqi-endgame"),
    title: "象棋残局破阵 · 45秒绝杀闯关",
    subtitle: "5×6 九宫楚汉残局一步绝杀闯关",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_XIANGQI_ENDGAME_SKIN.themePrimary,
      accentColor: DEFAULT_XIANGQI_ENDGAME_SKIN.accentColor,
      themeBgTop: DEFAULT_XIANGQI_ENDGAME_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_XIANGQI_ENDGAME_SKIN.themeBgBottom,
      bgImage: DEFAULT_XIANGQI_ENDGAME_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "象棋残局破阵",
      description: "测试",
      imageUrl: "/assets/saas/cover-xiangqi-endgame.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("xq5-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("xiangqi-endgame 5x6 Chinese Chess mate-in-1 engine", () => {
  it("declares valid manifest, strict empty params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(xiangqiEndgameManifest).success).toBe(true);
    expect(xiangqiEndgameManifest.engineId).toBe("xiangqi-endgame");
    expect(xiangqiEndgameManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const custom = resolveXiangqiEndgameSkin({
      themePrimary: "#B45309",
      accentColor: "#FEF08A",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#B45309");
    expect(custom.accentColor).toBe("#FEF08A");
    expect(custom.themeBgBottom).toBe(DEFAULT_XIANGQI_ENDGAME_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("enforces authentic Xiangqi rules: horse-leg blocking, cannon screen jump, and facing generals", () => {
    // 1. Horse-leg blocking (蹩马腿)
    const horseBoard = buildXiangqiBoard([
      { side: "black", type: "K", row: 0, col: 2 },
      { side: "red", type: "K", row: 5, col: 1 },
      { side: "red", type: "N", row: 3, col: 2 },
      { side: "black", type: "P", row: 2, col: 2 }, // blocks upward leg
    ]);
    const horseMoves = getLegalXiangqiMovesForPiece(horseBoard, xqIndex(3, 2));
    expect(horseMoves).not.toContain(xqIndex(1, 1));
    expect(horseMoves).not.toContain(xqIndex(1, 3));
    expect(horseMoves).toContain(xqIndex(2, 0));
    expect(horseMoves).toContain(xqIndex(2, 4));

    // 2. Cannon screen-jump capture (隔山打牛)
    const cannonBoard = buildXiangqiBoard([
      { side: "black", type: "K", row: 0, col: 1 },
      { side: "red", type: "K", row: 5, col: 3 },
      { side: "red", type: "C", row: 4, col: 2 },
      { side: "black", type: "P", row: 2, col: 2 }, // screen
      { side: "black", type: "P", row: 0, col: 2 }, // capture target behind screen
    ]);
    const cannonMoves = getLegalXiangqiMovesForPiece(cannonBoard, xqIndex(4, 2));
    expect(cannonMoves).toContain(xqIndex(0, 2)); // capture over screen
    expect(cannonMoves).not.toContain(xqIndex(2, 2)); // cannot directly capture screen
    expect(cannonMoves).toContain(xqIndex(3, 2)); // normal slide before screen
    expect(cannonMoves).not.toContain(xqIndex(1, 2)); // cannot slide to empty behind screen

    // 3. Facing Generals rule (將帥照面): pinned piece cannot vacate column
    const facingBoard = buildXiangqiBoard([
      { side: "black", type: "K", row: 0, col: 2 },
      { side: "red", type: "K", row: 5, col: 2 },
      { side: "red", type: "P", row: 2, col: 2 }, // screens generals
    ]);
    expect(areGeneralsFacing(facingBoard)).toBe(false);
    const pawnMoves = getLegalXiangqiMovesForPiece(facingBoard, xqIndex(2, 2));
    expect(pawnMoves).toEqual([xqIndex(1, 2)]); // sideways would expose generals!
  });

  it("verifies all 6 curated endgame puzzles are valid, not initially in check, and solvable in 1 move", () => {
    expect(XIANGQI_ENDGAME_PUZZLES).toHaveLength(6);
    for (const puzzle of XIANGQI_ENDGAME_PUZZLES) {
      const board = buildXiangqiBoard(puzzle.pieces);
      expect(isSideInCheck(board, "black")).toBe(false);
      expect(isSideInCheck(board, "red")).toBe(false);

      const mates = findMateInOneMoves(board);
      const solFrom = xqIndex(puzzle.solution.fromRow, puzzle.solution.fromCol);
      const solTo = xqIndex(puzzle.solution.toRow, puzzle.solution.toCol);
      expect(mates.some((m) => m.from === solFrom && m.to === solTo)).toBe(true);

      const after = applyXiangqiMove(board, solFrom, solTo);
      expect(isXiangqiCheckmate(after, "black")).toBe(true);
    }
  });

  it("solves all 6 puzzles with combo scoring, cycles cleanly, resets combo on wrong move/hint", () => {
    const events: GameEvent[] = [];
    const ctrl = new XiangqiEndgameController(45, (e) => events.push(e));
    ctrl.start();

    // Test wrong legal move resets combo without mutating board
    const p0 = XIANGQI_ENDGAME_PUZZLES[0]!;
    expect(ctrl.tapSquare(xqIndex(4, 0))).toBe(true);
    expect(ctrl.tapSquare(xqIndex(3, 0))).toBe(true); // legal non-mate rook move
    expect(ctrl.solvedCount).toBe(0);
    expect(ctrl.score).toBe(0);
    expect(ctrl.board[xqIndex(4, 0)]?.type).toBe("R"); // puzzle preserved!

    // Solve all 6 puzzles cleanly
    let expectedScore = 0;
    for (let i = 0; i < XIANGQI_ENDGAME_PUZZLES.length; i += 1) {
      const def = XIANGQI_ENDGAME_PUZZLES[i]!;
      const from = xqIndex(def.solution.fromRow, def.solution.fromCol);
      const to = xqIndex(def.solution.toRow, def.solution.toCol);
      expect(ctrl.tapSquare(from)).toBe(true);
      expect(ctrl.tapSquare(to)).toBe(true);
      const comboBonus = Math.min(25, i * 5);
      expectedScore += XIANGQI_SOLVE_BASE_POINTS + comboBonus;
      expect(ctrl.solvedCount).toBe(i + 1);
      expect(ctrl.score).toBe(expectedScore);
    }

    // Cycles back to puzzle 0 and hint highlights solution + resets combo
    expect(ctrl.puzzleIndex).toBe(0);
    expect(ctrl.combo).toBe(6);
    expect(ctrl.requestHint()).toBe(true);
    expect(ctrl.combo).toBe(0);
    expect(ctrl.hintMove).toEqual({
      from: xqIndex(p0.solution.fromRow, p0.solution.fromCol),
      to: xqIndex(p0.solution.toRow, p0.solution.toCol),
    });
    ctrl.stop();
  });

  it("supports live applySkin() updates and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await xiangqiEndgameModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_XIANGQI_ENDGAME_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#B45309",
      accentColor: "#FEF08A",
      themeBgTop: "#451A03",
      themeBgBottom: "#170A04",
    });

    expect(frame.style["cssText"]).toContain("#B45309");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#FEF08A");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("enforces rush-expiry syncClock(), pause/resume exclusion, score clamping, and terminal destroy", () => {
    expect(clampXiangqiEndgameScore(-10)).toBe(0);
    expect(clampXiangqiEndgameScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 10_000;
      const events: GameEvent[] = [];
      const ctrl = new XiangqiEndgameController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      // Pause excludes wall-clock time
      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(3000);

      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.tapSquare(xqIndex(4, 0))).toBe(false);

      ctrl.resume();
      // Rush-expiry: wall clock jumps past 10s deadline BEFORE interval ticks
      wallMs += 8000;
      expect(ctrl.tapSquare(xqIndex(4, 0))).toBe(false);
      expect(ctrl.phase).toBe("ended");
      expect(ctrl.score).toBe(0);
      expect(events.some((e) => e.kind === "finish" && e.score === 0)).toBe(true);

      // Destroy while paused permanently blocks resume
      const ctrl2 = new XiangqiEndgameController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl2.start();
      ctrl2.pause();
      ctrl2.destroy();
      const countBefore = events.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events.length).toBe(countBefore);
    } finally {
      vi.useRealTimers();
    }
  });
});
