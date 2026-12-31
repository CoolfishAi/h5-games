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
  BRIDGES_HASHI_LEVELS,
  BridgesHashiController,
  bridgesHashiManifest,
  bridgesHashiModule,
  clampBridgesHashiScore,
  computeHashiSegments,
  DEFAULT_BRIDGES_HASHI_SKIN,
  engineParamsSchema,
  HASHI_SOLVE_BASE_POINTS,
  hasCrossingBridges,
  isHashiConnected,
  isHashiSolved,
  makeHashiSegmentKey,
  resolveBridgesHashiSkin,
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
    activityId: parseActivityId("act-bridges-hashi"),
    engineId: parseEngineId("bridges-hashi"),
    title: "孤岛连桥解谜 · 45秒海岛连通",
    subtitle: "5×5 碧海群岛数桥解谜",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_BRIDGES_HASHI_SKIN.themePrimary,
      accentColor: DEFAULT_BRIDGES_HASHI_SKIN.accentColor,
      themeBgTop: DEFAULT_BRIDGES_HASHI_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_BRIDGES_HASHI_SKIN.themeBgBottom,
      bgImage: DEFAULT_BRIDGES_HASHI_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "孤岛连桥解谜",
      description: "测试",
      imageUrl: "/assets/saas/cover-bridges-hashi.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("bh5-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("bridges-hashi 5x5 Hashiwokakero island puzzle engine", () => {
  it("declares valid manifest, strict empty params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(bridgesHashiManifest).success).toBe(true);
    expect(bridgesHashiManifest.engineId).toBe("bridges-hashi");
    expect(bridgesHashiManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ grid: 7 }).success).toBe(false);

    const custom = resolveBridgesHashiSkin({
      themePrimary: "#14B8A6",
      accentColor: "#FDE047",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#14B8A6");
    expect(custom.accentColor).toBe("#FDE047");
    expect(custom.themeBgBottom).toBe(DEFAULT_BRIDGES_HASHI_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("verifies all 5 curated Hashi levels are crossing-free, connected, and solvable", () => {
    expect(BRIDGES_HASHI_LEVELS).toHaveLength(5);
    for (const level of BRIDGES_HASHI_LEVELS) {
      const segments = computeHashiSegments(level.islands);
      const segKeys = new Set(segments.map((s) => s.key));
      expect(isHashiSolved(level, segments, {})).toBe(false);

      const solvedBridges: Record<string, number> = {};
      for (const edge of level.solution) {
        const key = makeHashiSegmentKey(edge.a, edge.b);
        expect(segKeys.has(key)).toBe(true);
        solvedBridges[key] = edge.count;
      }

      expect(hasCrossingBridges(segments, solvedBridges)).toBe(false);
      expect(isHashiConnected(level.islands, segments, solvedBridges)).toBe(true);
      expect(isHashiSolved(level, segments, solvedBridges)).toBe(true);
    }
  });

  it("blocks crossing bridges, rejects disconnected subgraphs, and solves all 5 archipelagos with combo scoring", () => {
    const events: GameEvent[] = [];
    const ctrl = new BridgesHashiController(45, (e) => events.push(e));
    ctrl.start();

    // Test tapIsland cycling 0 -> 1 -> 2 -> 0 on Level 0 (0-1)
    expect(ctrl.tapIsland(0)).toBe(true);
    expect(ctrl.tapIsland(1)).toBe(true);
    expect(ctrl.bridges["0-1"]).toBe(1);
    expect(ctrl.toggleSegment("0-1")).toBe(true);
    expect(ctrl.bridges["0-1"]).toBe(2);
    expect(ctrl.toggleSegment("0-1")).toBe(true);
    expect(ctrl.bridges["0-1"]).toBe(0);

    // Solve all 5 levels cleanly
    let expectedScore = 0;
    for (let i = 0; i < BRIDGES_HASHI_LEVELS.length; i += 1) {
      const level = BRIDGES_HASHI_LEVELS[i]!;

      // On Level 3 (index 2: 双湾灯塔), verify crossing bridge 3-4 vs 1-5 is blocked!
      if (i === 2) {
        expect(ctrl.toggleSegment("3-4")).toBe(true);
        expect(ctrl.bridges["3-4"]).toBe(1);
        expect(ctrl.toggleSegment("1-5")).toBe(false); // crosses 3-4 at (2,2)!
        expect(ctrl.bridges["1-5"]).toBe(0);
        // Remove 3-4 back to 0 (1 -> 2 -> 0)
        expect(ctrl.toggleSegment("3-4")).toBe(true);
        expect(ctrl.toggleSegment("3-4")).toBe(true);
        expect(ctrl.bridges["3-4"]).toBe(0);
      }

      for (const edge of level.solution) {
        const key = makeHashiSegmentKey(edge.a, edge.b);
        for (let k = 0; k < edge.count; k += 1) {
          expect(ctrl.toggleSegment(key)).toBe(true);
        }
      }
      const comboBonus = Math.min(25, i * 5);
      expectedScore += HASHI_SOLVE_BASE_POINTS + comboBonus;
      expect(ctrl.clearedLevels).toBe(i + 1);
      expect(ctrl.score).toBe(expectedScore);
    }

    // Cycles cleanly back to Level 0; requestHint highlights an edge without placing bridges or scoring
    expect(ctrl.levelIndex).toBe(0);
    expect(ctrl.combo).toBe(5);
    const scoreBeforeHint = ctrl.score;
    const clearedBeforeHint = ctrl.clearedLevels;
    const hint = ctrl.requestHint();
    expect(hint).not.toBeNull();
    expect(ctrl.hintTarget).toEqual(hint);
    expect(ctrl.combo).toBe(0);
    expect(ctrl.score).toBe(scoreBeforeHint);
    expect(ctrl.clearedLevels).toBe(clearedBeforeHint);
    expect(Object.values(ctrl.bridges).every((c) => c === 0)).toBe(true);
    ctrl.stop();
  });

  it("never places bridges, increases score, or completes levels when spamming requestHint / H / hint button, while showing visual hint target", async () => {
    const { container, doc, findAll } = createFakeDom();
    const events: GameEvent[] = [];
    const runtime = await bridgesHashiModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: (e) => events.push(e),
    });

    runtime.start();

    const hintBtn = findAll((el) => el.dataset["action"] === "hint-bridge")[0]!;
    expect(hintBtn).toBeDefined();

    // Spam hint button and 'H' hotkey 20 times in a row
    for (let i = 0; i < 10; i += 1) {
      for (const fn of hintBtn.listeners["click"] ?? []) fn({});
      for (const fn of doc.listeners["keydown"] ?? []) {
        fn({ key: "H", preventDefault: () => {} });
      }
    }

    // Score never increased and level never advanced
    const positiveScoreEvents = events.filter(
      (e) => e.kind === "score" && (e.score > 0 || e.delta > 0),
    );
    expect(positiveScoreEvents).toHaveLength(0);
    const finishEvents = events.filter((e) => e.kind === "finish");
    expect(finishEvents).toHaveLength(0);

    // No bridges were auto-placed on any segment
    const slots = findAll((el) => el.dataset["segmentKey"] !== undefined);
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.dataset["bridgeCount"] === "0")).toBe(true);

    // Visual hint target is shown: glowing dashed amber guide + 2 pulsing endpoint islands + status message
    const hintedSlots = slots.filter((s) => s.dataset["hint"] === "1");
    expect(hintedSlots).toHaveLength(1);
    const guides = findAll((el) => el.dataset["role"] === "hint-guide");
    expect(guides).toHaveLength(1);
    expect(guides[0]!.style["cssText"]).toContain("dashed");
    expect(guides[0]!.style["cssText"]).toContain("#FBBF24");

    const pulsingIslands = findAll((el) => el.dataset["hintEndpoint"] === "1");
    expect(pulsingIslands).toHaveLength(2);
    expect(
      pulsingIslands.every((el) => (el.style["cssText"] ?? "").includes("hashi-hint-pulse")),
    ).toBe(true);

    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.textContent).toContain("航标提示");
    expect(status.textContent).toContain("岛#1");
    expect(status.textContent).toContain("岛#2");

    // Controller-level spam check as well
    const ctrlEvents: GameEvent[] = [];
    const ctrl = new BridgesHashiController(45, (e) => ctrlEvents.push(e));
    ctrl.start();
    for (let i = 0; i < 20; i += 1) {
      const target = ctrl.requestHint();
      expect(target).not.toBeNull();
      expect(target!.segmentKey).toBe("0-1");
    }
    expect(ctrl.score).toBe(0);
    expect(ctrl.clearedLevels).toBe(0);
    expect(ctrl.levelIndex).toBe(0);
    expect(Object.values(ctrl.bridges).every((c) => c === 0)).toBe(true);
    expect(ctrl.hintTarget?.segmentKey).toBe("0-1");

    // Manually placing a bridge clears the visual hint
    expect(ctrl.toggleSegment("0-1")).toBe(true);
    expect(ctrl.hintTarget).toBeNull();

    ctrl.stop();
    runtime.destroy();
  });

  it("supports live applySkin() updates and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await bridgesHashiModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_BRIDGES_HASHI_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#14B8A6",
      accentColor: "#FDE047",
      themeBgTop: "#134E4A",
      themeBgBottom: "#041D1D",
    });

    expect(frame.style["cssText"]).toContain("#14B8A6");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#FDE047");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("enforces rush-expiry syncClock(), pause/resume exclusion, score clamping, and terminal destroy", () => {
    expect(clampBridgesHashiScore(-20)).toBe(0);
    expect(clampBridgesHashiScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 20_000;
      const events: GameEvent[] = [];
      const ctrl = new BridgesHashiController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      wallMs += 4000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(4000);

      ctrl.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.toggleSegment("0-1")).toBe(false);

      ctrl.resume();
      // Rush-expiry: wall clock jumps past 10s deadline BEFORE interval ticks
      wallMs += 7000;
      expect(ctrl.toggleSegment("0-1")).toBe(false);
      expect(ctrl.phase).toBe("ended");
      expect(ctrl.bridges["0-1"]).toBe(0);
      expect(events.some((e) => e.kind === "finish" && e.score === 0)).toBe(true);

      const ctrl2 = new BridgesHashiController(10, (e) => events.push(e), undefined, () => wallMs);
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
