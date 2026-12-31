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
  buildGoFormationBoard,
  clampGoCaptureScore,
  DEFAULT_GO_CAPTURE_SKIN,
  engineParamsSchema,
  findGoGroup,
  GO_BLACK,
  GO_CAPTURE_FORMATIONS,
  GO_EMPTY,
  GO_STAGE_CLEAR_BONUS,
  GO_STONE_CAPTURE_POINTS,
  GO_WHITE,
  GoCaptureController,
  goCaptureManifest,
  goCaptureModule,
  goIndex,
  listGoGroups,
  resolveGoCaptureSkin,
  tryPlaceGoStone,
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
    activityId: parseActivityId("act-go-capture"),
    engineId: parseEngineId("go-capture"),
    title: "围棋极速提子 · 160款压轴巅峰",
    subtitle: "7×7 围棋实战打吃提子压轴巅峰",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_GO_CAPTURE_SKIN.themePrimary,
      accentColor: DEFAULT_GO_CAPTURE_SKIN.accentColor,
      themeBgTop: DEFAULT_GO_CAPTURE_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_GO_CAPTURE_SKIN.themeBgBottom,
      bgImage: DEFAULT_GO_CAPTURE_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 60,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "围棋极速提子",
      description: "测试",
      imageUrl: "/assets/saas/cover-go-capture.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("gc5-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("go-capture 7x7 Go liberty & capture Grand Finale engine", () => {
  it("declares valid manifest, strict empty params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(goCaptureManifest).success).toBe(true);
    expect(goCaptureManifest.engineId).toBe("go-capture");
    expect(goCaptureManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ komi: 6.5 }).success).toBe(false);

    const custom = resolveGoCaptureSkin({
      themePrimary: "#B45309",
      accentColor: "#FDE68A",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#B45309");
    expect(custom.accentColor).toBe("#FDE68A");
    expect(custom.themeBgBottom).toBe(DEFAULT_GO_CAPTURE_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("computes flood-fill group liberties accurately, rejects suicide, and allows capture-before-suicide", () => {
    // Pure suicide at (0,0) surrounded by White at (0,1) and (1,0)
    const suicideBoard = Array.from({ length: 49 }, () => GO_EMPTY) as (0 | 1 | 2)[];
    suicideBoard[goIndex(0, 1)] = GO_WHITE;
    suicideBoard[goIndex(1, 0)] = GO_WHITE;
    const suicide = tryPlaceGoStone(suicideBoard, goIndex(0, 0), GO_BLACK);
    expect(suicide.ok).toBe(false);
    expect(suicide.reason).toBe("suicide");

    // Capture-before-suicide: if White at (0,1) and (1,0) have NO other liberties, Black playing (0,0) captures them!
    const snapBoard = [...suicideBoard];
    snapBoard[goIndex(0, 2)] = GO_BLACK;
    snapBoard[goIndex(1, 1)] = GO_BLACK;
    snapBoard[goIndex(2, 0)] = GO_BLACK;
    const capture = tryPlaceGoStone(snapBoard, goIndex(0, 0), GO_BLACK);
    expect(capture.ok).toBe(true);
    expect(capture.capturedIndices).toEqual([goIndex(0, 1), goIndex(1, 0)]);
    expect(capture.ownLiberties).toBe(2);
    expect(findGoGroup(capture.board, goIndex(0, 0))?.liberties).toEqual([
      goIndex(0, 1),
      goIndex(1, 0),
    ]);
  });

  it("verifies all 6 curated 7x7 formations start legally with White groups at 1-2 liberties and can all be captured", () => {
    expect(GO_CAPTURE_FORMATIONS).toHaveLength(6);
    for (const def of GO_CAPTURE_FORMATIONS) {
      const board = buildGoFormationBoard(def);
      const blacks = listGoGroups(board, GO_BLACK);
      const whites = listGoGroups(board, GO_WHITE);
      expect(whites.length).toBeGreaterThanOrEqual(1);
      for (const b of blacks) {
        expect(b.liberties.length).toBeGreaterThanOrEqual(1);
      }
      for (const w of whites) {
        expect(w.liberties.length).toBeGreaterThanOrEqual(1);
        expect(w.liberties.length).toBeLessThanOrEqual(2);
      }
    }

    const events: GameEvent[] = [];
    const ctrl = new GoCaptureController(45, (e) => events.push(e));
    ctrl.start();

    // F1: single stone atari at (3,4)
    expect(ctrl.placeBlackStone(goIndex(3, 4))).toBe(true);
    expect(ctrl.clearedStages).toBe(1);
    expect(ctrl.capturedStones).toBe(1);
    expect(ctrl.score).toBe(GO_STONE_CAPTURE_POINTS + GO_STAGE_CLEAR_BONUS);

    // F2: corner double capture at (0,2)
    expect(ctrl.placeBlackStone(goIndex(0, 2))).toBe(true);
    expect(ctrl.clearedStages).toBe(2);
    expect(ctrl.capturedStones).toBe(3);

    // F3: capture group A at (2,4) -> White escapes tactically to (5,2) -> Black seals (5,3) then captures at (6,2)!
    expect(ctrl.placeBlackStone(goIndex(2, 4))).toBe(true);
    expect(ctrl.clearedStages).toBe(2);
    expect(ctrl.lastWhiteMove).toBe(goIndex(5, 2)); // real white counter-move!
    expect(ctrl.placeBlackStone(goIndex(5, 3))).toBe(true);
    expect(ctrl.placeBlackStone(goIndex(6, 2))).toBe(true);
    expect(ctrl.clearedStages).toBe(3);

    // F4: 3-stone center net -> play (3,5) then (3,1)
    expect(ctrl.placeBlackStone(goIndex(3, 5))).toBe(true);
    expect(ctrl.placeBlackStone(goIndex(3, 1))).toBe(true);
    expect(ctrl.clearedStages).toBe(4);

    // F5: edge 3-stone net -> play (0,6) then (2,5)
    expect(ctrl.placeBlackStone(goIndex(0, 6))).toBe(true);
    expect(ctrl.placeBlackStone(goIndex(2, 5))).toBe(true);
    expect(ctrl.clearedStages).toBe(5);

    // F6: Grand Finale 6-stone dual dragon -> capture corner at (6,6), then seal (2,4) & (3,4)
    expect(ctrl.placeBlackStone(goIndex(6, 6))).toBe(true);
    expect(ctrl.placeBlackStone(goIndex(2, 4))).toBe(true);
    expect(ctrl.placeBlackStone(goIndex(3, 4))).toBe(true);
    expect(ctrl.clearedStages).toBe(6);
    expect(ctrl.stageIndex).toBe(0); // cycles cleanly back!
    ctrl.stop();
  });

  it("renders live atari liberty badges, supports live applySkin() updates, and cleans up on destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await goCaptureModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    // F1 renders 1-liberty badge on White stone (3,3) and atari target dot on (3,4)
    const whiteCell = findAll((el) => el.dataset["cellIndex"] === String(goIndex(3, 3)))[0]!;
    expect(whiteCell.dataset["liberties"]).toBe("1");
    const targetCell = findAll((el) => el.dataset["cellIndex"] === String(goIndex(3, 4)))[0]!;
    expect(targetCell.dataset["atariTarget"]).toBe("1");

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_GO_CAPTURE_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#B45309",
      accentColor: "#FDE68A",
      themeBgTop: "#451A03",
      themeBgBottom: "#180B04",
    });

    expect(frame.style["cssText"]).toContain("#B45309");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#FDE68A");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("enforces rush-expiry syncClock(), pause/resume exclusion, score clamping, and terminal destroy", () => {
    expect(clampGoCaptureScore(-10)).toBe(0);
    expect(clampGoCaptureScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      const ctrl = new GoCaptureController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(3000);

      ctrl.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.placeBlackStone(goIndex(3, 4))).toBe(false);

      ctrl.resume();
      // Rush-expiry: wall clock jumps past 10s deadline BEFORE interval ticks
      wallMs += 8000;
      expect(ctrl.placeBlackStone(goIndex(3, 4))).toBe(false);
      expect(ctrl.phase).toBe("ended");
      expect(ctrl.score).toBe(0);
      expect(ctrl.capturedStones).toBe(0);
      expect(events.some((e) => e.kind === "finish" && e.score === 0)).toBe(true);

      const ctrl2 = new GoCaptureController(10, (e) => events.push(e), undefined, () => wallMs);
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
