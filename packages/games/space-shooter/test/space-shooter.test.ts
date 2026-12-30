import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  resolveSpaceShooterSkin,
  spaceShooterEngineParamsSchema,
  spaceShooterManifest,
} from "../src/manifest.js";
import { createSpaceShooterSimulation } from "../src/simulation.js";
import {
  resolveSpaceShooterBackdropMode,
  shouldAcceptSpaceShooterInput,
  shouldAssignSpaceShooterRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-space-shooter", () => {
  it("validates strict engineParams, canonical skin slots, and backdrop mode", () => {
    expect(
      spaceShooterEngineParamsSchema.safeParse({
        enemyPoints: 10,
        bossPoints: 30,
        hitPenalty: 15,
      }).success,
    ).toBe(true);
    expect(
      spaceShooterEngineParamsSchema.safeParse({ bossPoints: 99 }).success,
    ).toBe(false);
    expect(
      spaceShooterEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = spaceShooterManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "shipImage",
        "enemyImage",
        "bossImage",
        "laserColor",
      ]),
    );
    expect(
      resolveSpaceShooterBackdropMode(resolveSpaceShooterSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveSpaceShooterBackdropMode(
        resolveSpaceShooterSkin({ bgImage: "https://example.com/bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignSpaceShooterRelativePosition("static")).toBe(true);
    expect(
      shouldAcceptSpaceShooterInput("running", false, { tagName: "TEXTAREA" }),
    ).toBe(false);
  });

  it("auto-fires lasers, destroys drones and 3-HP motherships, handles 800ms shield blink, and clamps <= 2000", () => {
    const sim = createSpaceShooterSimulation({
      durationSec: 25,
      enemyPoints: 10,
      bossPoints: 30,
      hitPenalty: 15,
    });
    sim.start();

    // Auto-fire after 170ms
    const fireEvs = [
      ...sim.step(50),
      ...sim.step(50),
      ...sim.step(50),
      ...sim.step(50),
    ];
    expect(fireEvs.some((e) => e.kind === "laser_fired")).toBe(true);

    // Destroy drone (+10)
    sim.spawnEnemyForTest("drone", 375, 420, 0);
    sim.spawnBoltForTest(375, 425);
    let evs = sim.step(16);
    expect(
      evs.some((e) => e.kind === "enemy_destroyed" && e.enemyKind === "drone"),
    ).toBe(true);
    expect(sim.getSnapshot().score).toBe(10);

    // 3-HP mothership takes 3 hits (+30)
    sim.spawnEnemyForTest("boss", 220, 320, 0);
    sim.spawnBoltForTest(220, 325);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "enemy_destroyed")).toBe(false);
    sim.spawnBoltForTest(220, 325);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "enemy_destroyed")).toBe(false);
    sim.spawnBoltForTest(220, 325);
    evs = sim.step(16);
    expect(
      evs.some((e) => e.kind === "enemy_destroyed" && e.enemyKind === "boss"),
    ).toBe(true);
    expect(sim.getSnapshot().score).toBe(40);
    expect(sim.getSnapshot().combo).toBe(2);

    // Player collision -> -15, combo reset, 800ms shield
    sim.setShipX(375);
    sim.spawnEnemyForTest("drone", 375, 824, 0);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "player_hit")).toBe(true);
    expect(sim.getSnapshot().score).toBe(25);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().shieldSec).toBeGreaterThan(0.7);

    // Second collision during shield ignored
    sim.spawnEnemyForTest("drone", 375, 824, 0);
    evs = sim.step(16);
    expect(evs.some((e) => e.kind === "player_hit")).toBe(false);
    expect(sim.getSnapshot().score).toBe(25);

    // Clamp at 2000
    for (let i = 0; i < 80; i += 1) {
      sim.spawnEnemyForTest("boss", 180, 300, 0);
      sim.spawnBoltForTest(180, 305);
      sim.spawnBoltForTest(180, 305);
      sim.spawnBoltForTest(180, 305);
      sim.step(16);
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes at durationSec >= 1500ms and avoids ctx.roundRect", () => {
    const sim = createSpaceShooterSimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 600; i += 1) {
      const evs = sim.step(50);
      for (const ev of evs) {
        if (ev.kind === "finish") finishEvent = ev;
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(24_900);
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
