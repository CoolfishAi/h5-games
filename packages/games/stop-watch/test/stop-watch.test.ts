import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { stopWatchManifest, StopWatchController, resolveStopWatchSkin } from "../src/index.js";

describe("stop-watch DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(stopWatchManifest.engineId).toBe("stop-watch");
    expect(stopWatchManifest.mode).toBe("score");
    expect(resolveStopWatchSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });

  it("advances currentMs on real interval ticks, scores accurate hits, and freezes while paused", () => {
    vi.useFakeTimers();
    try {
      const events: GameEvent[] = [];
      let uiRefreshes = 0;
      const ctrl = new StopWatchController(
        20,
        (e) => events.push(e),
        () => {
          uiRefreshes += 1;
        },
      );

      ctrl.start();
      vi.advanceTimersByTime(3000);
      expect(ctrl.currentMs).toBe(3000);
      expect(uiRefreshes).toBeGreaterThanOrEqual(60);

      const gain = ctrl.hit();
      expect(gain).toBe(35);
      expect(ctrl.score).toBe(35);
      expect(ctrl.currentMs).toBe(0);

      ctrl.pause();
      expect(ctrl.phase).toBe("paused");
      vi.advanceTimersByTime(1000);
      expect(ctrl.currentMs).toBe(0);
      expect(ctrl.hit()).toBe(0);
      expect(ctrl.score).toBe(35);

      ctrl.resume();
      vi.advanceTimersByTime(500);
      expect(ctrl.currentMs).toBe(500);
      ctrl.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new StopWatchController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });
});
