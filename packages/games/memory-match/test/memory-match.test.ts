import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import {
  memoryMatchEngineParamsSchema,
  memoryMatchManifest,
  resolveMemoryMatchSkin,
} from "../src/manifest.js";
import { createMemoryMatchController } from "../src/controller.js";

describe("@h5-games/game-memory-match", () => {
  it("validates strict params, declares tile1Image..tile8Image slots, and has zero hardcoded /assets/ in src", () => {
    expect(
      memoryMatchEngineParamsSchema.safeParse({
        pairPoints: 20,
        clearBonus: 40,
        peekMs: 1600,
      }).success,
    ).toBe(true);
    expect(
      memoryMatchEngineParamsSchema.safeParse({ peekMs: 100 }).success,
    ).toBe(false);
    expect(
      memoryMatchEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = memoryMatchManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "cardBackImage",
        "cardAccent",
        "tile1Image",
        "tile2Image",
        "tile3Image",
        "tile4Image",
        "tile5Image",
        "tile6Image",
        "tile7Image",
        "tile8Image",
      ]),
    );
    expect(resolveMemoryMatchSkin({ tile1Image: "/x.jpg" }).tileImages[0]).toBe(
      "/x.jpg",
    );

    const viewSrc = readFileSync(
      path.resolve(process.cwd(), "src/view.ts"),
      "utf8",
    );
    expect(viewSrc).not.toContain("/assets/");
  });

  it("peeks on start, matches pairs, resolves mismatches on timer or 3rd tap, clears board, and clamps score <= 2000", () => {
    vi.useFakeTimers();
    try {
      const emitted: GameEvent[] = [];
      const controller = createMemoryMatchController({
        durationSec: 40,
        pairPoints: 20,
        clearBonus: 40,
        peekMs: 1200,
        onEmit: (ev) => emitted.push(ev),
      });

      controller.start();
      expect(controller.getSnapshot().peeking).toBe(true);
      expect(controller.flipCard(0)).toBe(false); // blocked while peeking

      vi.advanceTimersByTime(1250);
      expect(controller.getSnapshot().peeking).toBe(false);

      // Find two mismatched indices and test immediate 3rd-tap resolve
      const cards = controller.getSnapshot().cards;
      const idxA = 0;
      const idxMismatch = cards.findIndex((c, i) => i !== idxA && c.pairId !== cards[idxA]!.pairId);
      const idxMatchA = cards.findIndex((c, i) => i !== idxA && c.pairId === cards[idxA]!.pairId);

      expect(controller.flipCard(idxA)).toBe(true);
      expect(controller.flipCard(idxMismatch)).toBe(true);
      expect(controller.getSnapshot().mismatchPending).toBe(true);

      // 3rd tap resolves pending mismatch immediately and opens new card
      expect(controller.flipCard(idxMatchA)).toBe(true);
      expect(controller.getSnapshot().mismatchPending).toBe(false);
      expect(controller.flipCard(idxA)).toBe(true);
      expect(controller.getSnapshot().score).toBe(20);
      expect(controller.getSnapshot().combo).toBe(1);

      // Match all remaining 7 pairs -> triggers board clearBonus (+40) and fresh board
      const snap1 = controller.getSnapshot();
      const byPair = new Map<number, number[]>();
      snap1.cards.forEach((c, idx) => {
        if (!c.matched) {
          const arr = byPair.get(c.pairId) ?? [];
          arr.push(idx);
          byPair.set(c.pairId, arr);
        }
      });
      for (const pair of byPair.values()) {
        controller.flipCard(pair[0]!);
        controller.flipCard(pair[1]!);
      }
      expect(controller.getSnapshot().clears).toBe(1);
      expect(controller.getSnapshot().score).toBeGreaterThanOrEqual(200);
      expect(controller.getSnapshot().cards.every((c) => !c.matched)).toBe(true);

      // Pause blocks input
      controller.pause();
      expect(controller.flipCard(0)).toBe(false);
      controller.resume();

      // Advance to timer expiration -> finish event
      vi.advanceTimersByTime(42_000);
      const finishEv = emitted.find((e) => e.kind === "finish");
      expect(finishEv).toBeDefined();
      if (finishEv && finishEv.kind === "finish") {
        expect(finishEv.score).toBeLessThanOrEqual(2000);
        expect(finishEv.durationMs).toBeGreaterThanOrEqual(39_900);
      }
      controller.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("pauses and resumes both opening peekTimer and mismatchTimer without forfeiting remaining time", () => {
    vi.useFakeTimers();
    try {
      const controller = createMemoryMatchController({
        durationSec: 40,
        pairPoints: 20,
        clearBonus: 40,
        peekMs: 1200,
        onEmit: () => {},
      });

      controller.start();
      vi.advanceTimersByTime(400); // 800ms peek remaining
      controller.pause();
      vi.advanceTimersByTime(5000); // paused: peek must NOT expire
      expect(controller.getSnapshot().peeking).toBe(true);

      controller.resume();
      vi.advanceTimersByTime(600); // still 200ms left
      expect(controller.getSnapshot().peeking).toBe(true);
      vi.advanceTimersByTime(250);
      expect(controller.getSnapshot().peeking).toBe(false);

      // Now test mismatch timer pause/resume
      const cards = controller.getSnapshot().cards;
      const idxMismatch = cards.findIndex((c, i) => i !== 0 && c.pairId !== cards[0]!.pairId);
      controller.flipCard(0);
      controller.flipCard(idxMismatch);
      expect(controller.getSnapshot().mismatchPending).toBe(true);

      vi.advanceTimersByTime(200); // 350ms mismatch delay remaining
      controller.pause();
      vi.advanceTimersByTime(5000); // paused: mismatch must NOT flip back
      expect(controller.getSnapshot().mismatchPending).toBe(true);

      controller.resume();
      vi.advanceTimersByTime(200);
      expect(controller.getSnapshot().mismatchPending).toBe(true);
      vi.advanceTimersByTime(200);
      expect(controller.getSnapshot().mismatchPending).toBe(false);

      controller.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
