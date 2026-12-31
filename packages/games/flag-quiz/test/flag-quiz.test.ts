import { describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { flagQuizManifest, FlagQuizController, resolveFlagQuizSkin } from "../src/index.js";

describe("flag-quiz DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(flagQuizManifest.engineId).toBe("flag-quiz");
    expect(flagQuizManifest.mode).toBe("score");
    expect(resolveFlagQuizSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new FlagQuizController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });

  it("rejects an expired pick without playing sfx or advancing idx", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 20_000;
      const events: GameEvent[] = [];
      const sfx: Array<"catch" | "lose"> = [];
      const ctrl = new FlagQuizController(
        10,
        (e) => events.push(e),
        undefined,
        (kind) => sfx.push(kind),
        () => wallMs,
      );
      ctrl.start();
      const rightAnswer = ctrl.cur().ans;
      wallMs += 10_001;
      expect(ctrl.pick(rightAnswer)).toBe(false);
      expect(ctrl.phase).toBe("ended");
      expect(ctrl.score).toBe(0);
      expect(ctrl.idx).toBe(0);
      expect(sfx).toEqual([]);
      expect(events.filter((e) => e.kind === "finish")).toEqual([
        { kind: "finish", score: 0, durationMs: 10_000 },
      ]);
      ctrl.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
