import { describe, expect, it, vi } from "vitest";
import type { ActivitySnapshot, GameEvent } from "@h5-games/contract";
import {
  DEFAULT_LUGGAGE_PACK_SKIN,
  ITEM_PLACE_POINTS,
  LUGGAGE_PUZZLES,
  LuggagePackController,
  SUITCASE_COMPLETE_BONUS,
  engineParamsSchema,
  luggagePackManifest,
  luggagePackModule,
  resolveLuggagePackSkin,
} from "../src/index.js";

interface FakeEl {
  tagName: string;
  style: Record<string, string>;
  attrs: Record<string, string>;
  children: FakeEl[];
  textContent: string;
  src: string;
  alt: string;
  draggable: boolean;
  type: string;
  disabled: boolean;
  removed: boolean;
  listeners: Map<string, number>;
  setAttribute(k: string, v: string): void;
  removeAttribute(k: string): void;
  append(...els: FakeEl[]): void;
  appendChild(el: FakeEl): FakeEl;
  addEventListener(name: string): void;
  removeEventListener(name: string): void;
  remove(): void;
}

function createFakeDomEnv() {
  const created: FakeEl[] = [];
  const makeEl = (tagName: string): FakeEl => {
    const el: FakeEl = {
      tagName,
      style: {},
      attrs: {},
      children: [],
      textContent: "",
      src: "",
      alt: "",
      draggable: false,
      type: "",
      disabled: false,
      removed: false,
      listeners: new Map<string, number>(),
      setAttribute(k: string, v: string) {
        el.attrs[k] = v;
      },
      removeAttribute(k: string) {
        delete el.attrs[k];
        if (k === "src") el.src = "";
      },
      append(...els: FakeEl[]) {
        el.children.push(...els);
      },
      appendChild(child: FakeEl) {
        el.children.push(child);
        return child;
      },
      addEventListener(name: string) {
        el.listeners.set(name, (el.listeners.get(name) ?? 0) + 1);
      },
      removeEventListener(name: string) {
        el.listeners.set(name, Math.max(0, (el.listeners.get(name) ?? 0) - 1));
      },
      remove() {
        el.removed = true;
      },
    };
    created.push(el);
    return el;
  };

  let winKeyListeners = 0;
  const container = {
    textContent: "",
    children: [] as FakeEl[],
    ownerDocument: {
      defaultView: {
        addEventListener: () => {
          winKeyListeners += 1;
        },
        removeEventListener: () => {
          winKeyListeners = Math.max(0, winKeyListeners - 1);
        },
      },
      createElement: makeEl,
    },
    appendChild(child: FakeEl) {
      container.children.push(child);
      return child;
    },
  };

  return { container, created, getWinKeyListeners: () => winKeyListeners };
}

describe("luggage-pack DOM score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(luggagePackManifest.engineId).toBe("luggage-pack");
    expect(luggagePackManifest.mode).toBe("score");
    expect(luggagePackManifest.logicalWidth).toBe(390);
    expect(luggagePackManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const resolved = resolveLuggagePackSkin({
      themePrimary: "#0369A1",
      suitcaseImage: "/assets/custom-case.png",
    });
    expect(resolved.themePrimary).toBe("#0369A1");
    expect(resolved.accentColor).toBe(DEFAULT_LUGGAGE_PACK_SKIN.accentColor);
    expect(resolved.suitcaseImage).toBe("/assets/custom-case.png");
  });

  it("solves all 6 exact-fit 4x4 suitcase puzzles with rotation, +12/item, +45 completion bonus, and clearBoard", () => {
    expect(LUGGAGE_PUZZLES.length).toBe(6);
    const events: GameEvent[] = [];
    const ctrl = new LuggagePackController(40, (e) => events.push(e));
    ctrl.start();

    // Test placing, clearing, and re-placing without double-scoring exploit
    expect(ctrl.placeSelectedAt(0, 0)).toBe(true);
    expect(ctrl.score).toBe(ITEM_PLACE_POINTS);
    ctrl.clearBoard();
    expect(ctrl.filledCellCount).toBe(0);
    expect(ctrl.placeSelectedAt(0, 0)).toBe(true);
    expect(ctrl.score).toBe(ITEM_PLACE_POINTS); // no duplicate farm
    ctrl.clearBoard();

    // Solve all 6 puzzles in sequence using each item's exact rotations + placement
    for (let p = 0; p < LUGGAGE_PUZZLES.length; p += 1) {
      const puzzle = ctrl.currentPuzzle;
      expect(puzzle.items.length).toBeGreaterThanOrEqual(4);
      expect(puzzle.items.length).toBeLessThanOrEqual(5);

      const scoreBefore = ctrl.score;
      const expectedItemScores = p === 0 ? puzzle.items.length - 1 : puzzle.items.length;

      for (const spec of puzzle.items) {
        expect(ctrl.selectItem(spec.id)).toBe(true);
        for (let r = 0; r < spec.solution.rotations; r += 1) {
          expect(ctrl.rotateSelected()).toBe(true);
        }
        expect(ctrl.placeSelectedAt(spec.solution.row, spec.solution.col)).toBe(true);
      }

      expect(ctrl.suitcasesPacked).toBe(p + 1);
      expect(ctrl.score - scoreBefore).toBe(
        expectedItemScores * ITEM_PLACE_POINTS + SUITCASE_COMPLETE_BONUS,
      );
    }

    expect(ctrl.suitcasesPacked).toBe(6);
    ctrl.stop();
  });

  it("visibly updates DOM suitcase theme and image on live applySkin and cleans up on destroy", async () => {
    const env = createFakeDomEnv();
    const runtime = await luggagePackModule.mount({
      container: env.container as unknown as HTMLElement,
      snapshot: {
        skin: {},
        rules: { gameDurationSec: 40, minScoreToDraw: 50, maxPlaysPerDay: 5, rulesText: [] },
      } as unknown as ActivitySnapshot,
      hostEnv: "browser",
      muted: true,
      emit: () => {},
    });

    runtime.applySkin({
      themePrimary: "#14B8A6",
      accentColor: "#F97316",
      themeBgTop: "#134E4A",
      themeBgBottom: "#042F2E",
      suitcaseImage: "/assets/custom-luggage.png",
    });

    const shell = env.created.find((el) => el.attrs["data-role"] === "suitcase-shell");
    const rotateBtn = env.created.find((el) => el.attrs["data-action"] === "rotate");
    const imgEl = env.created.find((el) => el.tagName === "img");

    expect(shell?.style["border"]).toContain("#F97316");
    expect(shell?.style["background"]).toContain("#134E4A");
    expect(rotateBtn?.style["background"]).toContain("#14B8A6");
    expect(imgEl?.src).toBe("/assets/custom-luggage.png");

    runtime.destroy();
    expect(env.getWinKeyListeners()).toBe(0);
    expect(rotateBtn?.listeners.get("click")).toBe(0);
    expect(env.created[0]?.removed).toBe(true);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const events: GameEvent[] = [];
    const ctrl = new LuggagePackController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1995;
    expect(ctrl.placeSelectedAt(0, 0)).toBe(true);
    expect(ctrl.score).toBe(2000);

    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish" && e.score === 2000)).toBe(true);
    ctrl.stop();
  });

  it("enforces wall-clock deadline under throttled callbacks, avoids coincident-input drift, excludes paused time, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 20_000;
      const events: GameEvent[] = [];
      const ctrl = new LuggagePackController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();
      for (let i = 1; i <= 5; i += 1) {
        wallMs += 500;
        ctrl.rotateSelected();
        vi.advanceTimersByTime(100);
      }
      expect(ctrl.elapsedMs).toBe(2500);

      ctrl.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.placeSelectedAt(0, 0)).toBe(false);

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
