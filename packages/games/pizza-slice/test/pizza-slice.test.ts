import { describe, expect, it } from "vitest";
import {
  DEFAULT_PIZZA_SLICE_SKIN,
  createPizzaSliceState,
  engineParamsSchema,
  pizzaSliceManifest,
  resolvePizzaSliceSkin,
  slicePizza,
  startPizzaSlice,
  stepPizzaSlice,
} from "../src/index.js";

describe("pizza-slice Canvas 2D score engine", () => {
  it("declares valid score manifest, strict params schema, and resolves canonical skin", () => {
    expect(pizzaSliceManifest.engineId).toBe("pizza-slice");
    expect(pizzaSliceManifest.mode).toBe("score");
    expect(engineParamsSchema.safeParse({}).success).toBe(true);
    expect(engineParamsSchema.safeParse({ bad: 1 }).success).toBe(false);

    const resolved = resolvePizzaSliceSkin({ themePrimary: "#991B1B" });
    expect(resolved.themePrimary).toBe("#991B1B");
    expect(resolved.accentColor).toBe(DEFAULT_PIZZA_SLICE_SKIN.accentColor);
    expect(resolved.pizzaImage).toBe(DEFAULT_PIZZA_SLICE_SKIN.pizzaImage);
  });

  it("slices aligned cuts (+15 each) and serves completed pizza for +30 combo bonus", () => {
    const state = createPizzaSliceState(30);
    startPizzaSlice(state);
    expect(state.cuts.length).toBe(2);

    // Move chili sparks away from vertical blade & align first cut line (offset 0) to PI/2
    state.chiliAngle = 0;
    state.pizzaAngle = Math.PI / 2;
    const first = slicePizza(state);
    expect(first.outcome).toBe("sliced");
    expect(first.scoreDelta).toBe(15);
    expect(state.score).toBe(15);

    // Align second cut line (offset PI/2) to PI/2 -> world angle PI/2 + PI/2 = PI, so pizzaAngle = 0
    state.pizzaAngle = 0;
    const second = slicePizza(state);
    expect(second.outcome).toBe("served");
    expect(second.scoreDelta).toBe(45); // 15 + 30
    expect(state.score).toBe(60);
    expect(state.pizzasServed).toBe(1);
    expect(state.combo).toBe(1);
  });

  it("finishes cleanly at duration end and clamps score to [0, 2000]", () => {
    const state = createPizzaSliceState(1.2);
    startPizzaSlice(state);
    state.score = 1995;
    state.chiliAngle = 0;
    state.pizzaAngle = Math.PI / 2;
    slicePizza(state);
    expect(state.score).toBe(2000);

    for (let i = 0; i < 40; i += 1) {
      const res = stepPizzaSlice(state, 0.05);
      if (res.ended) break;
    }
    expect(state.phase).toBe("ended");
    expect(state.score).toBeGreaterThanOrEqual(0);
    expect(state.score).toBeLessThanOrEqual(2000);
  });
});
