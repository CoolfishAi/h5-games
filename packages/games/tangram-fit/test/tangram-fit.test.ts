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
  clampTangramScore,
  coordToIndex,
  DEFAULT_TANGRAM_FIT_SKIN,
  engineParamsSchema,
  findSnapPlacement,
  getPuzzleSilhouetteSet,
  normalizeCoords,
  resolveTangramFitSkin,
  rotateCoordsCW,
  TANGRAM_CLEAR_BONUS,
  TANGRAM_PIECE_POINTS,
  TANGRAM_PUZZLES,
  TangramFitController,
  tangramFitManifest,
  tangramFitModule,
  verifyTangramPuzzlePartition,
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
    activityId: parseActivityId("act-tangram-fit"),
    engineId: parseEngineId("tangram-fit"),
    title: "国潮七巧板拼影 · 45秒几何妙拼",
    subtitle: "旋转拼接彩块填满国潮几何剪影，连闯满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_TANGRAM_FIT_SKIN.themePrimary,
      accentColor: DEFAULT_TANGRAM_FIT_SKIN.accentColor,
      themeBgTop: DEFAULT_TANGRAM_FIT_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_TANGRAM_FIT_SKIN.themeBgBottom,
      bgImage: DEFAULT_TANGRAM_FIT_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "国潮七巧板拼影",
      description: "测试",
      imageUrl: "/assets/saas/cover-tangram-fit.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("tg2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("tangram-fit DOM polyomino puzzle engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(tangramFitManifest).success).toBe(true);
    expect(tangramFitManifest.engineId).toBe("tangram-fit");
    expect(tangramFitManifest.mode).toBe("score");
    expect(tangramFitManifest.logicalWidth).toBe(390);
    expect(tangramFitManifest.logicalHeight).toBe(520);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ pieces: 7 }).success).toBe(false);

    const custom = resolveTangramFitSkin({
      themePrimary: "#BE123C",
      accentColor: "#FACC15",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#BE123C");
    expect(custom.accentColor).toBe("#FACC15");
    expect(custom.themeBgTop).toBe(DEFAULT_TANGRAM_FIT_SKIN.themeBgTop);
    expect(custom.bgImage).toBe("");
  });

  it("validates all 6 curated silhouettes have exact disjoint polyomino partitions and rotation invariants", () => {
    expect(TANGRAM_PUZZLES).toHaveLength(6);
    for (const puzzle of TANGRAM_PUZZLES) {
      expect(puzzle.pieces.length).toBeGreaterThanOrEqual(3);
      expect(puzzle.pieces.length).toBeLessThanOrEqual(4);
      expect(verifyTangramPuzzlePartition(puzzle)).toBe(true);

      const silhouette = getPuzzleSilhouetteSet(puzzle);
      const occupied = new Set<number>();
      for (const piece of puzzle.pieces) {
        // Rotating 4 quarter-turns returns identical normalized shape
        expect(rotateCoordsCW(piece.targetCells, 4)).toEqual(
          normalizeCoords(piece.targetCells),
        );
        // Snapping piece at its first target cell fits cleanly
        const [r, c] = piece.targetCells[0]!;
        const snap = findSnapPlacement(
          silhouette,
          occupied,
          normalizeCoords(piece.targetCells),
          r,
          c,
        );
        expect(snap).not.toBeNull();
        for (const idx of piece.targetCells.map(([pr, pc]) => coordToIndex(pr, pc))) {
          occupied.add(idx);
        }
      }
      expect(occupied.size).toBe(silhouette.size);
    }
  });

  it("rotates and snaps pieces cleanly, prevents lift/re-place double scoring, and clears all 6 silhouettes", () => {
    const events: GameEvent[] = [];
    const ctrl = new TangramFitController(45, (e) => events.push(e));
    ctrl.start();

    // Test lift & re-place anti-farm on puzzle 0 piece 0
    const firstPiece = ctrl.pieces[0]!;
    while (firstPiece.rotation !== 0) {
      expect(ctrl.rotateSelected()).toBe(true);
    }
    const [r0, c0] = firstPiece.def.targetCells[0]!;
    const idx0 = coordToIndex(r0, c0);
    expect(ctrl.tapBoardCell(idx0)).toBe(true);
    expect(ctrl.score).toBe(TANGRAM_PIECE_POINTS);

    // Tap placed piece to lift it back to tray, then re-place -> score MUST stay 12
    expect(ctrl.tapBoardCell(idx0)).toBe(true);
    expect(firstPiece.placedIndices).toBeNull();
    expect(ctrl.tapBoardCell(idx0)).toBe(true);
    expect(ctrl.score).toBe(TANGRAM_PIECE_POINTS);

    // Solve remaining pieces of puzzle 0 + puzzles 1..5
    for (let pIdx = 0; pIdx < TANGRAM_PUZZLES.length; pIdx += 1) {
      const startCleared = ctrl.clearedCount;
      for (const piece of [...ctrl.pieces]) {
        if (piece.placedIndices !== null) continue;
        expect(ctrl.selectPiece(piece.def.id)).toBe(true);
        while (piece.rotation !== 0) {
          ctrl.rotateSelected();
        }
        // Try target cells until exact placement matches target
        const targetIdx = coordToIndex(
          piece.def.targetCells[0]![0],
          piece.def.targetCells[0]![1],
        );
        expect(ctrl.tapBoardCell(targetIdx)).toBe(true);
      }
      expect(ctrl.clearedCount).toBe(startCleared + 1);
    }

    expect(ctrl.clearedCount).toBe(6);
    expect(ctrl.score).toBeGreaterThanOrEqual(
      6 * TANGRAM_CLEAR_BONUS + 20 * TANGRAM_PIECE_POINTS,
    );
    ctrl.stop();
  });

  it("supports live applySkin re-theming and clean destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await tangramFitModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const frame = findAll((el) => el.dataset["role"] === "board-frame")[0]!;
    expect(frame.style["cssText"]).toContain(DEFAULT_TANGRAM_FIT_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#9333EA",
      accentColor: "#38BDF8",
      themeBgTop: "#3B0764",
      themeBgBottom: "#090214",
    });

    expect(frame.style["cssText"]).toContain("#9333EA");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#38BDF8");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("clamps score to [0, 2000] and finishes cleanly after duration expires", () => {
    expect(clampTangramScore(-5)).toBe(0);
    expect(clampTangramScore(4200)).toBe(2000);

    const events: GameEvent[] = [];
    const ctrl = new TangramFitController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.score = 1995;
    const p0 = ctrl.pieces[0]!;
    while (p0.rotation !== 0) ctrl.rotateSelected();
    ctrl.tapBoardCell(coordToIndex(p0.def.targetCells[0]![0], p0.def.targetCells[0]![1]));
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
      let wallMs = 70_000;
      const events: GameEvent[] = [];
      const ctrl = new TangramFitController(10, (e) => events.push(e), undefined, () => wallMs);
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
      expect(ctrl.rotateSelected()).toBe(false);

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
