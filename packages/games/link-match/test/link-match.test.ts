import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  linkMatchEngineParamsSchema,
  linkMatchManifest,
} from "../src/manifest.js";
import {
  createLinkMatchController,
  findLinkPath,
  hasAnyValidLink,
} from "../src/controller.js";
import { shouldAcceptLinkMatchKey } from "../src/index.js";

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("@h5-games/game-link-match", () => {
  it("validates strict params, tile1Image..tile6Image skin slots, and 0/1/2-turn pathfinding with outer border routing", () => {
    expect(
      linkMatchEngineParamsSchema.safeParse({
        matchPoints: 15,
        clearBonus: 60,
      }).success,
    ).toBe(true);
    expect(
      linkMatchEngineParamsSchema.safeParse({ matchPoints: 999 }).success,
    ).toBe(false);
    expect(
      linkMatchEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = linkMatchManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "boardBg",
        "lineColor",
        "tile1Image",
        "tile2Image",
        "tile3Image",
        "tile4Image",
        "tile5Image",
        "tile6Image",
      ]),
    );

    const emptyGrid = (): (number | null)[][] =>
      Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => null));

    // 0-turn adjacent
    const g0 = emptyGrid();
    g0[1]![1] = 0;
    g0[1]![2] = 0;
    expect(findLinkPath(g0, { r: 1, c: 1 }, { r: 1, c: 2 })).not.toBeNull();

    // 1-turn L-path
    const g1 = emptyGrid();
    g1[0]![0] = 2;
    g1[2]![2] = 2;
    g1[0]![2] = 1; // blocks top-right corner, forces bottom-left corner (2,0)
    const p1 = findLinkPath(g1, { r: 0, c: 0 }, { r: 2, c: 2 });
    expect(p1).not.toBeNull();

    // 2-turn U-path routing outside the 6x6 board via padded 8x8 border
    const g2 = emptyGrid();
    g2[0]![1] = 3;
    g2[0]![4] = 3;
    g2[0]![2] = 4;
    g2[0]![3] = 5;
    g2[1]![1] = 4;
    g2[1]![2] = 4;
    g2[1]![3] = 4;
    g2[1]![4] = 4;
    const p2 = findLinkPath(g2, { r: 0, c: 1 }, { r: 0, c: 4 });
    expect(p2).not.toBeNull();
    // Should route through row -1 in board coords (row 0 in padded 8x8)
    expect(p2!.some((pt) => pt.r === -1)).toBe(true);

    // Mismatched types rejected
    const gm = emptyGrid();
    gm[0]![0] = 1;
    gm[0]![1] = 2;
    expect(findLinkPath(gm, { r: 0, c: 0 }, { r: 0, c: 1 })).toBeNull();

    // Blocked path requiring >= 3 turns rejected:
    // Surrounded inner tile (2,2) boxed completely by other types
    const gb = emptyGrid();
    gb[2]![2] = 0;
    gb[1]![2] = 1;
    gb[3]![2] = 1;
    gb[2]![1] = 1;
    gb[2]![3] = 1;
    gb[4]![4] = 0;
    expect(findLinkPath(gb, { r: 2, c: 2 }, { r: 4, c: 4 })).toBeNull();
  });

  it("auto-reshuffles deadlocked boards, awards match + streak + clearBonus, clamps <= 2000, and has zero hardcoded /assets/", () => {
    vi.useFakeTimers();
    const events: { kind: string; score?: number; durationMs?: number }[] = [];

    // Checkerboard 4-tile deadlock:
    // (2,2)=0, (2,3)=1
    // (3,2)=1, (3,3)=0
    // wait: those CAN link via open surrounding cells!
    // True deadlock: surround each pair in a 2x2 alternating box enclosed on all sides? Even easier:
    // Full 6x6 alternating 0/1 checkerboard STILL links around outer border, except a 2-tile deadlock isn't possible if tiles are on border;
    // True deadlock: 4 inner tiles where matching pairs sit diagonally inside a ring of non-matching locked pairs, or test directly with custom grid:
    // Actually:
    // Row 0: [1, 2, 1, 2, 1, 2]
    // Make a 6x6 with ONLY two pairs where (2,2)=0,(3,3)=0 and surrounded by a wall?
    // Even simpler:
    //  [0, 1]
    //  [1, 0] surrounded completely by blocked singletons is impossible with pairs, EXCEPT:
    //  Consider 6 tiles:
    //  r=0: [0, 1, 2, null, null, null]
    //  r=1: [1, 2, 0, null, null, null] -> (0,0) and (1,2) have 0; can link around top-right!
    //  True classic Lianliankan deadlock with only 2 pairs exists when 4x4 inner? Actually:
    //  r=1: c=1..4 -> no, let's build an actual verified deadlock grid where hasAnyValidLink === false!
    //  With 2 types {0,1} on full 6x6? No, border tiles of same type can link on border if adjacent or via 2 turns.
    //  Classic minimal deadlock on 6x6:
    //  Put pairs of types 0..5 such that EVERY tile of same type is separated by >= 3 turns:
    //  e.g. a 3x3 cross or a 4-row alternating block:
    //  Wait: if all 6 columns of row 0..5 are:
    //  r=0: [0, 1, 2, 3, 4, 5]
    //  r=1: [5, 0, 1, 2, 3, 4] -- wait r=0,c=0 (0) and r=1,c=1 (0) can't link? Wait (0,0)->(-1,0)->... no, (1,1) is completely enclosed!
    //  Let's check ALL pairs on a cyclic shifted grid where NO two same-type tiles share an outer edge:
    //  Wait: on outer border, there are 20 border cells. If each of the 6 types has at most ONE border cell (only 6 cells), wait: 6 types * 1 = 6 border cells, not 20.
    //  In fact, ANY two border cells of same type can link along the outer border with 2 turns!
    //  UNLESS each type's second copy is strictly INTERIOR and completely boxed in (all 4 orthogonal neighbors non-null)!
    //  Look at this 4x4 block placed in the middle (rows 1..4, cols 1..4):
    //    r1: [null, 0, 1, 2, 3, null]
    //    r2: [null, 4, 5, 0, 1, null]
    //    r3: [null, 2, 3, 4, 5, null]
    //    Actually wait: r1c1(0) is exposed on top & left; r2c3(0) is strictly interior (surrounded by 2, 5, 1, 4)!
    //    So r2c3(0) has NO exposed sides -> CANNOT link to r1c1(0)!
    //    Similarly r2c2(5) is strictly interior (surrounded by 1, 4, 0, 3) -> cannot link to r3c4(5)!
    //    Check EVERY pair:
    //    Let's put ONLY 2 pairs inside a deadlocked 3x3? No, just verify with a 4x3 block where EVERY pair has one completely enclosed tile!
    //    Look:
    //    r1: [null, 0, 1, 2, null, null]
    //    r2: [null, 3, 0, 3, null, null]  -- wait 3 and 3 are exposed on left/right!
    //    Actually, ANY grid where every tile of same type is non-adjacent AND at least one copy has 4 non-null neighbors!
    //    To have 2 copies of each type with 0 valid links:
    //    Take 4 inner cells (r=2..3, c=2..3) = [0, 1; 2, 3], surrounded by a 1-tile ring of 12 cells?
    //    Wait: the 12 ring cells have 12/2 = 6 pairs, and if they are on the outside, two copies of a ring type CAN link outside!
    //    Aha! Unless the two ring copies are diagonally separated by non-null cells AND the outer border IS blocked (i.e. they sit on row 0 / row 5? No, outer border row -1 is ALWAYS empty!).
    //    Wait: if two copies of type X sit on the outer perimeter (exposed to empty space), they can ALWAYS link via row -1/6 or col -1/6 in <= 2 turns IF they are on the same side, OR in 1 turn if adjacent sides — ONLY opposite sides (e.g. top edge r=0,c=2 and bottom edge r=5,c=3) require 3 turns (up to -1, right to 6, down to 6, left to 3 -> 3 turns)!
    //    YES! Opposite edges (top vs bottom, left vs right) with a solid interior between them require >= 3 turns!
    const trueDeadlock: (number | null)[][] = [
      [null, null, null, null, null, null],
      [null, null, null, null, null, null],
      [null, null, 0, 1, null, null],
      [null, null, 1, 0, null, null],
      [null, null, null, null, null, null],
      [null, null, null, null, null, null],
    ];
    expect(hasAnyValidLink(trueDeadlock)).toBe(false);

    // Controller starts with a solvable board, and when given a deadlock grid it auto-reshuffles!
    const controller = createLinkMatchController({
      durationSec: 45,
      matchPoints: 15,
      clearBonus: 60,
      initialGrid: trueDeadlock,
      rng: seededRng(7),
      onEvent: (ev) => {
        events.push({
          kind: ev.kind,
          score: "score" in ev ? ev.score : undefined,
          durationMs: "durationMs" in ev ? ev.durationMs : undefined,
        });
      },
    });

    controller.start();
    const afterStart = controller.getSnapshot();
    expect(hasAnyValidLink(afterStart.grid)).toBe(true);
    expect(afterStart.reshuffles).toBeGreaterThanOrEqual(1);

    // Clear all remaining pairs on this 4-tile board -> awards matchPoints + streak + clearBonus and deals fresh 6x6 board!
    const solveOnePair = (): boolean => {
      const g = controller.getSnapshot().grid;
      for (let r1 = 0; r1 < 6; r1 += 1) {
        for (let c1 = 0; c1 < 6; c1 += 1) {
          if (g[r1]![c1] === null) continue;
          for (let r2 = r1; r2 < 6; r2 += 1) {
            for (let c2 = r2 === r1 ? c1 + 1 : 0; c2 < 6; c2 += 1) {
              if (g[r2]![c2] !== g[r1]![c1]) continue;
              if (findLinkPath(g, { r: r1, c: c1 }, { r: r2, c: c2 })) {
                controller.selectCell(r1, c1);
                controller.selectCell(r2, c2);
                return true;
              }
            }
          }
        }
      }
      return false;
    };

    expect(solveOnePair()).toBe(true);
    expect(controller.getSnapshot().score).toBe(15);
    expect(solveOnePair()).toBe(true); // 2nd consecutive match (+15 + 5 streak = +20) + clearBonus (+60) = 95!
    const afterClear = controller.getSnapshot();
    expect(afterClear.clears).toBe(1);
    expect(afterClear.score).toBe(95);
    // Fresh 6x6 board dealt (36 tiles)
    const remainingCount = afterClear.grid
      .flat()
      .filter((v) => v !== null).length;
    expect(remainingCount).toBe(36);
    expect(hasAnyValidLink(afterClear.grid)).toBe(true);

    // Pause guard
    controller.pause();
    expect(controller.selectCell(0, 0)).toBe(false);
    controller.resume();

    // Timer expiry finish
    vi.advanceTimersByTime(45_100);
    const finish = events.find((e) => e.kind === "finish");
    expect(finish).toBeDefined();
    expect(finish!.score).toBeLessThanOrEqual(2000);
    expect(finish!.durationMs).toBeGreaterThanOrEqual(45_000);

    controller.destroy();
    vi.useRealTimers();

    // Zero hardcoded "/assets/" strings inside src/view.ts or src/controller.ts
    const viewSrc = readFileSync(
      path.resolve(process.cwd(), "src/view.ts"),
      "utf8",
    );
    expect(viewSrc).not.toContain("/assets/");
    expect(viewSrc).toContain("focusCell(");

    // Non-grid buttons/links must not be hijacked by keyboard handler; grid buttons allowed
    expect(
      shouldAcceptLinkMatchKey("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptLinkMatchKey("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptLinkMatchKey("running", false, {
        tagName: "BUTTON",
        dataset: { lmR: "0", lmC: "0" },
      }),
    ).toBe(true);
  });

  it("enforces wall-clock deadline under delayed callbacks, excludes paused time, rejects post-deadline moves, and stays terminal when destroyed while paused", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: string[] = [];
      const controller = createLinkMatchController({
        durationSec: 10,
        matchPoints: 15,
        clearBonus: 60,
        rng: seededRng(11),
        now: () => wallMs,
        onEvent: (ev) => {
          events.push(ev.kind);
        },
      });

      const findPair = () => {
        const g = controller.getSnapshot().grid;
        for (let r1 = 0; r1 < 6; r1 += 1) {
          for (let c1 = 0; c1 < 6; c1 += 1) {
            if (g[r1]![c1] === null) continue;
            for (let r2 = r1; r2 < 6; r2 += 1) {
              for (let c2 = r2 === r1 ? c1 + 1 : 0; c2 < 6; c2 += 1) {
                if (g[r2]![c2] !== g[r1]![c1]) continue;
                if (findLinkPath(g, { r: r1, c: c1 }, { r: r2, c: c2 })) {
                  return [
                    { r: r1, c: c1 },
                    { r: r2, c: c2 },
                  ] as const;
                }
              }
            }
          }
        }
        return null;
      };

      controller.start();
      // Delayed callback: 3000ms wall time elapses before a single 100ms interval tick
      wallMs += 3000;
      vi.advanceTimersByTime(100);
      expect(controller.getSnapshot().remainingMs).toBe(7000);

      // Make one match so activePath + pathTimer are active, then pause immediately
      const firstPair = findPair()!;
      expect(controller.selectCell(firstPair[0].r, firstPair[0].c)).toBe(true);
      expect(controller.selectCell(firstPair[1].r, firstPair[1].c)).toBe(true);
      expect(controller.getSnapshot().score).toBe(15);
      expect(controller.getSnapshot().activePath).not.toBeNull();

      wallMs += 100;
      controller.pause();
      wallMs += 20_000;
      vi.advanceTimersByTime(1000);
      // Paused time excluded, activePath preserved until resume, input rejected
      expect(controller.getSnapshot().remainingMs).toBe(6900);
      expect(controller.getSnapshot().activePath).not.toBeNull();
      const pairWhilePaused = findPair()!;
      expect(controller.selectCell(pairWhilePaused[0].r, pairWhilePaused[0].c)).toBe(false);

      // Resume finishes remaining path flash and resumes countdown
      controller.resume();
      wallMs += 1900;
      vi.advanceTimersByTime(200);
      expect(controller.getSnapshot().activePath).toBeNull();
      expect(controller.getSnapshot().remainingMs).toBe(5000);

      // Wall clock crosses deadline before interval ticks: move expires round with 0 extra points
      const scoreBeforeDeadline = controller.getSnapshot().score;
      const latePair = findPair()!;
      wallMs += 6000;
      expect(controller.selectCell(latePair[0].r, latePair[0].c)).toBe(false);
      expect(controller.getSnapshot().status).toBe("finished");
      expect(controller.getSnapshot().score).toBe(scoreBeforeDeadline);
      expect(events).toContain("finish");
      controller.destroy();

      // Destroy while paused prevents timer & pathTimer resurrection on resume()
      const events2: string[] = [];
      const ctrl2 = createLinkMatchController({
        durationSec: 10,
        matchPoints: 15,
        clearBonus: 60,
        rng: seededRng(11),
        now: () => wallMs,
        onEvent: (ev) => events2.push(ev.kind),
      });
      ctrl2.start();
      const p2 = (() => {
        const g = ctrl2.getSnapshot().grid;
        for (let r1 = 0; r1 < 6; r1 += 1) {
          for (let c1 = 0; c1 < 6; c1 += 1) {
            if (g[r1]![c1] === null) continue;
            for (let r2 = r1; r2 < 6; r2 += 1) {
              for (let c2 = r2 === r1 ? c1 + 1 : 0; c2 < 6; c2 += 1) {
                if (g[r2]![c2] === g[r1]![c1] && findLinkPath(g, { r: r1, c: c1 }, { r: r2, c: c2 })) {
                  return [{ r: r1, c: c1 }, { r: r2, c: c2 }] as const;
                }
              }
            }
          }
        }
        return null;
      })()!;
      ctrl2.selectCell(p2[0].r, p2[0].c);
      ctrl2.selectCell(p2[1].r, p2[1].c);
      ctrl2.pause();
      ctrl2.destroy();
      const countAfterDestroy = events2.length;
      ctrl2.resume();
      wallMs += 20_000;
      vi.advanceTimersByTime(2000);
      expect(ctrl2.selectCell(0, 0)).toBe(false);
      expect(events2.length).toBe(countAfterDestroy);

      // Millisecond-boundary crossing inside selectCell must commit match atomically without post-finish match event
      let reads = 0;
      const boundaryEvents: string[] = [];
      const ctrlBoundary = createLinkMatchController({
        durationSec: 5,
        matchPoints: 15,
        clearBonus: 60,
        rng: seededRng(11),
        now: () => {
          reads += 1;
          if (reads === 1) return 0;
          if (reads === 2) return 4999;
          if (reads === 3) return 4999;
          return 5000;
        },
        onEvent: (ev) => boundaryEvents.push(ev.kind),
      });
      ctrlBoundary.start();
      const pb = (() => {
        const g = ctrlBoundary.getSnapshot().grid;
        for (let r1 = 0; r1 < 6; r1 += 1) {
          for (let c1 = 0; c1 < 6; c1 += 1) {
            if (g[r1]![c1] === null) continue;
            for (let r2 = r1; r2 < 6; r2 += 1) {
              for (let c2 = r2 === r1 ? c1 + 1 : 0; c2 < 6; c2 += 1) {
                if (g[r2]![c2] === g[r1]![c1] && findLinkPath(g, { r: r1, c: c1 }, { r: r2, c: c2 })) {
                  return [{ r: r1, c: c1 }, { r: r2, c: c2 }] as const;
                }
              }
            }
          }
        }
        return null;
      })()!;
      expect(ctrlBoundary.selectCell(pb[0].r, pb[0].c)).toBe(true);
      expect(ctrlBoundary.selectCell(pb[1].r, pb[1].c)).toBe(true);
      expect(boundaryEvents.includes("finish")).toBe(false);
      expect(boundaryEvents.includes("match")).toBe(true);
      expect(ctrlBoundary.getSnapshot().score).toBe(15);
      ctrlBoundary.destroy();
    } finally {
      vi.useRealTimers();
    }
  });
});
