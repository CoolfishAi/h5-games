import { describe, expect, it } from "vitest";
import { ObjectPool } from "@h5-games/canvas-kit";
import {
  computeContainRect,
  createBlankFallingItem,
  createInitialSimulationState,
  createSimulationConfig,
  fallingCatchManifest,
  resetFallingItem,
  resolveFallingCatchBackdropMode,
  resolveFallingCatchSkin,
  shouldAssignRelativePosition,
  startSimulationState,
  stepFallingCatchSimulation,
  type FallingItem,
} from "../src/index.js";

function createSequenceRng(values: readonly number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index % values.length] ?? 0.5;
    index += 1;
    return value;
  };
}

describe("falling-catch manifest and multi-theme skin resolution", () => {
  it("declares engine manifest and reskins cleanly between redpacket rain and mooncake rain", () => {
    expect(fallingCatchManifest.engineId).toBe("falling-catch");
    expect(fallingCatchManifest.mode).toBe("score");
    expect(fallingCatchManifest.logicalWidth).toBe(750);
    expect(fallingCatchManifest.logicalHeight).toBe(1120);

    const slotKeys = fallingCatchManifest.skinSlots.map((slot) => slot.key);
    expect(slotKeys).toEqual([
      "themePrimary",
      "themeBgTop",
      "themeBgBottom",
      "catcherLabel",
      "goodItemLabel",
      "bonusItemLabel",
      "hazardItemLabel",
      "bgImage",
      "catcherImage",
      "goodItemImage",
      "bonusItemImage",
      "hazardItemImage",
    ]);

    const containWide = computeContainRect(320, 180, 200, 140);
    expect(containWide.width).toBeCloseTo(200, 3);
    expect(containWide.height).toBeCloseTo(112.5, 3);
    const containTall = computeContainRect(200, 260, 100, 100);
    expect(containTall.height).toBeCloseTo(100, 3);
    expect(containTall.width).toBeCloseTo((200 / 260) * 100, 3);

    const mooncakeSkin = resolveFallingCatchSkin({
      themePrimary: "#D97706",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#0F172A",
      catcherLabel: "玉兔篮",
      goodItemLabel: "月饼",
      bonusItemLabel: "金月",
      hazardItemLabel: "乌云",
    });

    expect(mooncakeSkin.themePrimary).toBe("#D97706");
    expect(mooncakeSkin.themeBgTop).toBe("#1E1B4B");
    expect(mooncakeSkin.catcherLabel).toBe("玉兔篮");
    expect(mooncakeSkin.goodItemLabel).toBe("月饼");

    expect(
      resolveFallingCatchBackdropMode({
        ...mooncakeSkin,
        bgImage: "/assets/nano-banana/midautumn-mooncake-bg.jpg",
      }),
    ).toBe("transparent");
    expect(
      resolveFallingCatchBackdropMode({
        ...mooncakeSkin,
        bgImage: "",
      }),
    ).toBe("gradient");

    expect(shouldAssignRelativePosition("static")).toBe(true);
    expect(shouldAssignRelativePosition("")).toBe(true);
    expect(shouldAssignRelativePosition(undefined)).toBe(true);
    expect(shouldAssignRelativePosition("absolute")).toBe(false);
    expect(shouldAssignRelativePosition("relative")).toBe(false);
  });
});

describe("stepFallingCatchSimulation", () => {
  it("scores +10 for good, +25 for bonus, -15 (clamped at 0) for hazard, and tracks combo streaks", () => {
    const config = createSimulationConfig({ durationSec: 20 });
    const state = createInitialSimulationState(config);
    startSimulationState(state);

    // Suppress automatic spawning for controlled collision assertions
    state.spawnCooldownSec = 99;
    state.catcherX = 375;

    // Place a good item directly above the catcher
    state.items.push({
      id: 1,
      kind: "good",
      x: 375,
      y: config.catcherY - 25,
      width: 76,
      height: 94,
      vy: 300,
      rotation: 0,
      vr: 0,
    });

    const step1 = stepFallingCatchSimulation(
      state,
      { targetX: 375, moveDir: 0 },
      1 / 60,
    );
    expect(step1).toHaveLength(1);
    expect(step1[0]).toMatchObject({
      kind: "caught",
      itemKind: "good",
      rawDelta: 10,
      appliedDelta: 10,
      score: 10,
      combo: 1,
    });

    // Place a bonus item to build combo (+25)
    state.items.push({
      id: 2,
      kind: "bonus",
      x: 375,
      y: config.catcherY - 20,
      width: 86,
      height: 84,
      vy: 360,
      rotation: 0,
      vr: 0,
    });

    const step2 = stepFallingCatchSimulation(
      state,
      { targetX: 375, moveDir: 0 },
      1 / 60,
    );
    expect(step2[0]).toMatchObject({
      kind: "caught",
      itemKind: "bonus",
      rawDelta: 25,
      appliedDelta: 25,
      score: 35,
      combo: 2,
    });
    expect(state.maxCombo).toBe(2);

    // Hit a hazard (-15, combo resets to 0)
    state.items.push({
      id: 3,
      kind: "hazard",
      x: 375,
      y: config.catcherY - 15,
      width: 78,
      height: 84,
      vy: 320,
      rotation: 0,
      vr: 0,
    });

    const step3 = stepFallingCatchSimulation(
      state,
      { targetX: 375, moveDir: 0 },
      1 / 60,
    );
    expect(step3[0]).toMatchObject({
      kind: "caught",
      itemKind: "hazard",
      rawDelta: -15,
      appliedDelta: -15,
      score: 20,
      combo: 0,
    });

    // Hit two more hazards to prove score floors at 0
    state.items.push({
      id: 4,
      kind: "hazard",
      x: 375,
      y: config.catcherY - 10,
      width: 78,
      height: 84,
      vy: 320,
      rotation: 0,
      vr: 0,
    });
    stepFallingCatchSimulation(state, { targetX: 375, moveDir: 0 }, 1 / 60);
    expect(state.score).toBe(5);

    state.items.push({
      id: 5,
      kind: "hazard",
      x: 375,
      y: config.catcherY - 10,
      width: 78,
      height: 84,
      vy: 320,
      rotation: 0,
      vr: 0,
    });
    const floored = stepFallingCatchSimulation(
      state,
      { targetX: 375, moveDir: 0 },
      1 / 60,
    );
    expect(floored[0]).toMatchObject({
      kind: "caught",
      itemKind: "hazard",
      rawDelta: -15,
      appliedDelta: -5,
      score: 0,
      combo: 0,
    });
    expect(state.caughtGood).toBe(1);
    expect(state.caughtBonus).toBe(1);
    expect(state.hitHazard).toBe(3);
  });

  it("clamps catcher within stage bounds for both pointer and keyboard controls", () => {
    const config = createSimulationConfig({ durationSec: 15 });
    const state = createInitialSimulationState(config);
    startSimulationState(state);
    state.spawnCooldownSec = 99;

    stepFallingCatchSimulation(state, { targetX: -500, moveDir: 0 }, 1 / 60);
    const minX = config.catcherWidth / 2 + 16;
    expect(state.catcherX).toBe(minX);

    stepFallingCatchSimulation(state, { targetX: 9999, moveDir: 0 }, 1 / 60);
    const maxX = config.logicalWidth - config.catcherWidth / 2 - 16;
    expect(state.catcherX).toBe(maxX);

    stepFallingCatchSimulation(state, { targetX: null, moveDir: -1 }, 0.5);
    expect(state.catcherX).toBeLessThan(maxX);
    expect(state.catcherX).toBeGreaterThanOrEqual(minX);
  });

  it("recycles all pooled items across spawning, offscreen drops, and finish expiration", () => {
    const pool = new ObjectPool<FallingItem>({
      create: createBlankFallingItem,
      reset: resetFallingItem,
      initialSize: 10,
      maxSize: 32,
    });

    const config = createSimulationConfig({ durationSec: 3 });
    const state = createInitialSimulationState(config);
    startSimulationState(state, (item) => pool.release(item));

    // Deterministic RNG cycling good (0.2), bonus (0.7), hazard (0.9) at center X (0.5)
    const rng = createSequenceRng([0.2, 0.5, 0.5, 0.5, 0.5, 0.7, 0.5, 0.5, 0.5, 0.5]);

    let finishEventCount = 0;
    let finalScore = -1;
    let finalDurationMs = -1;
    let spawnedAny = false;

    for (let frame = 0; frame < 240; frame += 1) {
      const events = stepFallingCatchSimulation(
        state,
        { targetX: 375, moveDir: 0 },
        1 / 60,
        {
          rng,
          acquireItem: () => pool.acquire(),
          releaseItem: (item) => pool.release(item),
        },
      );

      if (state.items.length > 0) {
        spawnedAny = true;
      }

      for (const ev of events) {
        if (ev.kind === "finished") {
          finishEventCount += 1;
          finalScore = ev.score;
          finalDurationMs = ev.durationMs;
        }
      }
    }

    expect(spawnedAny).toBe(true);
    expect(state.status).toBe("finished");
    expect(finishEventCount).toBe(1);
    expect(finalDurationMs).toBe(3000);
    expect(finalScore).toBe(state.score);
    expect(state.items).toHaveLength(0);
    // Every acquired item was cleanly returned to the pool
    expect(pool.getActiveCount()).toBe(0);
  });
});
