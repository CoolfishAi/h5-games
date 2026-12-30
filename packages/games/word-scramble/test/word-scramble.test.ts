import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { wordScrambleManifest, WordScrambleController, resolveWordScrambleSkin } from "../src/index.js";

describe("word-scramble DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(wordScrambleManifest.engineId).toBe("word-scramble");
    expect(wordScrambleManifest.mode).toBe("score");
    expect(resolveWordScrambleSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new WordScrambleController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });
});
