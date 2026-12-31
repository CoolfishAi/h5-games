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
  clampLaserMirrorScore,
  computeLaserFastBonus,
  DEFAULT_LASER_MIRROR_SKIN,
  engineParamsSchema,
  LASER_CLEAR_BASE,
  LASER_FAST_BONUS_TOP,
  LASER_MIRROR_LEVELS,
  LaserMirrorController,
  laserMirrorManifest,
  laserMirrorModule,
  reflectLaserDir,
  resolveLaserMirrorSkin,
  traceLaserBeam,
  verifyLaserLevelSolvable,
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
  createElementNS(ns: string, tag: string): StubEl;
  addEventListener(type: string, fn: (e?: unknown) => void): void;
  removeEventListener(type: string, fn: (e?: unknown) => void): void;
}

function createFakeDom(): { container: StubEl; doc: StubDoc; findAll: (pred: (el: StubEl) => boolean) => StubEl[] } {
  const makeEl = (tag: string, doc: StubDoc): StubEl => {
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
  };

  const doc: StubDoc = {
    listeners: {},
    createElement(tag: string): StubEl {
      return makeEl(tag, doc);
    },
    createElementNS(_ns: string, tag: string): StubEl {
      return makeEl(tag, doc);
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
    activityId: parseActivityId("act-laser-mirror"),
    engineId: parseEngineId("laser-mirror"),
    title: "光束折射迷阵 · 45秒棱镜解码",
    subtitle: "5×5 光学网格点击翻转 45° 棱镜，避障折射激光直击水晶靶，满 50 分抽奖",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: DEFAULT_LASER_MIRROR_SKIN.themePrimary,
      accentColor: DEFAULT_LASER_MIRROR_SKIN.accentColor,
      themeBgTop: DEFAULT_LASER_MIRROR_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_LASER_MIRROR_SKIN.themeBgBottom,
      bgImage: DEFAULT_LASER_MIRROR_SKIN.bgImage,
    },
    rules: {
      maxPlaysPerDay: 5,
      minScoreToDraw: 50,
      gameDurationSec: durationSec,
      rulesText: ["rule"],
    },
    share: {
      title: "光束折射迷阵",
      description: "测试",
      imageUrl: "/assets/saas/cover-laser-mirror.jpg",
    },
    prizes: [
      {
        prizeId: parsePrizeId("lm2-miss-1"),
        kind: "none",
        name: "再接再厉",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 100,
      },
    ],
    engineParams: {},
  };
}

describe("laser-mirror 5x5 optical raytracer puzzle engine", () => {
  it("declares valid manifest, strict params schema, and resolves canonical skin", () => {
    expect(GameEngineManifestSchema.safeParse(laserMirrorManifest).success).toBe(true);
    expect(laserMirrorManifest.engineId).toBe("laser-mirror");
    expect(laserMirrorManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ gridSize: 7 }).success).toBe(false);

    const custom = resolveLaserMirrorSkin({
      themePrimary: "#22D3EE",
      accentColor: "#EC4899",
      bgImage: "",
    });
    expect(custom.themePrimary).toBe("#22D3EE");
    expect(custom.accentColor).toBe("#EC4899");
    expect(custom.themeBgBottom).toBe(DEFAULT_LASER_MIRROR_SKIN.themeBgBottom);
    expect(custom.bgImage).toBe("");
  });

  it("verifies reflection rules, cycle guard on 4-mirror loops, and all 6 preset levels", () => {
    expect(reflectLaserDir("right", "/")).toBe("up");
    expect(reflectLaserDir("right", "\\")).toBe("down");
    expect(reflectLaserDir("down", "/")).toBe("left");
    expect(reflectLaserDir("up", "\\")).toBe("left");

    // 4-mirror optical box cycle must terminate cleanly with cycled: true
    const loopResult = traceLaserBeam(
      {
        emitter: { row: 1, col: 2, dir: "right" },
        target: { row: 4, col: 4 },
        walls: [],
      },
      [
        { row: 1, col: 4, kind: "\\" },
        { row: 3, col: 4, kind: "/" },
        { row: 3, col: 1, kind: "\\" },
        { row: 1, col: 1, kind: "/" },
      ],
    );
    expect(loopResult.hitTarget).toBe(false);
    expect(loopResult.cycled).toBe(true);
    expect(loopResult.bounces).toBeGreaterThanOrEqual(4);

    // All 6 curated levels are valid, unsolved initially, and solvable by solutionToggles
    expect(LASER_MIRROR_LEVELS).toHaveLength(6);
    for (const def of LASER_MIRROR_LEVELS) {
      expect(verifyLaserLevelSolvable(def)).toBe(true);
    }
  });

  it("awards +30 + fast-solve bonus & cycles cleanly through all 6 levels", () => {
    expect(computeLaserFastBonus(2000)).toBe(LASER_FAST_BONUS_TOP);
    expect(computeLaserFastBonus(20000)).toBe(0);

    const events: GameEvent[] = [];
    const ctrl = new LaserMirrorController(45, (e) => events.push(e));
    ctrl.start();

    for (let i = 0; i < LASER_MIRROR_LEVELS.length; i += 1) {
      const def = LASER_MIRROR_LEVELS[i]!;
      const beforeScore = ctrl.score;
      for (const mirrorIdx of def.solutionToggles) {
        expect(ctrl.toggleMirrorAt(mirrorIdx)).toBe(true);
      }
      expect(ctrl.clearedLevels).toBe(i + 1);
      expect(ctrl.score).toBeGreaterThanOrEqual(beforeScore + LASER_CLEAR_BASE + LASER_FAST_BONUS_TOP);
    }
    expect(ctrl.levelIndex).toBe(0);
    ctrl.stop();
  });

  it("renders SVG laser overlay, updates colors on live applySkin(), and cleans up on destroy()", async () => {
    const { container, doc, findAll } = createFakeDom();
    const runtime = await laserMirrorModule.mount({
      container: container as unknown as HTMLElement,
      snapshot: makeSnapshot(45),
      hostEnv: "browser",
      muted: false,
      emit: () => {},
    });

    const beamBefore = findAll((el) => el.attributes["data-role"] === "laser-beam")[0]!;
    expect(beamBefore.attributes["stroke"]).toBe(DEFAULT_LASER_MIRROR_SKIN.themePrimary);

    runtime.applySkin({
      themePrimary: "#38BDF8",
      accentColor: "#FACC15",
      themeBgTop: "#0F172A",
      themeBgBottom: "#020617",
    });

    const beamAfter = findAll((el) => el.attributes["data-role"] === "laser-beam")[0]!;
    expect(beamAfter.attributes["stroke"]).toBe("#38BDF8");
    const status = findAll((el) => el.dataset["role"] === "status-line")[0]!;
    expect(status.style["color"]).toBe("#FACC15");

    runtime.destroy();
    expect(container.children).toHaveLength(0);
    expect(doc.listeners["keydown"] ?? []).toHaveLength(0);
  });

  it("clamps score and enforces DomScoreTimer pause/resume exclusion & terminal destroy", () => {
    expect(clampLaserMirrorScore(-20)).toBe(0);
    expect(clampLaserMirrorScore(9999)).toBe(2000);

    vi.useFakeTimers();
    try {
      let wallMs = 40_000;
      const events: GameEvent[] = [];
      const ctrl = new LaserMirrorController(10, (e) => events.push(e), undefined, () => wallMs);
      ctrl.start();

      wallMs += 2000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(2000);

      ctrl.pause();
      wallMs += 18_000;
      vi.advanceTimersByTime(500);
      expect(ctrl.toggleMirrorAt(0)).toBe(false);

      ctrl.resume();
      wallMs += 2000;
      vi.advanceTimersByTime(100);
      expect(ctrl.elapsedMs).toBe(4000);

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
