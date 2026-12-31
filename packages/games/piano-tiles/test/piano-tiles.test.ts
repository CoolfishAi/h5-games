import { describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  DEFAULT_PIANO_TILES_SKIN,
  PianoTilesController,
  pianoTilesEngineParamsSchema,
  pianoTilesManifest,
} from "../src/index.js";
import { createPianoTilesView } from "../src/view.js";

describe("@h5-games/game-piano-tiles", () => {
  it("exposes a valid manifest and strict engineParamsSchema", () => {
    expect(GameEngineManifestSchema.safeParse(pianoTilesManifest).success).toBe(true);
    expect(pianoTilesManifest.engineId).toBe("piano-tiles");
    expect(pianoTilesManifest.mode).toBe("score");
    expect(pianoTilesManifest.skinSlots.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "tileColor",
        "wrongFlashColor",
      ]),
    );

    expect(
      pianoTilesEngineParamsSchema.safeParse({
        pointsPerTile: 10,
        wrongTilePenalty: 10,
      }).success,
    ).toBe(true);
    expect(
      pianoTilesEngineParamsSchema.safeParse({ pointsPerTile: 100 }).success,
    ).toBe(false);
    expect(
      pianoTilesEngineParamsSchema.safeParse({ unknown: 1 }).success,
    ).toBe(false);
  });

  it("advances rows on target lane hits, adds streak bonus, applies white-tile penalty without premature finish, and clamps at 2000", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new PianoTilesController({
      durationSec: 20,
      pointsPerTile: 10,
      wrongTilePenalty: 10,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.tapLane(0)).toBe("ignored");
    controller.start();
    expect(controller.getState().rows).toHaveLength(5);

    // Hit 5 consecutive correct bottom tiles (5th awards +5 streak bonus -> 55)
    for (let i = 0; i < 5; i += 1) {
      const targetLane = controller.getState().rows[4]!;
      expect(controller.tapLane(targetLane)).toBe("hit");
    }
    expect(controller.getState().score).toBe(55);
    expect(controller.getState().combo).toBe(5);

    // Early wrong white-tile tap deducts penalty, resets combo, and MUST NOT prematurely finish
    const targetNow = controller.getState().rows[4]!;
    const wrongLane = (targetNow + 1) % 4;
    expect(controller.tapLane(wrongLane)).toBe("wrong");
    expect(controller.getState().score).toBe(45);
    expect(controller.getState().combo).toBe(0);
    expect(controller.getState().kind).toBe("running");
    expect(events.some((e) => e.kind === "finish")).toBe(false);

    // Repeated wrong taps floor at 0
    for (let i = 0; i < 10; i += 1) {
      const wl = (controller.getState().rows[4]! + 1) % 4;
      controller.tapLane(wl);
    }
    expect(controller.getState().score).toBe(0);

    // Rapid correct hits clamp strictly at 2000
    for (let i = 0; i < 250; i += 1) {
      controller.tapLane(controller.getState().rows[4]!);
    }
    expect(controller.getState().score).toBe(2000);

    vi.advanceTimersByTime(20100);
    const finishEvent = events.find((e) => e.kind === "finish");
    expect(finishEvent).toBeDefined();
    if (finishEvent && finishEvent.kind === "finish") {
      expect(finishEvent.score).toBe(2000);
      expect(finishEvent.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
    vi.useRealTimers();
  });

  it("freezes countdown and ignores taps while paused", () => {
    vi.useFakeTimers();
    const controller = new PianoTilesController({
      durationSec: 20,
      onEmit: () => {},
    });
    controller.start();
    controller.pause();
    vi.advanceTimersByTime(4000);
    expect(controller.getState().remainingMs).toBe(20000);
    expect(controller.tapLane(controller.getState().rows[4]!)).toBe("ignored");
    controller.resume();
    expect(controller.tapLane(controller.getState().rows[4]!)).toBe("hit");
    controller.destroy();
    vi.useRealTimers();
  });

  it("ignores clicks on upper rows (0..3), accepts bottom row (4), and ignores keydown on INPUT targets", () => {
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
      ownerDocument?: unknown;
      listeners: Map<string, Set<AnyListener>>;
      setAttribute(): void;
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
        listeners,
        setAttribute() {},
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

    const tapped: number[] = [];
    const view = createPianoTilesView({
      container: container as unknown as HTMLElement,
      initialSkin: DEFAULT_PIANO_TILES_SKIN,
      initialState: {
        kind: "running",
        rows: [0, 1, 2, 3, 2],
        score: 0,
        combo: 0,
        maxCombo: 0,
        hits: 0,
        mistakes: 0,
        remainingMs: 20000,
        totalMs: 20000,
        lastFeedback: null,
      },
      isActive: () => true,
      onTapLane: (lane) => tapped.push(lane),
    });

    const stage = container.children[0]!;
    const board = stage.children.find((c) => c.className === "pt-board")!;
    // Row 2 cell 2 (upper row) MUST be ignored
    board.children[2]!.children[2]!.dispatch("pointerdown");
    expect(tapped).toEqual([]);

    // Row 4 cell 2 (bottom target row) MUST trigger lane 2
    board.children[4]!.children[2]!.dispatch("pointerdown");
    expect(tapped).toEqual([2]);

    // Typing 'd' inside an INPUT MUST NOT tap lane 0
    win.dispatch("keydown", { code: "KeyD", target: { tagName: "INPUT" } });
    expect(tapped).toEqual([2]);

    view.destroy();
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes pause, rejects post-deadline inputs with 0 extra points, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 40_000;
      const events: GameEvent[] = [];
      const controller = new PianoTilesController({
        durationSec: 10,
        pointsPerTile: 10,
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
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(controller.tapLane(controller.getState().rows[4]!)).toBe("ignored");
      expect(controller.getState().remainingMs).toBe(8000);

      controller.resume();
      expect(controller.tapLane(controller.getState().rows[4]!)).toBe("hit");
      const scoreBeforeDeadline = controller.getState().score;
      expect(scoreBeforeDeadline).toBe(10);

      // Wrong tap feedback expires cleanly via onTick(deltaMs)
      const wrongLane = (controller.getState().rows[4]! + 1) % 4;
      expect(controller.tapLane(wrongLane)).toBe("wrong");
      expect(controller.getState().lastFeedback?.kind).toBe("wrong");
      wallMs += 300;
      vi.advanceTimersByTime(100);
      expect(controller.getState().lastFeedback).toBeNull();

      // Post-deadline input expires immediately with 0 extra points
      const scoreAtCheck = controller.getState().score;
      wallMs += 8_500;
      expect(controller.tapLane(controller.getState().rows[4]!)).toBe("ignored");
      expect(controller.getState().kind).toBe("finished");
      expect(controller.getState().score).toBe(scoreAtCheck);
      expect(events.filter((e) => e.kind === "finish")).toHaveLength(1);

      // Destroy while paused prevents timer resurrection on resume()
      const events2: GameEvent[] = [];
      const ctrl2 = new PianoTilesController({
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
      expect(ctrl2.tapLane(ctrl2.getState().rows[4]!)).toBe("ignored");
    } finally {
      vi.useRealTimers();
    }
  });
});
