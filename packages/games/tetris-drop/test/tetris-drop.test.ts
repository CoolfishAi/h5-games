import { describe, expect, it } from "vitest";
import type { GameEvent } from "@h5-games/contract";
import { tetrisDropManifest, TetrisDropController, resolveTetrisDropSkin } from "../src/index.js";

describe("tetris-drop DOM score engine", () => {
  it("declares score manifest and resolves skin", () => {
    expect(tetrisDropManifest.engineId).toBe("tetris-drop");
    expect(tetrisDropManifest.mode).toBe("score");
    expect(resolveTetrisDropSkin({ themePrimary: "#112233" }).themePrimary).toBe("#112233");
  });
  it("ignores move and drop mutations while paused and resumes cleanly", () => {
    const events: GameEvent[] = [];
    const ctrl = new TetrisDropController(30, (e) => events.push(e));
    ctrl.start();
    ctrl.pause();
    expect(ctrl.phase).toBe("paused");

    const colBefore = ctrl.col;
    ctrl.move(1);
    ctrl.drop();
    expect(ctrl.col).toBe(colBefore);
    expect(ctrl.score).toBe(0);
    expect(ctrl.board.every((row) => row.every((cell) => !cell))).toBe(true);

    ctrl.resume();
    expect(ctrl.phase).toBe("playing");
    ctrl.drop();
    expect(ctrl.score).toBe(10);
    expect(ctrl.board.some((row) => row.some(Boolean))).toBe(true);
    ctrl.stop();
  });

  it("ends cleanly after duration expires", () => {
    const events: GameEvent[] = [];
    const ctrl = new TetrisDropController(1, (e) => events.push(e));
    ctrl.start();
    ctrl.tick(1100);
    expect(ctrl.phase).toBe("ended");
    expect(events.some((e) => e.kind === "progress")).toBe(true);
    expect(events.some((e) => e.kind === "finish")).toBe(true);
    ctrl.stop();
  });
});
