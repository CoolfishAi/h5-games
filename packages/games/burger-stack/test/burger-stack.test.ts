import { describe, expect, it } from "vitest";
import {
  DEFAULT_BURGER_STACK_SKIN,
  burgerStackManifest,
  createBurgerStackState,
  engineParamsSchema,
  moveBurgerPlateTo,
  resolveBurgerStackSkin,
  spawnBurgerItem,
  startBurgerStack,
  stepBurgerStack,
} from "../src/index.js";

describe("burger-stack Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(burgerStackManifest.engineId).toBe("burger-stack");
    expect(burgerStackManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ extra: 1 }).success).toBe(false);

    const resolved = resolveBurgerStackSkin({ themePrimary: "#112233", burgerImage: "" });
    expect(resolved.themePrimary).toBe("#112233");
    expect(resolved.accentColor).toBe(DEFAULT_BURGER_STACK_SKIN.accentColor);
    expect(resolved.burgerImage).toBe("");
  });

  it("stacks 5 clean layers to serve a Mega Burger (+35 bonus) and handles burnt coal hazard", () => {
    const state = createBurgerStackState(30);
    startBurgerStack(state);
    moveBurgerPlateTo(state, 375);

    const kinds = ["patty", "cheese", "lettuce", "tomato", "bun"] as const;
    for (const kind of kinds) {
      const item = spawnBurgerItem(state, () => 0.5, kind, 375);
      item.y = state.plateY - 30 - state.stack.length * 24 - 8;
      stepBurgerStack(state, 0.05, () => 0.5);
    }

    expect(state.burgersServed).toBe(1);
    expect(state.stack.length).toBe(0);
    expect(state.score).toBeGreaterThanOrEqual(85);
    expect(state.combo).toBe(5);

    // Add one clean layer then hit with coal to knock it off and reset combo
    const patty = spawnBurgerItem(state, () => 0.5, "patty", 375);
    patty.y = state.plateY - 38;
    stepBurgerStack(state, 0.05, () => 0.5);
    expect(state.stack.length).toBe(1);

    const coal = spawnBurgerItem(state, () => 0.5, "coal", 375);
    coal.y = state.plateY - 62;
    stepBurgerStack(state, 0.05, () => 0.5);
    expect(state.combo).toBe(0);
    expect(state.stack.length).toBe(0);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createBurgerStackState(1.5);
    startBurgerStack(state);
    state.score = 1995;
    const item = spawnBurgerItem(state, () => 0.5, "bun", 375);
    item.y = state.plateY - 35;
    stepBurgerStack(state, 0.05, () => 0.5);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepBurgerStack(state, 0.05, () => 0.5);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
