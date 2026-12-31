import { describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_MERGE_2048_SKIN,
  Merge2048Controller,
  merge2048EngineParamsSchema,
  merge2048Manifest,
  slideBoard,
} from "../src/index.js";
import { createMerge2048View } from "../src/view.js";

describe("@h5-games/game-merge-2048", () => {
  it("exposes a valid manifest and strict engineParamsSchema without roundDurationSec", () => {
    expect(GameEngineManifestSchema.safeParse(merge2048Manifest).success).toBe(true);
    expect(merge2048Manifest.engineId).toBe("merge-2048");
    expect(merge2048Manifest.mode).toBe("score");
    expect(merge2048Manifest.skinSlots.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "boardBg",
        "tileAccent",
      ]),
    );

    expect(merge2048EngineParamsSchema.safeParse({ targetTile: 256 }).success).toBe(true);
    expect(
      merge2048EngineParamsSchema.safeParse({ targetTile: 256, roundDurationSec: 45 }).success,
    ).toBe(false);
    expect(merge2048EngineParamsSchema.safeParse({ targetTile: 16 }).success).toBe(false);
  });

  it("slides and merges rows deterministically with single-merge-per-tile rules across all 4 directions", () => {
    const left1 = slideBoard(
      [2, 2, 4, 0, 2, 2, 2, 2, 0, 4, 4, 8, 2, 4, 8, 16],
      "left",
    );
    expect(left1.moved).toBe(true);
    expect(left1.nextGrid.slice(0, 4)).toEqual([4, 4, 0, 0]);
    expect(left1.nextGrid.slice(4, 8)).toEqual([4, 4, 0, 0]);
    expect(left1.nextGrid.slice(8, 12)).toEqual([8, 8, 0, 0]);
    expect(left1.nextGrid.slice(12, 16)).toEqual([2, 4, 8, 16]);
    expect(left1.mergedValues).toEqual([4, 4, 4, 8]);

    const right1 = slideBoard(
      [0, 2, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      "right",
    );
    expect(right1.nextGrid.slice(0, 4)).toEqual([0, 0, 4, 4]);

    const up1 = slideBoard(
      [2, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0],
      "up",
    );
    expect([up1.nextGrid[0], up1.nextGrid[4], up1.nextGrid[8], up1.nextGrid[12]]).toEqual([
      4, 4, 0, 0,
    ]);

    const down1 = slideBoard(
      [4, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0],
      "down",
    );
    expect([down1.nextGrid[0], down1.nextGrid[4], down1.nextGrid[8], down1.nextGrid[12]]).toEqual([
      0, 0, 4, 4,
    ]);
  });

  it("awards milestone bonus once, clamps score <= 2000, recovers early deadlock < 1600ms, and finishes cleanly on late deadlock or timeout", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new Merge2048Controller({
      durationSec: 45,
      targetTile: 256,
      onEmit: (ev) => events.push(ev),
    });

    controller.start();
    // Inject near-milestone board: merging two 128s -> 256 (+128 + 100 milestone = 228)
    controller.setGridForTest([
      128, 128, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(controller.move("left")).toBe(true);
    expect(controller.getState().score).toBe(228);
    expect(controller.getState().milestoneReached).toBe(true);

    // Second 256 merge must NOT grant milestone bonus again
    controller.setGridForTest([
      128, 128, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]);
    expect(controller.move("left")).toBe(true);
    expect(controller.getState().score).toBe(356);

    // Early deadlock at elapsed < 1600ms must clear 2 lowest tiles instead of premature finish
    controller.setGridForTest([
      2, 4, 8, 16,
      32, 64, 128, 2,
      4, 8, 16, 32,
      64, 128, 2, 2,
    ]);
    // After sliding left on bottom row (2+2 -> 4), inject a deadlocked board right after
    controller.setGridForTest([
      2, 4, 8, 16,
      4, 8, 16, 32,
      8, 16, 32, 64,
      16, 32, 64, 128,
    ]);
    controller.ensurePlayableOrFinish();
    expect(controller.getState().kind).toBe("running");
    expect(controller.getState().grid.filter((v) => v === 0).length).toBeGreaterThanOrEqual(2);
    expect(events.some((e) => e.kind === "finish")).toBe(false);

    // Advance >= 2000ms and trigger deadlock -> finishes cleanly with durationMs >= 1500 and clamped score
    vi.advanceTimersByTime(2200);
    controller.setScoreForTest(1995);
    controller.setGridForTest([
      64, 64, 8, 16,
      4, 8, 16, 32,
      8, 16, 32, 64,
      16, 32, 64, 128,
    ]);
    controller.move("left");
    expect(controller.getState().score).toBe(2000);

    controller.setGridForTest([
      2, 4, 8, 16,
      4, 8, 16, 32,
      8, 16, 32, 64,
      16, 32, 64, 128,
    ]);
    controller.ensurePlayableOrFinish();
    expect(controller.getState().kind).toBe("finished");
    const finishEvent = events.find((e) => e.kind === "finish");
    expect(finishEvent).toBeDefined();
    if (finishEvent && finishEvent.kind === "finish") {
      expect(finishEvent.score).toBe(2000);
      expect(finishEvent.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
    vi.useRealTimers();
  });

  it("guards WASD/Arrow keydown on inputs & inactive state, tracks off-board pointerup/pointercancel, and applies skin accent CSS vars", () => {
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
      attributes: Record<string, string>;
      children: MiniEl[];
      parentElement: MiniEl | null;
      ownerDocument?: unknown;
      listeners: Map<string, Set<AnyListener>>;
      setAttribute(k: string, v: string): void;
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
        attributes: {},
        children: [],
        parentElement: null,
        listeners,
        setAttribute(k, v) { el.attributes[k] = v; },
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

    const moves: string[] = [];
    let active = false;
    const view = createMerge2048View({
      container: container as unknown as HTMLElement,
      initialSkin: {
        ...DEFAULT_MERGE_2048_SKIN,
        themePrimary: "#10B981",
        accentColor: "#FACC15",
        tileAccent: "#059669",
      },
      initialState: {
        kind: "idle",
        grid: new Array<number>(16).fill(0),
        score: 0,
        combo: 0,
        maxTile: 2,
        targetTile: 256,
        milestoneReached: false,
        moves: 0,
        remainingMs: 45000,
        totalMs: 45000,
      },
      isActive: () => active,
      onMove: (dir) => moves.push(dir),
    });

    // Skin tokens applied as CSS vars
    const stage = container.children[0]!;
    expect(stage.style["--m2-primary"]).toBe("#10B981");
    expect(stage.style["--m2-accent"]).toBe("#FACC15");
    expect(stage.style["--m2-tile-accent"]).toBe("#059669");
    expect(stage.style["--h5-theme-primary"]).toBe("#10B981");
    expect(stage.attributes["data-skin-primary"]).toBe("#10B981");

    // KeyW while inactive MUST NOT preventDefault or move
    let prevented = false;
    win.dispatch("keydown", {
      code: "KeyW",
      target: { tagName: "DIV" },
      preventDefault: () => { prevented = true; },
    });
    expect(prevented).toBe(false);
    expect(moves).toEqual([]);

    // KeyA inside INPUT while active MUST NOT preventDefault or move
    active = true;
    win.dispatch("keydown", {
      code: "KeyA",
      target: { tagName: "INPUT" },
      preventDefault: () => { prevented = true; },
    });
    expect(prevented).toBe(false);
    expect(moves).toEqual([]);

    // Swipe starting on board and ending outside (on window pointerup) MUST trigger move
    const board = stage.children.find((c) => c.className === "m2-board")!;
    board.dispatch("pointerdown", { clientX: 100, clientY: 100, pointerId: 1 });
    win.dispatch("pointerup", { clientX: 180, clientY: 105, pointerId: 1 });
    expect(moves).toEqual(["right"]);

    // pointercancel clears swipe cleanly
    board.dispatch("pointerdown", { clientX: 100, clientY: 100, pointerId: 2 });
    win.dispatch("pointercancel", { pointerId: 2 });
    win.dispatch("pointerup", { clientX: 20, clientY: 100, pointerId: 2 });
    expect(moves).toEqual(["right"]);

    view.destroy();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes pause, rejects post-deadline inputs with 0 extra points, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 10_000;
      const events: GameEvent[] = [];
      const controller = new Merge2048Controller({
        durationSec: 10,
        now: () => wallMs,
        onEmit: (ev) => events.push(ev),
      });

      controller.start();
      for (let i = 0; i < 4; i += 1) {
        wallMs += 500;
        vi.advanceTimersByTime(100);
      }
      expect(controller.getState().remainingMs).toBe(8000);

      controller.pause();
      controller.setGridForTest([
        2, 2, 0, 0,
        0, 0, 0, 0,
        0, 0, 0, 0,
        0, 0, 0, 0,
      ]);
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(controller.move("left")).toBe(false);
      expect(controller.getState().remainingMs).toBe(8000);

      controller.resume();
      expect(controller.move("left")).toBe(true);
      const scoreBeforeDeadline = controller.getState().score;
      expect(scoreBeforeDeadline).toBeGreaterThan(0);

      // Post-deadline input must expire cleanly with 0 extra points
      controller.setGridForTest([
        4, 4, 0, 0,
        0, 0, 0, 0,
        0, 0, 0, 0,
        0, 0, 0, 0,
      ]);
      wallMs += 8_500;
      expect(controller.move("left")).toBe(false);
      expect(controller.getState().kind).toBe("finished");
      expect(controller.getState().score).toBe(scoreBeforeDeadline);
      expect(events.filter((e) => e.kind === "finish")).toHaveLength(1);

      // Destroy while paused prevents timer resurrection on resume()
      const events2: GameEvent[] = [];
      const ctrl2 = new Merge2048Controller({
        durationSec: 10,
        now: () => wallMs,
        onEmit: (ev) => events2.push(ev),
      });
      ctrl2.start();
      wallMs += 500;
      vi.advanceTimersByTime(100);
      ctrl2.pause();
      ctrl2.destroy();
      const eventCountAfterDestroy = events2.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events2.length).toBe(eventCountAfterDestroy);
      expect(ctrl2.move("left")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
