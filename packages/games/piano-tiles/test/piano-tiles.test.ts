import { describe, expect, it, vi } from "vitest";
import { GameEngineManifestSchema, type GameEvent } from "@h5-games/contract";
import {
  PianoTilesController,
  pianoTilesEngineParamsSchema,
  pianoTilesManifest,
} from "../src/index.js";

describe("@h5-games/game-piano-tiles", () => {
  it("exposes a valid manifest and strict engineParamsSchema", () => {
    expect(GameEngineManifestSchema.safeParse(pianoTilesManifest).success).toBe(true);
    expect(pianoTilesManifest.engineId).toBe("piano-tiles");
    expect(pianoTilesManifest.mode).toBe("score");
    expect(pianoTilesManifest.skinSlots.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "tileColor",
        "wrongFlashColor",
      ]),
    );

    expect(
      pianoTilesEngineParamsSchema.safeParse({
        pointsPerTile: 10,
        wrongTilePenalty: 10,
      }).success,
    ).toBe(true);
    expect(
      pianoTilesEngineParamsSchema.safeParse({ pointsPerTile: 100 }).success,
    ).toBe(false);
    expect(
      pianoTilesEngineParamsSchema.safeParse({ unknown: 1 }).success,
    ).toBe(false);
  });

  it("advances rows on target lane hits, adds streak bonus, applies white-tile penalty without premature finish, and clamps at 2000", () => {
    vi.useFakeTimers();
    const events: GameEvent[] = [];
    const controller = new PianoTilesController({
      durationSec: 20,
      pointsPerTile: 10,
      wrongTilePenalty: 10,
      onEmit: (ev) => events.push(ev),
    });

    expect(controller.tapLane(0)).toBe("ignored");
    controller.start();
    expect(controller.getState().rows).toHaveLength(5);

    // Hit 5 consecutive correct bottom tiles (5th awards +5 streak bonus -> 55)
    for (let i = 0; i < 5; i += 1) {
      const targetLane = controller.getState().rows[4]!;
      expect(controller.tapLane(targetLane)).toBe("hit");
    }
    expect(controller.getState().score).toBe(55);
    expect(controller.getState().combo).toBe(5);

    // Early wrong white-tile tap deducts penalty, resets combo, and MUST NOT prematurely finish
    const targetNow = controller.getState().rows[4]!;
    const wrongLane = (targetNow + 1) % 4;
    expect(controller.tapLane(wrongLane)).toBe("wrong");
    expect(controller.getState().score).toBe(45);
    expect(controller.getState().combo).toBe(0);
    expect(controller.getState().kind).toBe("running");
    expect(events.some((e) => e.kind === "finish")).toBe(false);

    // Repeated wrong taps floor at 0
    for (let i = 0; i < 10; i += 1) {
      const wl = (controller.getState().rows[4]! + 1) % 4;
      controller.tapLane(wl);
    }
    expect(controller.getState().score).toBe(0);

    // Rapid correct hits clamp strictly at 2000
    for (let i = 0; i < 250; i += 1) {
      controller.tapLane(controller.getState().rows[4]!);
    }
    expect(controller.getState().score).toBe(2000);

    vi.advanceTimersByTime(20100);
    const finishEvent = events.find((e) => e.kind === "finish");
    expect(finishEvent).toBeDefined();
    if (finishEvent && finishEvent.kind === "finish") {
      expect(finishEvent.score).toBe(2000);
      expect(finishEvent.durationMs).toBeGreaterThanOrEqual(1500);
    }

    controller.destroy();
    vi.useRealTimers();
  });

  it("freezes countdown and ignores taps while paused", () => {
    vi.useFakeTimers();
    const controller = new PianoTilesController({
      durationSec: 20,
      onEmit: () => {},
    });
    controller.start();
    controller.pause();
    vi.advanceTimersByTime(4000);
    expect(controller.getState().remainingMs).toBe(20000);
    expect(controller.tapLane(controller.getState().rows[4]!)).toBe("ignored");
    controller.resume();
    expect(controller.tapLane(controller.getState().rows[4]!)).toBe("hit");
    controller.destroy();
    vi.useRealTimers();
  });
});
