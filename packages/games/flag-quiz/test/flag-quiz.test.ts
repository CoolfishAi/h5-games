import { describe, expect, it } from "vitest";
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
});
