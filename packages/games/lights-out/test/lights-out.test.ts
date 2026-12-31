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
  clampLightsOutScore,
  computeLightsOutEfficiencyBonus,
  DEFAULT_LIGHTS_OUT_SKIN,
  engineParamsSchema,
  generateLightsOutPuzzle,
  getLightsOutCrossIndices,
  isLightsOutSolved,
  LIGHTS_OUT_CLEAR_BONUS,
  LIGHTS_OUT_PAR_BONUS,
  LightsOutController,
  lightsOutManifest,
  lightsOutModule,
  resolveLightsOutSkin,
  toggleLightsOutBoard,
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
    activityId: parseActivityId("act-lights-out"),
    engineId: parseEngineId("lights-out"),
    title: "霓虹点灯大师 · 45秒全亮通关",
    subtitle: "轻触切换十字相邻霓虹灯泡，点亮全部灯珠满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_LIGHTS_OUT_SKIN.themePrimary,
      accentColor: DEFAULT_LIGHTS_OUT_SKIN.accentColor,
      themeBgTop: DEFAULT_LIGHTS_OUT_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_LIGHTS_OUT_SKIN.themeBgBottom,
      bgImage: DEFAULT_LIGHTS_OUT_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "霓虹点灯大师",
      description: "测试",
      imageUrl: "/assets/saas/cover-lights-out.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("lo2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("lights-out DOM puzzle engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(lightsOutManifest).success).toBe(true);
    expect(lightsOutManifest.engineId).toBe("lights-out");
    expect(lightsOutManifest.mode).toBe("score");
    expect(lightsOutManifest.logicalWidth).toBe(390);
    expect(lightsOutManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ gridSize: 5 }).success).toBe(false);

    const custom = resolveLightsOutSkin({
      themePrimary: "#EA580C",
      accentColor: "#22D3EE",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#EA580C");
    expect(custom.accentColor).toBe("#22D3EE");
    expect(custom.themeBgTop).toBe(DEFAULT_LIGHTS_OUT_SKIN.themeBgTop);
    expect(custom.bgImage).toBe("");
  });

  it("generates 100% mathematically solvable 3x3 and 4x4 boards via reverse toggles", () => {
    // Orthogonal cross check on 3x3
    expect(getLightsOutCrossIndices(3, 0).sort((a, b) => a - b)).toEqual([0, 1, 3]);
    expect(getLightsOutCrossIndices(3, 4).sort((a, b) => a - b)).toEqual([1, 3, 4, 5, 7]);

    for (let level = 0; level < 10; level += 1) {
      const puzzle = generateLightsOutPuzzle(level);
      expect(puzzle.size).toBe(level < 2 ? 3 : 4);
      expect(puzzle.initialBoard).toHaveLength(puzzle.size * puzzle.size);
      expect(isLightsOutSolved(puzzle.initialBoard)).toBe(false);
      expect(puzzle.solutionClicks.length).toBeGreaterThanOrEqual(3);
      expect(puzzle.solutionClicks.length).toBeLessThanOrEqual(5);

      // Replaying solution clicks in reverse order MUST solve the board (GF(2) commutativity)
      let board = [...puzzle.initialBoard];
      for (const clickIdx of [...puzzle.solutionClicks].reverse()) {
        board = toggleLightsOutBoard(board, puzzle.size, clickIdx);
      }
      expect(isLightsOutSolved(board)).toBe(true);
    }
  });

  it("awards +55 + efficiency bonus on full illumination, advances stages, and supports resetCurrentBoard", () => {
    const events: GameEvent[] = [];
    const ctrl = new LightsOutController(45, (e) => events.push(e));
    ctrl.start();

    const first = ctrl.puzzle;
    expect(first.size).toBe(3);

    // Toggle a bulb then reset board
    expect(ctrl.toggleCell(0)).toBe(true);
    expect(ctrl.moves).toBe(1);
    expect(ctrl.resetCurrentBoard()).toBe(true);
    expect(ctrl.moves).toBe(0);
    expect(ctrl.board).toEqual([...first.initialBoard]);

    // Solve level 0 in exact par moves
    for (const clickIdx of first.solutionClicks) {
      expect(ctrl.toggleCell(clickIdx)).toBe(true);
    }

    expect(ctrl.clearedBoards).toBe(1);
    expect(ctrl.levelIndex).toBe(1);
    expect(ctrl.score).toBe(LIGHTS_OUT_CLEAR_BONUS + LIGHTS_OUT_PAR_BONUS);
    expect(computeLightsOutEfficiencyBonus(first.parMoves + 1, first.parMoves)).toBe(15);

    // Solve level 1 to scale into 4x4 stage (level 2)
    for (const clickIdx of [...ctrl.puzzle.solutionClicks]) {
      ctrl.toggleCell(clickIdx);
    }
    expect(ctrl.levelIndex).toBe(2);
    expect(ctrl.puzzle.size).toBe(4);
    ctrl.stop();
  });

  it("supports live applySkin re-theming and clean teardown on destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const runtime = await lightsOutModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: (e) => events.push(e),
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_LIGHTS_OUT_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#FF00AA",
      accentColor: "#00FFCC",
      themeBgTop: "#112233",
      themeBgBottom: "#010203",
    });

    expect(frame.style["cssText"]).toContain("#FF00AA");
    expect(frame.style["cssText"]).toContain("#112233");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#00FFCC");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("clamps score to [0, 2000] and emits progress + finish when duration ends", () => {
    expect(clampLightsOutScore(-40)).toBe(0);
    expect(clampLightsOutScore(9999)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new LightsOutController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1990;
    for (const clickIdx of [...ctrl.puzzle.solutionClicks]) {
      ctrl.toggleCell(clickIdx);
    }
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

  it("enforces wall-clock deadline under throttled callbacks, avoids coincident-input drift, excludes paused time, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 40_000;
      const events: GameEvent[] = [];
      const ctrl = new LightsOutController(10, (e) => events.push(e), undefined, 202620, () => wallMs);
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
      expect(ctrl.toggleCell(0)).toBe(false);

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
