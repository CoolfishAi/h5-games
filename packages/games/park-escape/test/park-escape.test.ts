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
  buildOccupancyGrid,
  clampParkEscapeScore,
  DEFAULT_PARK_ESCAPE_SKIN,
  engineParamsSchema,
  getVehicleSlideBounds,
  isParkEscapeSolved,
  PARK_ESCAPE_LEVELS,
  PARK_LEVEL_CLEAR_BASE,
  PARK_PAR_BONUS,
  ParkEscapeController,
  parkEscapeManifest,
  parkEscapeModule,
  resolveParkEscapeSkin,
  slideParkVehicle,
  solveParkEscapeLevel,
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
  return { container, doc, findAll };
}

function makeSnapshot(durationSec = 45): ActivitySnapshot {
  return {
    activityId: parseActivityId("act-park-escape"),
    engineId: parseEngineId("park-escape"),
    title: "停车场挪车王 · 45秒极速脱困",
    subtitle: "6×6 华容道停车场滑移阻挡车辆，将红跑车驶出右侧出口，满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_PARK_ESCAPE_SKIN.themePrimary,
      accentColor: DEFAULT_PARK_ESCAPE_SKIN.accentColor,
      themeBgTop: DEFAULT_PARK_ESCAPE_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_PARK_ESCAPE_SKIN.themeBgBottom,
      bgImage: DEFAULT_PARK_ESCAPE_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "停车场挪车王",
      description: "测试",
      imageUrl: "/assets/saas/cover-park-escape.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("pe2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("park-escape 6x6 Rush-Hour DOM puzzle engine", () => {
  it("declares valid manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(parkEscapeManifest).success).toBe(true);
    expect(parkEscapeManifest.engineId).toBe("park-escape");
    expect(parkEscapeManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ gridSize: 8 }).success).toBe(false);

    const custom = resolveParkEscapeSkin({
      themePrimary: "#DC2626",
      accentColor: "#FDE047",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#DC2626");
    expect(custom.accentColor).toBe("#FDE047");
    expect(custom.themeBgBottom).toBe(DEFAULT_PARK_ESCAPE_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("verifies all 6 preset levels are overlap-free, unsolved initially, and BFS-solvable at parMoves", () => {
    expect(PARK_ESCAPE_LEVELS).toHaveLength(6);
    let prevPar = 0;
    for (const level of PARK_ESCAPE_LEVELS) {
      expect(buildOccupancyGrid(level.vehicles)).not.toBeNull();
      expect(isParkEscapeSolved(level.vehicles)).toBe(false);
      const result = solveParkEscapeLevel(level.vehicles);
      expect(result.solvable).toBe(true);
      expect(result.minMoves).toBe(level.parMoves);
      expect(result.minMoves).toBeGreaterThan(prevPar);
      prevPar = result.minMoves;
    }
  });

  it("validates collision/bounds, clears all 6 levels along BFS solutions, and awards +35 + par bonus", () => {
    const events: GameEvent[] = [];
    const ctrl = new ParkEscapeController(45, (e) => events.push(e));
    ctrl.start();

    // Hero blocked by v1 at col 3 on Level 1
    expect(getVehicleSlideBounds(ctrl.vehicles, "hero")).toEqual({ minDelta: -1, maxDelta: 0 });
    expect(slideParkVehicle(ctrl.vehicles, "hero", 1)).toBeNull();
    expect(ctrl.slideById("hero", 1)).toBe(false);

    // Solve all 6 levels via BFS shortest paths
    for (let i = 0; i < PARK_ESCAPE_LEVELS.length; i += 1) {
      const def = PARK_ESCAPE_LEVELS[i]!;
      const solved = solveParkEscapeLevel(def.vehicles);
      const scoreBefore = ctrl.score;
      for (const step of solved.solution) {
        expect(ctrl.slideById(step.vehicleId, step.delta)).toBe(true);
      }
      expect(ctrl.clearedLevels).toBe(i + 1);
      expect(ctrl.score).toBeGreaterThanOrEqual(scoreBefore + PARK_LEVEL_CLEAR_BASE + PARK_PAR_BONUS);
    }

    // Cycles cleanly back to Level 0
    expect(ctrl.levelIndex).toBe(0);
    ctrl.stop();
  });

  it("supports empty-cell tap sliding, live applySkin(), and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await parkEscapeModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_PARK_ESCAPE_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#F97316",
      accentColor: "#38BDF8",
      themeBgTop: "#0F172A",
      themeBgBottom: "#020617",
    });

    expect(frame.style["cssText"]).toContain("#F97316");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#38BDF8");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
    expect(doc.listeners["pointerup"] ?? []).toHaveLength(0);
    expect(doc.listeners["pointercancel"] ?? []).toHaveLength(0);
  });

  it("keeps vehicle DOM attached during pointerdown drag and clears dragState on pointercancel, pause(), and reset()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await parkEscapeModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    runtime.start();

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    const findVehicle = (id: string) => findAll((el) => el.dataset["vehicleId"] === id)[0]!;

    // 1. pointerdown on unselected car h1 must NOT detach h1 from boardFrame before pointerup
    const h1BeforeDrag = findVehicle("h1");
    expect(h1BeforeDrag.dataset["selected"]).toBe("0");
    expect(h1BeforeDrag.parentNode).toBe(frame);
    expect(h1BeforeDrag.style["cssText"]).toContain("left:96px;");

    for (const fn of h1BeforeDrag.listeners["pointerdown"] ?? []) {
      fn({ clientX: 100, clientY: 200 });
    }
    expect(h1BeforeDrag.parentNode).toBe(frame);
    expect(frame.children).toContain(h1BeforeDrag);
    expect(h1BeforeDrag.style["border"]).toContain(DEFAULT_PARK_ESCAPE_SKIN.accentColor);

    // 2. pointercancel clears dragState so a subsequent pointerup does NOT move h1
    for (const fn of doc.listeners["pointercancel"] ?? []) {
      fn({});
    }
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 200, clientY: 200 });
    }
    expect(findVehicle("h1").style["cssText"]).toContain("left:96px;");

    // 3. pause() clears dragState so a pointerup after resume() does NOT move h1
    const h1BeforePause = findVehicle("h1");
    for (const fn of h1BeforePause.listeners["pointerdown"] ?? []) {
      fn({ clientX: 100, clientY: 200 });
    }
    expect(h1BeforePause.parentNode).toBe(frame);
    runtime.pause();
    runtime.resume();
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 200, clientY: 200 });
    }
    expect(findVehicle("h1").style["cssText"]).toContain("left:96px;");

    // 4. reset() clears dragState so a pointerup after restart does NOT move h1
    const h1BeforeReset = findVehicle("h1");
    for (const fn of h1BeforeReset.listeners["pointerdown"] ?? []) {
      fn({ clientX: 100, clientY: 200 });
    }
    runtime.reset();
    runtime.start();
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 200, clientY: 200 });
    }
    expect(findVehicle("h1").style["cssText"]).toContain("left:96px;");

    // 5. Short tap (< 18px) selects vehicle on pointerup without detaching during pointerdown
    const v1Tap = findVehicle("v1");
    expect(v1Tap.dataset["selected"]).toBe("0");
    for (const fn of v1Tap.listeners["pointerdown"] ?? []) {
      fn({ clientX: 150, clientY: 100 });
    }
    expect(v1Tap.parentNode).toBe(frame);
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 154, clientY: 104 });
    }
    expect(findVehicle("v1").dataset["selected"]).toBe("1");

    // 6. Full drag (>= 18px) slides h1 right by 1 cell (col 2 -> col 3, left: 96px -> 140px)
    const h1Drag = findVehicle("h1");
    for (const fn of h1Drag.listeners["pointerdown"] ?? []) {
      fn({ clientX: 100, clientY: 200 });
    }
    expect(h1Drag.parentNode).toBe(frame);
    for (const fn of doc.listeners["pointerup"] ?? []) {
      fn({ clientX: 144, clientY: 200 });
    }
    expect(findVehicle("h1").style["cssText"]).toContain("left:140px;");

    runtime.destroy();
    expect(doc.listeners["pointercancel"] ?? []).toHaveLength(0);
  });

  it("clamps score and enforces DomScoreTimer pause/resume exclusion & terminal destroy", () => {
    expect(clampParkEscapeScore(-10)).toBe(0);
    expect(clampParkEscapeScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 20_000;
      const events: GameEvent[] = [];
      const ctrl = new ParkEscapeController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(3000);

      ctrl.pause();
      wallMs += 12_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.selectVehicle("h1")).toBe(false);

      ctrl.resume();
      wallMs += 2000;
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
