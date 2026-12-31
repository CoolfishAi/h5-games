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

  it("enforces wall-clock deadline under delayed callbacks, excludes paused time, rejects post-deadline flips, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      const controller = createMemoryMatchController({
        durationSec: 10,
        pairPoints: 20,
        clearBonus: 40,
        peekMs: 600,
        now: () => wallMs,
        onEmit: (ev) => events.push(ev),
      });

      controller.start();
      // Finish opening peek
      wallMs += 600;
      vi.advanceTimersByTime(600);
      expect(controller.getSnapshot().peeking).toBe(false);

      // Delayed callback: 2400ms wall time elapses before a single 100ms timer fires
      wallMs += 2400;
      vi.advanceTimersByTime(100);
      expect(controller.getSnapshot().remainingMs).toBe(7000);

      // Pause excludes paused wall time and rejects flips
      controller.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(1000);
      expect(controller.flipCard(0)).toBe(false);
      expect(controller.getSnapshot().remainingMs).toBe(7000);

      // Resume and match one pair
      controller.resume();
      wallMs += 2000;
      const cards = controller.getSnapshot().cards;
      const pairIdx = cards.findIndex((c, i) => i !== 0 && c.pairId === cards[0]!.pairId);
      expect(controller.flipCard(0)).toBe(true);
      expect(controller.flipCard(pairIdx)).toBe(true);
      vi.advanceTimersByTime(100);
      expect(controller.getSnapshot().remainingMs).toBe(5000);
      expect(controller.getSnapshot().score).toBe(20);

      // Wall clock crosses deadline before interval ticks: flip expires round with 0 extra points
      const scoreBeforeDeadline = controller.getSnapshot().score;
      const nextCardIdx = controller
        .getSnapshot()
        .cards.findIndex((c) => !c.matched);
      wallMs += 6000;
      expect(controller.flipCard(nextCardIdx)).toBe(false);
      expect(controller.getSnapshot().status).toBe("finished");
      expect(controller.getSnapshot().score).toBe(scoreBeforeDeadline);
      expect(events.some((e) => e.kind === "finish")).toBe(true);
      controller.destroy();

      // Destroy while paused with pending peekTimer prevents resurrection on resume()
      const events2: GameEvent[] = [];
      let stateCount2 = 0;
      const ctrl2 = createMemoryMatchController({
        durationSec: 10,
        pairPoints: 20,
        clearBonus: 40,
        peekMs: 1200,
        now: () => wallMs,
        onEmit: (ev) => events2.push(ev),
        onStateChange: () => {
          stateCount2 += 1;
        },
      });
      ctrl2.start();
      wallMs += 300;
      vi.advanceTimersByTime(300);
      ctrl2.pause();
      ctrl2.destroy();
      const eventsAfterDestroy = events2.length;
      const statesAfterDestroy = stateCount2;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(5000);
      expect(ctrl2.flipCard(0)).toBe(false);
      expect(events2.length).toBe(eventsAfterDestroy);
      expect(stateCount2).toBe(statesAfterDestroy);

      // Reentrant pause or destroy inside zero-delta combo-reset score callback must leave 0 pending timers
      for (const mode of ["pause", "destroy"] as const) {
        vi.clearAllTimers();
        let reClock = 0;
        let ctrlRef!: ReturnType<typeof createMemoryMatchController>;
        ctrlRef = createMemoryMatchController({
          durationSec: 5,
          pairPoints: 20,
          clearBonus: 40,
          peekMs: 600,
          now: () => reClock,
          onEmit: (ev) => {
            if (ev.kind === "score" && ev.delta === 0 && ev.combo === 0 && ev.score > 0) {
              if (mode === "pause") ctrlRef.pause();
              else ctrlRef.destroy();
            }
          },
        });
        ctrlRef.start();
        reClock = 600;
        vi.advanceTimersByTime(600);
        const deck = ctrlRef.getSnapshot().cards;
        const pIdx = deck.findIndex((c, i) => i !== 0 && c.pairId === deck[0]!.pairId);
        expect(ctrlRef.flipCard(0)).toBe(true);
        expect(ctrlRef.flipCard(pIdx)).toBe(true);
        const openDeck = ctrlRef.getSnapshot().cards;
        const firstUnmatched = openDeck.findIndex((c) => !c.matched);
        const mismatchIdx = openDeck.findIndex(
          (c, i) => i !== firstUnmatched && !c.matched && c.pairId !== openDeck[firstUnmatched]!.pairId,
        );
        expect(ctrlRef.flipCard(firstUnmatched)).toBe(true);
        reClock = 4999;
        expect(ctrlRef.flipCard(mismatchIdx)).toBe(true);
        expect(ctrlRef.getSnapshot().mismatchPending).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
        ctrlRef.destroy();
      }
    } finally {
      vi.useRealTimers();
    }
  });
});
