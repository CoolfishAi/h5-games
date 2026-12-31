import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  spotOddEngineParamsSchema,
  spotOddManifest,
} from "../src/manifest.js";
import { createSpotOddController } from "../src/controller.js";
import { shouldAcceptSpotOddKey } from "../src/index.js";

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("@h5-games/game-spot-odd", () => {
  it("validates strict params, tile1Image..tile6Image skin slots, and progressive grid sizing", () => {
    expect(
      spotOddEngineParamsSchema.safeParse({
        roundPoints: 15,
        wrongPenalty: 5,
      }).success,
    ).toBe(true);
    expect(
      spotOddEngineParamsSchema.safeParse({ roundPoints: 999 }).success,
    ).toBe(false);
    expect(
      spotOddEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = spotOddManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "boardBg",
        "oddHighlightColor",
        "tile1Image",
        "tile2Image",
        "tile3Image",
        "tile4Image",
        "tile5Image",
        "tile6Image",
      ]),
    );
  });

  it("scales 3x3 -> 4x4 -> 5x5, awards +15 + streak bonus, applies wrongPenalty without early finish, clamps <= 2000, zero hardcoded /assets/", () => {
    vi.useFakeTimers();
    const events: { kind: string; score?: number; durationMs?: number }[] = [];
    const controller = createSpotOddController({
      durationSec: 25,
      roundPoints: 15,
      wrongPenalty: 5,
      rng: seededRng(19),
      onEvent: (ev) => {
        events.push({
          kind: ev.kind,
          score: "score" in ev ? ev.score : undefined,
          durationMs: "durationMs" in ev ? ev.durationMs : undefined,
        });
      },
    });

    expect(controller.pickCell(0)).toBe(false); // idle
    controller.start();

    // Round 1 -> 3x3 (9 cells)
    const r1 = controller.getSnapshot();
    expect(r1.gridSize).toBe(3);
    expect(r1.cells).toHaveLength(9);
    expect(r1.oddType).not.toBe(r1.majorityType);
    expect(r1.cells.filter((c) => c === r1.oddType)).toHaveLength(1);

    // Wrong pick on round 1 -> score floors at 0, game continues running
    const wrongIdx = r1.oddIndex === 0 ? 1 : 0;
    expect(controller.pickCell(wrongIdx)).toBe(true);
    expect(controller.getSnapshot().score).toBe(0);
    expect(controller.getSnapshot().status).toBe("running");

    // Pick 6 consecutive odd cells:
    // R1 (3x3): +15 -> 15 (combo 1)
    // R2 (3x3): +15 -> 30 (combo 2)
    // R3 (4x4): +15 + 5 (3-streak!) -> 50 (combo 3)
    // R4 (4x4): +15 -> 65 (combo 4)
    // R5 (4x4): +15 -> 80 (combo 5)
    // R6 (5x5): +15 + 5 (6-streak!) -> 100 (combo 6)
    const expectedSizes = [3, 3, 4, 4, 4, 5];
    for (let i = 0; i < 6; i += 1) {
      const snap = controller.getSnapshot();
      expect(snap.gridSize).toBe(expectedSizes[i]);
      expect(snap.cells).toHaveLength(expectedSizes[i]! * expectedSizes[i]!);
      expect(snap.oddType).not.toBe(snap.majorityType);
      expect(snap.cells.filter((c) => c === snap.oddType)).toHaveLength(1);
      expect(controller.pickCell(snap.oddIndex)).toBe(true);
    }
    expect(controller.getSnapshot().score).toBe(100);
    expect(controller.getSnapshot().combo).toBe(6);

    // Wrong tap deducts 5 and resets combo, stays running
    const cur = controller.getSnapshot();
    expect(controller.pickCell(cur.oddIndex === 0 ? 1 : 0)).toBe(true);
    expect(controller.getSnapshot().score).toBe(95);
    expect(controller.getSnapshot().combo).toBe(0);
    expect(controller.getSnapshot().status).toBe("running");

    // Pause & editable guards
    controller.pause();
    expect(controller.pickCell(controller.getSnapshot().oddIndex)).toBe(false);
    expect(shouldAcceptSpotOddKey("running", true)).toBe(false);
    expect(
      shouldAcceptSpotOddKey("running", false, { tagName: "TEXTAREA" }),
    ).toBe(false);
    controller.resume();

    // High-score clamp <= 2000
    for (let i = 0; i < 150; i += 1) {
      controller.pickCell(controller.getSnapshot().oddIndex);
    }
    expect(controller.getSnapshot().score).toBe(2000);

    // Timer finish
    vi.advanceTimersByTime(25_100);
    const finish = events.find((e) => e.kind === "finish");
    expect(finish).toBeDefined();
    expect(finish!.score).toBeLessThanOrEqual(2000);
    expect(finish!.durationMs).toBeGreaterThanOrEqual(25_000);

    controller.destroy();
    vi.useRealTimers();

    const viewSrc = readFileSync(
      path.resolve(process.cwd(), "src/view.ts"),
      "utf8",
    );
    expect(viewSrc).not.toContain("/assets/");
    expect(viewSrc).toContain("focusIndex(");
    expect(viewSrc).toContain("removeEventListener(\"error\"");
    expect(viewSrc).toContain("destroyed");

    // Non-grid buttons/links rejected; grid tile buttons allowed
    expect(
      shouldAcceptSpotOddKey("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptSpotOddKey("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptSpotOddKey("running", false, {
        tagName: "BUTTON",
        dataset: { soIndex: "0" },
      }),
    ).toBe(true);
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes pause, rejects post-deadline picks with 0 extra points, and blocks destroy-while-paused resurrection", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 80_000;
      const events: { kind: string; score?: number }[] = [];
      const controller = createSpotOddController({
        durationSec: 10,
        roundPoints: 15,
        wrongPenalty: 5,
        rng: seededRng(19),
        now: () => wallMs,
        onEvent: (ev) => {
          events.push({
            kind: ev.kind,
            score: "score" in ev ? ev.score : undefined,
          });
        },
      });

      controller.start();
      for (let i = 0; i < 4; i += 1) {
        wallMs += 500;
        vi.advanceTimersByTime(100);
      }
      expect(controller.getSnapshot().remainingMs).toBe(8000);

      controller.pause();
      wallMs += 15_000;
      vi.advanceTimersByTime(500);
      expect(controller.getSnapshot().status).toBe("paused");
      expect(controller.pickCell(controller.getSnapshot().oddIndex)).toBe(false);
      expect(controller.getSnapshot().remainingMs).toBe(8000);

      controller.resume();
      expect(controller.pickCell(controller.getSnapshot().oddIndex)).toBe(true);
      const scoreBeforeDeadline = controller.getSnapshot().score;
      expect(scoreBeforeDeadline).toBe(15);
      expect(controller.getSnapshot().hitFlash).toBe(true);

      // hitFlash TTL expires cleanly via onTick(deltaMs)
      wallMs += 300;
      vi.advanceTimersByTime(100);
      expect(controller.getSnapshot().hitFlash).toBe(false);

      // Post-deadline pick expires immediately with 0 extra points
      wallMs += 8_000;
      expect(controller.pickCell(controller.getSnapshot().oddIndex)).toBe(false);
      expect(controller.getSnapshot().status).toBe("finished");
      expect(controller.getSnapshot().score).toBe(scoreBeforeDeadline);
      expect(events.filter((e) => e.kind === "finish")).toHaveLength(1);

      // Destroy while paused prevents timer resurrection on resume()
      const events2: string[] = [];
      const ctrl2 = createSpotOddController({
        durationSec: 10,
        roundPoints: 15,
        wrongPenalty: 5,
        rng: seededRng(19),
        now: () => wallMs,
        onEvent: (ev) => events2.push(ev.kind),
      });
      ctrl2.start();
      wallMs += 500;
      vi.advanceTimersByTime(100);
      ctrl2.pause();
      ctrl2.destroy();
      const eventCountAfterDestroy = events2.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(500);
      expect(events2.length).toBe(eventCountAfterDestroy);
      expect(ctrl2.pickCell(ctrl2.getSnapshot().oddIndex)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
