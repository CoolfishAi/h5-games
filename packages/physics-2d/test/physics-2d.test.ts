import { describe, expect, it } from "vitest";
import { createPhysicsWorld2D, type PhysicsCollisionPair } from "../src/index.js";

describe("PhysicsWorld2D", () => {
  it("simulates gravity onto a static floor and emits collision pairs for dynamic circles", () => {
    const world = createPhysicsWorld2D({ gravityY: 1 });
    world.addWalls({ width: 390, height: 500 });

    const collisions: PhysicsCollisionPair[] = [];
    const unsubscribe = world.onCollisionStart((pairs) => {
      collisions.push(...pairs);
    });

    const ballA = world.addCircle({
      x: 160,
      y: 100,
      radius: 24,
      label: "fruit-1",
      restitution: 0.4,
    });
    const ballB = world.addCircle({
      x: 160,
      y: 220,
      radius: 24,
      label: "fruit-1",
      restitution: 0.4,
    });

    for (let i = 0; i < 120; i += 1) {
      world.step(1 / 60);
    }

    const snapA = world.getBody(ballA);
    const snapB = world.getBody(ballB);
    expect(snapA).toBeDefined();
    expect(snapB).toBeDefined();
    expect(snapB!.y).toBeGreaterThan(440);
    expect(snapB!.y).toBeLessThanOrEqual(505);
    expect(snapA!.y).toBeLessThan(snapB!.y);
    expect(
      collisions.some(
        (pair) =>
          (pair.bodyAId === ballA && pair.bodyBId === ballB) ||
          (pair.bodyAId === ballB && pair.bodyBId === ballA),
      ),
    ).toBe(true);

    expect(world.removeBody(ballA)).toBe(true);
    expect(world.getBody(ballA)).toBeUndefined();
    unsubscribe();
    world.destroy();
    expect(world.listBodies()).toEqual([]);
  });

  it("supports zero-gravity billiards impulse collisions", () => {
    const world = createPhysicsWorld2D({ gravityX: 0, gravityY: 0 });
    world.addWalls({ width: 400, height: 600, includeTop: true, restitution: 0.9 });

    const cue = world.addCircle({
      x: 200,
      y: 450,
      radius: 16,
      label: "cue",
      restitution: 0.95,
      frictionAir: 0.015,
    });
    const target = world.addCircle({
      x: 200,
      y: 350,
      radius: 16,
      label: "target",
      restitution: 0.95,
      frictionAir: 0.015,
    });

    world.setVelocity(cue, 0, -12);
    for (let i = 0; i < 30; i += 1) {
      world.step(1 / 60);
    }

    const targetAfter = world.getBody(target);
    expect(targetAfter).toBeDefined();
    expect(targetAfter!.y).toBeLessThan(330);
    world.destroy();
  });

  it("ignores non-positive and non-finite step durations", () => {
    const world = createPhysicsWorld2D({ gravityY: 1, fixedDtMs: 8 });
    const ball = world.addCircle({ x: 100, y: 100, radius: 16 });
    const before = world.getBody(ball)!;

    world.step(0);
    world.step(-0.016);
    world.step(Number.NaN);

    const after = world.getBody(ball)!;
    expect(after.x).toBe(before.x);
    expect(after.y).toBe(before.y);
    expect(after.vy).toBe(before.vy);
    world.destroy();

    const nanConfigWorld = createPhysicsWorld2D({
      gravityY: 1,
      fixedDtMs: Number.NaN,
    });
    const ball2 = nanConfigWorld.addCircle({ x: 100, y: 100, radius: 16 });
    nanConfigWorld.step(1 / 60);
    const snap2 = nanConfigWorld.getBody(ball2)!;
    expect(Number.isFinite(snap2.x)).toBe(true);
    expect(Number.isFinite(snap2.y)).toBe(true);
    expect(snap2.y).toBeGreaterThan(100);
    nanConfigWorld.destroy();
  });
});
