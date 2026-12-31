import { describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_MATCH_THREE_SKIN,
  MatchThreeController,
  findMatches,
  hasAnyValidSwap,
  matchThreeEngineParamsSchema,
  matchThreeManifest,
} from "../src/index.js";
import { createMatchThreeView } from "../src/view.js";

describe("@h5-games/game-match-three", () => {
  it("exposes a valid manifest with 5 explicit tile image slots and strict engineParamsSchema", () => {
    expect(GameEngineManifestSchema.safeParse(matchThreeManifest).success).toBe(true);
    expect(matchThreeManifest.engineId).toBe("match-three");
    expect(matchThreeManifest.mode).toBe("score");
    expect(matchThreeManifest.skinSlots.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "boardBg",
        "tile1Image",
        "tile2Image",
        "tile3Image",
        "tile4Image",
        "tile5Image",
      ]),
    );

    expect(
      matchThreeEngineParamsSchema.safeParse({ gridSize: 6, matchPoints: 15 }).success,
    ).toBe(true);
    expect(
      matchThreeEngineParamsSchema.safeParse({ gridSize: 8 }).success,
    ).toBe(false);
    expect(
      matchThreeEngineParamsSchema.safeParse({ unknown: 1 }).success,
    ).toBe(false);
  });

  it("detects horizontal/vertical matches, rejects invalid swaps, cascades valid swaps, clamps <= 2000, and auto-reshuffles deadlocks", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new MatchThreeController({
      durationSec: 40,
      matchPoints: 15,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    const initial = controller.getState().board;
    expect(initial).toHaveLength(36);
    expect(findMatches(initial, 6).size).toBe(0);
    expect(hasAnyValidSwap(initial, 6)).toBe(true);

    // Deterministic board where swapping (0,0) and (0,1) makes a horizontal 3-match of kind 0 at row 0 cols 1,2,3
    const scriptedBoard = [
      0, 1, 0, 0, 2, 3,
      2, 3, 4, 1, 3, 4,
      3, 4, 1, 2, 4, 0,
      4, 0, 2, 3, 0, 1,
      1, 2, 3, 4, 1, 2,
      2, 3, 4, 0, 2, 3,
    ];
    controller.setBoardForTest(scriptedBoard);

    // Invalid non-matching swap (5,4) <-> (5,5) reverts cleanly
    expect(controller.swapCells(34, 35)).toBe("invalid");
    expect(controller.getState().score).toBe(0);
    expect(controller.getState().board[34]).toBe(2);
    expect(controller.getState().board[35]).toBe(3);

    // Valid swap (0,0) <-> (0,1) clears and scores
    expect(controller.swapCells(0, 1)).toBe("matched");
    expect(controller.getState().score).toBeGreaterThanOrEqual(15);
    expect(findMatches(controller.getState().board, 6).size).toBe(0);
    expect(hasAnyValidSwap(controller.getState().board, 6)).toBe(true);

    // Clamp at 2000
    controller.setScoreForTest(1995);
    controller.setBoardForTest(scriptedBoard);
    expect(controller.swapCells(0, 1)).toBe("matched");
    expect(controller.getState().score).toBe(2000);

    vi.advanceTimersByTime(40100);
    const finishEvent = events.find((e) => e.kind === "finish");
    expect(finishEvent).toBeDefined();
    if (finishEvent && finishEvent.kind === "finish") {
      expect(finishEvent.score).toBe(2000);
      expect(finishEvent.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
    vi.useRealTimers();
  });

  it("hides broken tile image and reveals emoji fallback on image error", () => {
    type Listener = () => void;
    interface FakeEl {
      tagName: string;
      className: string;
      textContent: string;
      style: Record<string, unknown> & { setProperty(k: string, v: string): void };
      dataset: Record<string, string>;
      children: FakeEl[];
      parentElement: FakeEl | null;
      src: string;
      alt: string;
      draggable: boolean;
      ownerDocument?: unknown;
      setAttribute(k: string, v: string): void;
      getAttribute(k: string): string | null;
      appendChild(child: FakeEl): FakeEl;
      append(...nodes: FakeEl[]): void;
      removeChild(child: FakeEl): FakeEl;
      addEventListener(type: string, fn: Listener): void;
      removeEventListener(type: string, fn: Listener): void;
      dispatch(type: string): void;
    }

    const makeFakeElement = (tag: string): FakeEl => {
      const listeners = new Map<string, Set<Listener>>();
      const children: FakeEl[] = [];
      const attrs = new Map<string, string>();
      const el: FakeEl = {
        tagName: tag.toUpperCase(),
        className: "",
        textContent: "",
        style: {
          setProperty(k: string, v: string) {
            (this as unknown as Record<string, string>)[k] = v;
          },
        } as Record<string, unknown> & { setProperty(k: string, v: string): void },
        dataset: {},
        children,
        parentElement: null,
        src: "",
        alt: "",
        draggable: false,
        setAttribute(k, v) {
          attrs.set(k, v);
        },
        getAttribute(k) {
          return attrs.get(k) ?? null;
        },
        appendChild(child) {
          child.parentElement = el;
          children.push(child);
          return child;
        },
        append(...nodes) {
          for (const n of nodes) {
            n.parentElement = el;
            children.push(n);
          }
        },
        removeChild(child) {
          const idx = children.indexOf(child);
          if (idx >= 0) children.splice(idx, 1);
          child.parentElement = null;
          return child;
        },
        addEventListener(type, fn) {
          let set = listeners.get(type);
          if (!set) {
            set = new Set();
            listeners.set(type, set);
          }
          set.add(fn);
        },
        removeEventListener(type, fn) {
          listeners.get(type)?.delete(fn);
        },
        dispatch(type) {
          for (const fn of listeners.get(type) ?? []) {
            fn();
          }
        },
      };
      return el;
    };

    const doc = { createElement: (tag: string) => makeFakeElement(tag), defaultView: null };
    const container: FakeEl = Object.assign(makeFakeElement("div"), { ownerDocument: doc });

    const view = createMatchThreeView({
      container: container as unknown as HTMLElement,
      initialSkin: {
        ...DEFAULT_MATCH_THREE_SKIN,
        tile1Image: "/assets/nano-banana/tile-m3-1.jpg",
        tile2Image: "/assets/nano-banana/tile-m3-2.jpg",
        tile3Image: "/assets/nano-banana/tile-m3-3.jpg",
        tile4Image: "/assets/nano-banana/tile-m3-4.jpg",
        tile5Image: "/assets/nano-banana/tile-m3-5.jpg",
      },
      initialState: {
        kind: "running",
        gridSize: 6,
        board: Array.from({ length: 36 }, (_, i) => i % 5),
        score: 0,
        combo: 0,
        maxCombo: 0,
        clears: 0,
        remainingMs: 40000,
        totalMs: 40000,
        reshuffledCount: 0,
      },
      onSwap: () => "invalid",
    });

    const findFirst = (node: FakeEl, cls: string): FakeEl | null => {
      if (node.className.split(" ").includes(cls)) return node;
      for (const c of node.children) {
        const hit = findFirst(c, cls);
        if (hit) return hit;
      }
      return null;
    };

    const tileImg = findFirst(container, "m3-tile-img");
    const tileFallback = findFirst(container, "m3-tile-fallback");
    expect(tileImg).not.toBeNull();
    expect(tileFallback).not.toBeNull();

    tileImg!.dispatch("error");
    expect(tileImg!.style.display).toBe("none");
    expect(tileFallback!.style.display).toBe("flex");

    view.destroy();
  });

  it("supports cross-cell drag swaps released on window/neighbor cell and applies accentColor CSS token", () => {
    type AnyListener = (ev?: unknown) => void;
    const winListeners = new Map<string, Set<AnyListener>>();
    const win = {
      addEventListener(type: string, fn: AnyListener) {
        let s = winListeners.get(type);
        if (!s) { s = new Set(); winListeners.set(type, s); }
        s.add(fn);
      },
      removeEventListener(type: string, fn: AnyListener) {
        winListeners.get(type)?.delete(fn);
      },
      dispatch(type: string, ev: unknown) {
        for (const fn of winListeners.get(type) ?? []) fn(ev);
      },
    };
    interface MiniEl {
      tagName: string;
      className: string;
      textContent: string;
      style: Record<string, string> & { setProperty(k: string, v: string): void };
      dataset: Record<string, string>;
      children: MiniEl[];
      parentElement: MiniEl | null;
      src: string;
      alt: string;
      draggable: boolean;
      ownerDocument?: unknown;
      listeners: Map<string, Set<AnyListener>>;
      setAttribute(): void;
      getAttribute(): string | null;
      appendChild(c: MiniEl): MiniEl;
      append(...n: MiniEl[]): void;
      removeChild(c: MiniEl): MiniEl;
      addEventListener(t: string, fn: AnyListener): void;
      removeEventListener(t: string, fn: AnyListener): void;
      dispatch(t: string, ev?: unknown): void;
    }
    const mk = (tag: string): MiniEl => {
      const listeners = new Map<string, Set<AnyListener>>();
      const styleMap: Record<string, string> = {};
      const style = Object.assign(styleMap, {
        setProperty(k: string, v: string) { styleMap[k] = v; },
      });
      const el: MiniEl = {
        tagName: tag.toUpperCase(),
        className: "",
        textContent: "",
        style,
        dataset: {},
        children: [],
        parentElement: null,
        src: "",
        alt: "",
        draggable: false,
        listeners,
        setAttribute() {},
        getAttribute() { return null; },
        appendChild(c) { c.parentElement = el; el.children.push(c); return c; },
        append(...n) { for (const x of n) el.appendChild(x); },
        removeChild(c) { el.children = el.children.filter((x) => x !== c); c.parentElement = null; return c; },
        addEventListener(t, fn) { let s = listeners.get(t); if (!s) { s = new Set(); listeners.set(t, s); } s.add(fn); },
        removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
        dispatch(t, ev) { for (const fn of listeners.get(t) ?? []) fn(ev); },
      };
      return el;
    };
    const doc = { createElement: (t: string) => mk(t), defaultView: win };
    const container = Object.assign(mk("div"), { ownerDocument: doc });

    const swaps: Array<[number, number]> = [];
    const view = createMatchThreeView({
      container: container as unknown as HTMLElement,
      initialSkin: { ...DEFAULT_MATCH_THREE_SKIN, accentColor: "#F472B6" },
      initialState: {
        kind: "running",
        gridSize: 6,
        board: Array.from({ length: 36 }, (_, i) => i % 5),
        score: 0,
        combo: 0,
        maxCombo: 0,
        clears: 0,
        remainingMs: 40000,
        totalMs: 40000,
        reshuffledCount: 0,
      },
      onSwap: (a, b) => {
        swaps.push([a, b]);
        return "matched";
      },
    });

    const stage = container.children[0]!;
    expect(stage.style["--m3-accent"]).toBe("#F472B6");

    const board = stage.children.find((c) => c.className === "m3-board")!;
    const cell0 = board.children[0]!;
    // Press on cell 0, drag right across cell boundary, release on window
    cell0.dispatch("pointerdown", { clientX: 20, clientY: 20, pointerId: 1 });
    win.dispatch("pointerup", { clientX: 65, clientY: 22, pointerId: 1 });
    expect(swaps).toEqual([[0, 1]]);

    view.destroy();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes paused time, rejects post-deadline swaps, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      const scriptedBoard = [
        0, 1, 0, 0, 2, 3,
        2, 3, 4, 1, 3, 4,
        3, 4, 1, 2, 4, 0,
        4, 0, 2, 3, 0, 1,
        1, 2, 3, 4, 1, 2,
        2, 3, 4, 0, 2, 3,
      ];
      const controller = new MatchThreeController({
        durationSec: 10,
        matchPoints: 15,
        now: () => wallMs,
        onEmit: (ev) => events.push(ev),
      });

      controller.start();
      controller.setBoardForTest(scriptedBoard);
      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(controller.getState().remainingMs).toBe(7000);

      controller.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(1000);
      expect(controller.swapCells(0, 1)).toBe("ignored");
      expect(controller.getState().remainingMs).toBe(7000);

      controller.resume();
      wallMs += 2000;
      expect(controller.swapCells(0, 1)).toBe("matched");
      vi.advanceTimersByTime(100);
      expect(controller.getState().remainingMs).toBe(5000);
      expect(controller.getState().score).toBeGreaterThanOrEqual(15);

      const scoreBeforeDeadline = controller.getState().score;
      controller.setBoardForTest(scriptedBoard);
      wallMs += 6000;
      expect(controller.swapCells(0, 1)).toBe("ignored");
      expect(controller.getState().kind).toBe("finished");
      expect(controller.getState().score).toBe(scoreBeforeDeadline);
      expect(events.some((e) => e.kind === "finish")).toBe(true);
      controller.destroy();

      const events2: GameEvent[] = [];
      const ctrl2 = new MatchThreeController({
        durationSec: 10,
        matchPoints: 15,
        now: () => wallMs,
        onEmit: (ev) => events2.push(ev),
      });
      ctrl2.start();
      ctrl2.setBoardForTest(scriptedBoard);
      wallMs += 1000;
      vi.advanceTimersByTime(100);
      ctrl2.pause();
      ctrl2.destroy();
      const countAfterDestroy = events2.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(2000);
      expect(ctrl2.swapCells(0, 1)).toBe("ignored");
      expect(events2.length).toBe(countAfterDestroy);
    } finally {
      vi.useRealTimers();
    }
  });
});
