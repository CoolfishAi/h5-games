import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  jumpHopEngineParamsSchema,
  jumpHopManifest,
  resolveJumpHopSkin,
} from "../src/manifest.js";
import { createJumpHopSimulation } from "../src/simulation.js";
import {
  resolveJumpHopBackdropMode,
  shouldAcceptJumpHopInput,
  shouldAssignJumpHopRelativePosition,
} from "../src/index.js";

describe("@h5-games/game-jump-hop", () => {
  it("validates strict params, canonical skin slots, and backdrop transparency", () => {
    expect(
      jumpHopEngineParamsSchema.safeParse({
        landPoints: 15,
        centerPoints: 30,
        chargeSpeed: 420,
      }).success,
    ).toBe(true);
    expect(
      jumpHopEngineParamsSchema.safeParse({ chargeSpeed: 9999 }).success,
    ).toBe(false);
    expect(
      jumpHopEngineParamsSchema.safeParse({ extra: 1 }).success,
    ).toBe(false);

    const keys = jumpHopManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "mascotImage",
        "platformAccent",
      ]),
    );
    expect(resolveJumpHopBackdropMode(resolveJumpHopSkin({ bgImage: "" }))).toBe(
      "gradient",
    );
    expect(
      resolveJumpHopBackdropMode(
        resolveJumpHopSkin({ bgImage: "/assets/nano-banana/jump-hop-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignJumpHopRelativePosition("static")).toBe(true);
    expect(shouldAssignJumpHopRelativePosition("absolute")).toBe(false);
  });

  it("scores center bullseye landings, respawns safely on falls without early finish, and guards pause/editable", () => {
    const sim = createJumpHopSimulation({
      durationSec: 30,
      landPoints: 15,
      centerPoints: 30,
      chargeSpeed: 420,
    });
    expect(sim.beginCharge()).toBe(false);
    sim.start();

    // Charge exact distance to next platform center -> bullseye (+30)
    const snap0 = sim.getSnapshot();
    const cur = snap0.platforms[snap0.currentPlatformIndex]!;
    const next = snap0.platforms[snap0.currentPlatformIndex + 1]!;
    const exactDist = Math.hypot(next.x - cur.x, next.y - cur.y);
    const chargeMs = Math.round((exactDist / 420) * 1000);

    expect(sim.beginCharge()).toBe(true);
    sim.step(chargeMs);
    expect(sim.releaseJump()).toBe(true);
    expect(sim.beginCharge()).toBe(false); // airborne guard
    const landEvs = sim.step(600);
    expect(landEvs.some((e) => e.kind === "landed" && e.center)).toBe(true);
    expect(sim.getSnapshot().score).toBe(30);
    expect(sim.getSnapshot().combo).toBe(1);

    // Gentle hop stays safely on current block without fall penalty
    expect(sim.beginCharge()).toBe(true);
    sim.step(60);
    expect(sim.releaseJump()).toBe(true);
    const stayEvs = sim.step(600);
    expect(stayEvs.some((e) => e.kind === "fell")).toBe(false);
    expect(sim.getSnapshot().score).toBe(30);

    // Overshoot fall -> -5 penalty (floored at 0), resets combo, respawns safely without ending early
    expect(sim.beginCharge()).toBe(true);
    sim.step(1050); // long over-charge past next platform
    expect(sim.releaseJump()).toBe(true);
    const fallEvs = sim.step(600);
    expect(fallEvs.some((e) => e.kind === "fell")).toBe(true);
    expect(sim.getSnapshot().score).toBe(25);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");
    sim.step(400); // completes respawn back to standing
    expect(sim.getSnapshot().jumperPhase).toBe("standing");

    // Pause & editable guards
    sim.pause();
    expect(shouldAcceptJumpHopInput("running", true)).toBe(false);
    expect(
      shouldAcceptJumpHopInput("running", false, { tagName: "SELECT" }),
    ).toBe(false);
    expect(
      shouldAcceptJumpHopInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptJumpHopInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(sim.beginCharge()).toBe(false);
  });

  it("clamps score <= 2000, emits finish at countdown end, and avoids ctx.roundRect", () => {
    const sim = createJumpHopSimulation({
      durationSec: 30,
      landPoints: 30,
      centerPoints: 50,
      chargeSpeed: 500,
    });
    sim.start();
    let finishEv: { score: number; durationMs: number } | null = null;
    const capture = (evs: ReturnType<typeof sim.step>): void => {
      for (const ev of evs) {
        if (ev.kind === "finish") finishEv = ev;
      }
    };
    for (let i = 0; i < 60 && !finishEv; i += 1) {
      const s = sim.getSnapshot();
      const cur = s.platforms[s.currentPlatformIndex]!;
      const next = s.platforms[s.currentPlatformIndex + 1]!;
      const exactDist = Math.hypot(next.x - cur.x, next.y - cur.y);
      sim.beginCharge();
      capture(sim.step(Math.round((exactDist / 500) * 1000)));
      sim.releaseJump();
      capture(sim.step(650));
    }
    for (let i = 0; i < 320 && !finishEv; i += 1) {
      capture(sim.step(100));
    }
    expect(finishEv).not.toBeNull();
    expect(finishEv!.score).toBeLessThanOrEqual(2000);
    expect(finishEv!.durationMs).toBeGreaterThanOrEqual(29_900);

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });
});
