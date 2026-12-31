import { describe, expect, it } from "vitest";
import {
  ActivitySnapshotSchema,
  type GameEvent,
} from "@h5-games/contract";
import {
  FRUIT_TIERS,
  createMelonMergeState,
  dropMelonFruit,
  engineParamsSchema,
  melonMergeManifest,
  melonMergeModule,
  resolveMelonMergeSkin,
  setMelonDropperX,
  startMelonMerge,
  stepMelonMerge,
} from "../src/index.js";

describe("melon-merge score engine", () => {
  it("declares score manifest, 7 fruit tiers, strict params schema, and resolves canonical skin", () => {
    expect(melonMergeManifest.engineId).toBe("melon-merge");
    expect(melonMergeManifest.mode).toBe("score");
    expect(melonMergeManifest.logicalWidth).toBe(750);
    expect(melonMergeManifest.logicalHeight).toBe(900);
    expect(FRUIT_TIERS).toHaveLength(7);
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);
    expect(resolveMelonMergeSkin({ themePrimary: "#22AA55" }).themePrimary).toBe("#22AA55");
  });

  it("drops fruits with cooldown and merges same-tier pairs into tier+1 with escalating score", () => {
    const state = createMelonMergeState(45);
    startMelonMerge(state);
    setMelonDropperX(state, 375);

    const first = dropMelonFruit(state);
    expect(first).not.toBeNull();
    // Cooldown prevents immediate double drop
    expect(dropMelonFruit(state)).toBeNull();

    // Place two tier-5 peaches touching to verify golden watermelon synthesis (+150)
    state.fruits = [
      { id: 10, tier: 5, x: 340, y: 740, vx: 20, vy: 0, r: 78, age: 0.5, merged: false },
      { id: 11, tier: 5, x: 420, y: 740, vx: -20, vy: 0, r: 78, age: 0.5, merged: false },
    ];
    const res = stepMelonMerge(state, 0.04);
    expect(res.mergeCount).toBe(1);
    expect(res.melonSynthesized).toBe(true);
    expect(res.scoreDelta).toBeGreaterThanOrEqual(150);
    expect(state.fruits.some((f) => f.tier === 6)).toBe(true);
  });

  it("completes at durationSec and clamps score within [0, 2000]", () => {
    const state = createMelonMergeState(2);
    startMelonMerge(state);
    state.score = 1990;
    state.fruits = [
      { id: 1, tier: 4, x: 350, y: 760, vx: 10, vy: 0, r: 64, age: 0.5, merged: false },
      { id: 2, tier: 4, x: 410, y: 760, vx: -10, vy: 0, r: 64, age: 0.5, merged: false },
    ];

    for (let i = 0; i < 60; i += 1) {
      stepMelonMerge(state, 0.05);
      if (state.phase === "ended") break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });

  it("ignores pointercancel and stray pointerup without an active pointerdown", async () => {
    const listeners = new Map<string, Set<(event: unknown) => void>>();
    const translateYs: number[] = [];
    const fakeGrad = { addColorStop() {} };
    const fakeCtx = {
      save() {},
      restore() {},
      clearRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      arcTo() {},
      closePath() {},
      fill() {},
      stroke() {},
      clip() {},
      translate(_x: number, y: number) {
        translateYs.push(y);
      },
      rotate() {},
      scale() {},
      setTransform() {},
      setLineDash() {},
      fillText() {},
      strokeText() {},
      ellipse() {},
      quadraticCurveTo() {},
      arc() {},
      createLinearGradient: () => fakeGrad,
      createRadialGradient: () => fakeGrad,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      lineCap: "butt",
      font: "",
      textAlign: "left",
      textBaseline: "alphabetic",
      globalAlpha: 1,
    };
    const fakeCanvas = {
      width: 0,
      height: 0,
      style: { cssText: "", width: "", height: "" },
      parentElement: null as unknown,
      setAttribute() {},
      getContext: () => fakeCtx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 450 }),
      addEventListener(type: string, fn: (event: unknown) => void) {
        const set = listeners.get(type) ?? new Set();
        set.add(fn);
        listeners.set(type, set);
      },
      removeEventListener(type: string, fn: (event: unknown) => void) {
        listeners.get(type)?.delete(fn);
      },
    };
    const fakeContainer = {
      clientWidth: 375,
      clientHeight: 450,
      textContent: "",
      ownerDocument: {
        defaultView: {
          devicePixelRatio: 1,
          addEventListener() {},
          removeEventListener() {},
        },
        createElement: () => fakeCanvas,
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 450 }),
      appendChild(child: typeof fakeCanvas) {
        child.parentElement = this;
      },
      removeChild(child: typeof fakeCanvas) {
        child.parentElement = null;
      },
    };

    const events: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-melon-merge",
      engineId: "melon-merge",
      title: "合成大西瓜",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: {},
      rules: { maxPlaysPerDay: 5, minScoreToDraw: 100, gameDurationSec: 45, rulesText: ["规则"] },
      share: { title: "合成大西瓜", description: "测试", imageUrl: "/assets/test.jpg" },
      prizes: [{ prizeId: "p1", kind: "none", name: "谢谢参与", imageUrl: "/assets/p.jpg", weight: 100 }],
      engineParams: {},
    });

    const runtime = await melonMergeModule.mount({
      container: fakeContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (event) => events.push(event),
    });

    runtime.start();
    const captureFrameYs = (): readonly number[] => {
      translateYs.length = 0;
      runtime.applySkin({});
      return [...translateYs];
    };

    expect(listeners.get("pointercancel")?.size).toBe(1);
    expect(listeners.get("pointerup")?.size).toBe(1);

    const beforeYs = captureFrameYs();
    expect(beforeYs).toContain(132);
    expect(beforeYs.some((y) => y >= 135)).toBe(false);

    // Stray pointerup without pointerdown must not drop a fruit
    for (const fn of listeners.get("pointerup") ?? []) {
      fn({ pointerId: 99, clientX: 180, clientY: 200 });
    }
    const afterStrayYs = captureFrameYs();
    expect(afterStrayYs).toContain(132);
    expect(afterStrayYs.some((y) => y >= 135)).toBe(false);

    // pointerdown followed by pointercancel must not drop a fruit, even if pointerup follows
    for (const fn of listeners.get("pointerdown") ?? []) {
      fn({ pointerId: 7, clientX: 180, clientY: 200 });
    }
    for (const fn of listeners.get("pointercancel") ?? []) {
      fn({ pointerId: 7, clientX: 180, clientY: 200 });
    }
    for (const fn of listeners.get("pointerup") ?? []) {
      fn({ pointerId: 7, clientX: 180, clientY: 200 });
    }
    const afterCancelYs = captureFrameYs();
    expect(afterCancelYs).toContain(132);
    expect(afterCancelYs.some((y) => y >= 135)).toBe(false);

    // Valid pointerdown + matching pointerup drops a real fruit at y=138 and hides preview at y=132 during cooldown
    for (const fn of listeners.get("pointerdown") ?? []) {
      fn({ pointerId: 8, clientX: 180, clientY: 200 });
    }
    for (const fn of listeners.get("pointerup") ?? []) {
      fn({ pointerId: 8, clientX: 180, clientY: 200 });
    }
    const afterDropYs = captureFrameYs();
    expect(afterDropYs).not.toContain(132);
    expect(afterDropYs.some((y) => y >= 135)).toBe(true);

    runtime.destroy();
  });
});
