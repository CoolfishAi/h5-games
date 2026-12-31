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
  clampSokobanMiniScore,
  DEFAULT_SOKOBAN_MINI_SKIN,
  engineParamsSchema,
  isSokobanSolved,
  parseSokobanLevel,
  resolveSokobanMiniSkin,
  SOKOBAN_BOX_TARGET_POINTS,
  SOKOBAN_LEVEL_CLEAR_BASE,
  SOKOBAN_MINI_LEVELS,
  SOKOBAN_PAR_BONUS,
  SokobanMiniController,
  sokobanMiniManifest,
  sokobanMiniModule,
  solveSokobanLevel,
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

interface StubWin {
  listeners: Record<string, Array<(e?: unknown) => void>>;
  addEventListener(type: string, fn: (e?: unknown) => void): void;
  removeEventListener(type: string, fn: (e?: unknown) => void): void;
}

interface StubDoc {
  defaultView: StubWin;
  listeners: Record<string, Array<(e?: unknown) => void>>;
  createElement(tag: string): StubEl;
  addEventListener(type: string, fn: (e?: unknown) => void): void;
  removeEventListener(type: string, fn: (e?: unknown) => void): void;
}

function createFakeDom(): { container: StubEl; doc: StubDoc; win: StubWin; findAll: (pred: (el: StubEl) => boolean) => StubEl[] } {
  const win: StubWin = {
    listeners: {},
    addEventListener(type: string, fn: (e?: unknown) => void) {
      (win.listeners[type] ??= []).push(fn);
    },
    removeEventListener(type: string, fn: (e?: unknown) => void) {
      win.listeners[type] = (win.listeners[type] ?? []).filter((f) => f !== fn);
    },
  };
  const doc: StubDoc = {
    defaultView: win,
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
          if (v === "") {
            for (const c of el.children) c.parentNode = null;
            el.children = [];
          }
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
  return { container, doc, win, findAll };
}

function makeSnapshot(durationSec = 45): ActivitySnapshot {
  return {
    activityId: parseActivityId("act-sokoban-mini"),
    engineId: parseEngineId("sokoban-mini"),
    title: "迷你推箱子 · 45秒仓库奇兵",
    subtitle: "精选 6 关 5×5 / 6×6 暖木仓库推箱闯关",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_SOKOBAN_MINI_SKIN.themePrimary,
      accentColor: DEFAULT_SOKOBAN_MINI_SKIN.accentColor,
      themeBgTop: DEFAULT_SOKOBAN_MINI_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_SOKOBAN_MINI_SKIN.themeBgBottom,
      bgImage: DEFAULT_SOKOBAN_MINI_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "迷你推箱子",
      description: "测试",
      imageUrl: "/assets/saas/cover-sokoban-mini.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("sk5-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("sokoban-mini 5x5 / 6x6 warehouse puzzle engine", () => {
  it("declares valid manifest, strict empty params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(sokobanMiniManifest).success).toBe(true);
    expect(sokobanMiniManifest.engineId).toBe("sokoban-mini");
    expect(sokobanMiniManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ level: 2 }).success).toBe(false);

    const custom = resolveSokobanMiniSkin({
      themePrimary: "#6366F1",
      accentColor: "#22D3EE",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#6366F1");
    expect(custom.accentColor).toBe("#22D3EE");
    expect(custom.themeBgBottom).toBe(DEFAULT_SOKOBAN_MINI_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("verifies all 6 curated Sokoban levels are valid, unsolved initially, and BFS-solvable within parSteps", () => {
    expect(SOKOBAN_MINI_LEVELS).toHaveLength(6);
    for (const level of SOKOBAN_MINI_LEVELS) {
      const parsed = parseSokobanLevel(level);
      expect(parsed.boxes.length).toBeGreaterThanOrEqual(2);
      expect(parsed.boxes.length).toBe(parsed.targets.size);
      expect(isSokobanSolved(parsed.targets, parsed.boxes)).toBe(false);

      const solved = solveSokobanLevel(level);
      expect(solved.solvable).toBe(true);
      expect(solved.minSteps).toBeGreaterThan(0);
      expect(solved.minSteps).toBeLessThanOrEqual(level.parSteps);
    }
  });

  it("awards +15 per target pad (without undo farming), +40 + par bonus on clear, and clears all 6 levels", () => {
    const events: GameEvent[] = [];
    const ctrl = new SokobanMiniController(45, (e) => events.push(e));
    ctrl.start();

    // Level 1: push first box right onto target (+15), undo, push again -> no duplicate +15!
    expect(ctrl.move("right")).toBe(true);
    expect(ctrl.score).toBe(SOKOBAN_BOX_TARGET_POINTS);
    expect(ctrl.undo()).toBe(true);
    expect(ctrl.steps).toBe(0);
    expect(ctrl.move("right")).toBe(true);
    expect(ctrl.score).toBe(SOKOBAN_BOX_TARGET_POINTS); // no farming!

    // Finish Level 1 via tapCell + move
    expect(ctrl.tapCell(2, 1)).toBe(true); // left
    expect(ctrl.tapCell(3, 1)).toBe(true); // down
    expect(ctrl.move("right")).toBe(true); // push 2nd box -> clear!
    expect(ctrl.clearedLevels).toBe(1);
    expect(ctrl.score).toBe(
      2 * SOKOBAN_BOX_TARGET_POINTS + SOKOBAN_LEVEL_CLEAR_BASE + SOKOBAN_PAR_BONUS,
    );

    // Solve remaining 5 levels using BFS solutions
    for (let i = 1; i < SOKOBAN_MINI_LEVELS.length; i += 1) {
      const def = SOKOBAN_MINI_LEVELS[i]!;
      const solved = solveSokobanLevel(def);
      const before = ctrl.score;
      for (const mv of solved.moves) {
        expect(ctrl.move(mv)).toBe(true);
      }
      expect(ctrl.clearedLevels).toBe(i + 1);
      expect(ctrl.score).toBeGreaterThanOrEqual(
        before + SOKOBAN_LEVEL_CLEAR_BASE + SOKOBAN_PAR_BONUS,
      );
    }

    // Cycles back to Level 0 cleanly
    expect(ctrl.levelIndex).toBe(0);
    ctrl.stop();
  });

  it("handles swipe safely without detaching DOM on pointerdown, clears on pointercancel/blur/pause/reset, supports applySkin and destroy", async () => {
    const { container, doc, win, findAll } = createFakeDom();
    const runtime = await sokobanMiniModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    runtime.start();

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_SOKOBAN_MINI_SKIN.themePrimary);
    const playerBefore = findAll((el) => el.dataset["kind"] === "player")[0]!;
    expect(playerBefore.dataset["col"]).toBe("1");

    // 1. pointerdown on boardFrame must NOT detach cells
    const childrenCountBefore = frame.children.length;
    for (const fn of frame.listeners["pointerdown"] ?? []) {
      fn({ clientX: 50, clientY: 100 });
    }
    expect(frame.children.length).toBe(childrenCountBefore);
    expect(playerBefore.parentNode).toBe(frame);

    // 2. pointercancel clears swipe so pointerup does NOT move player
    for (const fn of doc.listeners["pointercancel"] ?? []) {
      fn({});
    }
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 120, clientY: 100 });
    }
    expect(findAll((el) => el.dataset["kind"] === "player")[0]!.dataset["col"]).toBe("1");

    // 3. pause() clears swipe
    for (const fn of frame.listeners["pointerdown"] ?? []) {
      fn({ clientX: 50, clientY: 100 });
    }
    runtime.pause();
    runtime.resume();
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 120, clientY: 100 });
    }
    expect(findAll((el) => el.dataset["kind"] === "player")[0]!.dataset["col"]).toBe("1");

    // 3b. window.blur clears swipe so pointerup does NOT move player
    expect(win.listeners["blur"] ?? []).toHaveLength(1);
    for (const fn of frame.listeners["pointerdown"] ?? []) {
      fn({ clientX: 50, clientY: 100 });
    }
    for (const fn of win.listeners["blur"] ?? []) {
      fn({});
    }
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 120, clientY: 100 });
    }
    expect(findAll((el) => el.dataset["kind"] === "player")[0]!.dataset["col"]).toBe("1");

    // 4. Genuine swipe right moves player from col 1 -> col 2
    for (const fn of frame.listeners["pointerdown"] ?? []) {
      fn({ clientX: 50, clientY: 100 });
    }
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 110, clientY: 100 });
    }
    expect(findAll((el) => el.dataset["kind"] === "player")[0]!.dataset["col"]).toBe("2");

    // 5. applySkin updates board frame & status color
    runtime.applySkin({
      themePrimary: "#6366F1",
      accentColor: "#22D3EE",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#080A1C",
    });
    expect(frame.style["cssText"]).toContain("#6366F1");
    expect(findAll((el) => el.dataset["role"] === "status-line")[0]!.style["color"]).toBe("#22D3EE");

    // 6. destroy cleans up DOM & all listeners
    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
    expect(doc.listeners["pointerup"] ?? []).toHaveLength(0);
    expect(doc.listeners["pointercancel"] ?? []).toHaveLength(0);
    expect(win.listeners["blur"] ?? []).toHaveLength(0);
  });

  it("enforces rush-expiry syncClock(), pause/resume exclusion, score clamping, and terminal destroy", () => {
    expect(clampSokobanMiniScore(-5)).toBe(0);
    expect(clampSokobanMiniScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 30_000;
      const events: GameEvent[] = [];
      const ctrl = new SokobanMiniController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(3000);

      ctrl.pause();
      wallMs += 12_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.move("right")).toBe(false);

      ctrl.resume();
      // Rush-expiry: wall clock jumps past deadline BEFORE interval ticks
      wallMs += 8000;
      expect(ctrl.move("right")).toBe(false);
      expect(ctrl.phase).toBe("ended");
      expect(ctrl.score).toBe(0);
      expect(ctrl.steps).toBe(0);
      expect(events.some((e) => e.kind === "finish" && e.score === 0)).toBe(true);

      const ctrl2 = new SokobanMiniController(10, (e) => events.push(e), undefined, () => wallMs);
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
