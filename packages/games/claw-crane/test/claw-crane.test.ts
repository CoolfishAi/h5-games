import { describe, expect, it } from "vitest";
import { GameEngineManifestSchema } from "@h5-games/contract";
import {
  DEFAULT_CLAW_CRANE_SKIN,
  clawCraneEngineParamsSchema,
  clawCraneManifest,
  createClawCraneConfig,
  createInitialClawCraneState,
  destroyClawCraneSimulation,
  resolveClawCraneBackdropMode,
  shouldAcceptClawDropTrigger,
  shouldAssignClawRelativePosition,
  startClawCraneSimulation,
  stepClawCraneSimulation,
  triggerClawDrop,
} from "../src/index.js";
import { renderClawCraneCanvas } from "../src/renderer.js";

describe("@h5-games/game-claw-crane", () => {
  it("exposes a valid manifest, strict engineParamsSchema, and Canvas2D backdrop/position helpers", () => {
    expect(GameEngineManifestSchema.safeParse(clawCraneManifest).success).toBe(true);
    expect(clawCraneManifest.engineId).toBe("claw-crane");
    expect(clawCraneManifest.mode).toBe("score");
    expect(clawCraneManifest.skinSlots.map((s) => s.key)).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "plushBearImage",
        "plushKoiImage",
        "plushStarImage",
        "clawImage",
      ]),
    );

    expect(
      clawCraneEngineParamsSchema.safeParse({
        bearPoints: 15,
        koiPoints: 30,
        starPoints: 10,
        trolleySpeed: 280,
      }).success,
    ).toBe(true);
    expect(
      clawCraneEngineParamsSchema.safeParse({ trolleySpeed: 9999 }).success,
    ).toBe(false);
    expect(
      clawCraneEngineParamsSchema.safeParse({ extraField: 1 }).success,
    ).toBe(false);

    expect(
      resolveClawCraneBackdropMode({
        ...DEFAULT_CLAW_CRANE_SKIN,
        bgImage: "/assets/nano-banana/claw-crane-stage-bg.jpg",
      }),
    ).toBe("transparent");
    expect(
      resolveClawCraneBackdropMode({
        ...DEFAULT_CLAW_CRANE_SKIN,
        bgImage: "",
      }),
    ).toBe("gradient");

    expect(shouldAssignClawRelativePosition("absolute")).toBe(false);
    expect(shouldAssignClawRelativePosition("relative")).toBe(false);
    expect(shouldAssignClawRelativePosition("static")).toBe(true);
    expect(shouldAssignClawRelativePosition(undefined)).toBe(true);
  });

  it("sweeps trolley, catches plushie on drop, awards clamped points, and handles empty miss cleanly", () => {
    const config = createClawCraneConfig({
      durationSec: 30,
      bearPoints: 15,
      koiPoints: 30,
      starPoints: 10,
      trolleySpeed: 280,
    });
    const state = createInitialClawCraneState(config);
    startClawCraneSimulation(state);

    const x0 = state.clawX;
    stepClawCraneSimulation(state, 0.25);
    expect(state.clawX).not.toBe(x0);

    // Align claw directly above the first plushie and trigger drop
    const target = state.plushies[0]!;
    state.clawX = target.x;
    expect(triggerClawDrop(state)).toBe(true);
    expect(state.clawPhase).toBe("descending");
    // Double drop ignored while descending
    expect(triggerClawDrop(state)).toBe(false);

    let caughtCount = 0;
    for (let i = 0; i < 200; i += 1) {
      const events = stepClawCraneSimulation(state, 0.05);
      for (const ev of events) {
        if (ev.kind === "caught") {
          caughtCount += 1;
        }
      }
      if (caughtCount > 0) break;
    }
    expect(caughtCount).toBe(1);
    expect(state.score).toBeGreaterThan(0);
    expect(state.clawPhase).toBe("sweeping");

    // Empty miss when claw drops far away from all plushies
    state.plushies.splice(0, state.plushies.length);
    expect(triggerClawDrop(state)).toBe(true);
    let missed = false;
    for (let i = 0; i < 200; i += 1) {
      const events = stepClawCraneSimulation(state, 0.05);
      if (events.some((ev) => ev.kind === "missed")) {
        missed = true;
        break;
      }
    }
    expect(missed).toBe(true);
    expect(state.combo).toBe(0);
    expect(state.clawPhase).toBe("sweeping");
  });

  it("clamps score at 2000 and finishes cleanly when countdown expires", () => {
    const config = createClawCraneConfig({
      durationSec: 5,
      koiPoints: 80,
    });
    const state = createInitialClawCraneState(config);
    startClawCraneSimulation(state);
    state.score = 1980;
    state.plushies[0] = {
      id: 99,
      kind: "koi",
      x: state.clawX,
      y: 720,
      radius: 56,
      bobPhase: 0,
    };
    triggerClawDrop(state);

    let finishScore = -1;
    let finishDuration = 0;
    for (let i = 0; i < 120; i += 1) {
      const events = stepClawCraneSimulation(state, 0.05);
      for (const ev of events) {
        if (ev.kind === "finished") {
          finishScore = ev.score;
          finishDuration = ev.durationMs;
        }
      }
    }
    expect(finishScore).toBe(2000);
    expect(finishDuration).toBeGreaterThanOrEqual(1500);
  });

  it("renders without ctx.roundRect for legacy WeChat WebView compatibility", () => {
    const config = createClawCraneConfig({ durationSec: 30 });
    const state = createInitialClawCraneState(config);
    startClawCraneSimulation(state);

    const noop = () => {};
    const grad = { addColorStop: noop };
    const ctxWithoutRoundRect = {
      canvas: { width: 750, height: 1000 },
      save: noop,
      restore: noop,
      setTransform: noop,
      clearRect: noop,
      createLinearGradient: () => grad,
      fillRect: noop,
      beginPath: noop,
      rect: noop,
      clip: noop,
      moveTo: noop,
      lineTo: noop,
      quadraticCurveTo: noop,
      closePath: noop,
      arc: noop,
      ellipse: noop,
      fill: noop,
      stroke: noop,
      translate: noop,
      rotate: noop,
      setLineDash: noop,
      fillText: noop,
      strokeText: noop,
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      lineCap: "butt",
      lineJoin: "miter",
      font: "",
      textAlign: "center",
      textBaseline: "middle",
      globalAlpha: 1,
      // Deliberately NO roundRect method!
    } as unknown as CanvasRenderingContext2D;

    expect(() =>
      renderClawCraneCanvas({
        ctx: ctxWithoutRoundRect,
        state,
        skin: { ...DEFAULT_CLAW_CRANE_SKIN, bgImage: "" },
        popups: [],
        images: new Map(),
        clockSec: 0.5,
      }),
    ).not.toThrow();
  });

  it("ignores drops when paused or when Space is pressed inside an INPUT", async () => {
    const { shouldAcceptClawDropTrigger } = await import("../src/index.js");
    expect(shouldAcceptClawDropTrigger("running", false, { tagName: "DIV" })).toBe(true);
    expect(shouldAcceptClawDropTrigger("running", true, { tagName: "DIV" })).toBe(false);
    expect(shouldAcceptClawDropTrigger("idle", false, { tagName: "DIV" })).toBe(false);
    expect(shouldAcceptClawDropTrigger("running", false, { tagName: "INPUT" })).toBe(false);
    expect(shouldAcceptClawDropTrigger("running", false, { tagName: "TEXTAREA" })).toBe(false);
  });

  it("declares heavy tier and simulates plushie pit gravity, wall containment, rotation, and gap settling via Matter.js", () => {
    expect(clawCraneManifest.tier).toBe("heavy");
    const config = createClawCraneConfig({ durationSec: 30 });
    const state = createInitialClawCraneState(config);
    try {
      startClawCraneSimulation(state);

      // Single elevated plushie falls under Matter.js gravity and settles on the pit floor
      state.plushies = [
        { id: 501, kind: "bear", x: 375, y: 380, radius: 56, bobPhase: 0 },
      ];
      for (let i = 0; i < 65; i += 1) {
        stepClawCraneSimulation(state, 1 / 60);
      }
      const settled = state.plushies[0]!;
      expect(settled.y).toBeGreaterThan(680);
      expect(settled.y).toBeLessThanOrEqual(config.floorY + 12);
      expect(settled.x).toBeGreaterThanOrEqual(config.minX - 10);
      expect(settled.x).toBeLessThanOrEqual(config.maxX + 10);

      // Perched plushie tilts and rolls into the gap once the supporting plushie underneath is grabbed
      state.plushies = [
        { id: 601, kind: "bear", x: 220, y: 750, radius: 56, bobPhase: 0 },
        { id: 602, kind: "star", x: 355, y: 750, radius: 56, bobPhase: 1 },
        { id: 603, kind: "koi", x: 296, y: 650, radius: 56, bobPhase: 2 },
      ];
      for (let i = 0; i < 30; i += 1) {
        stepClawCraneSimulation(state, 1 / 60);
      }
      const upperBefore = state.plushies.find((p) => p.id === 603)!;
      const yBeforeGrab = upperBefore.y;

      // Drop claw directly onto left support plushie (id 601)
      const leftSupport = state.plushies.find((p) => p.id === 601)!;
      state.clawX = leftSupport.x;
      expect(triggerClawDrop(state)).toBe(true);

      let grabbedSupport = false;
      for (let i = 0; i < 120; i += 1) {
        stepClawCraneSimulation(state, 1 / 60);
        if (state.grabbedPlush?.id === 601) {
          grabbedSupport = true;
        }
      }
      expect(grabbedSupport).toBe(true);

      const upperAfter = state.plushies.find((p) => p.id === 603)!;
      expect(upperAfter.y).toBeGreaterThan(yBeforeGrab + 15);
      expect(Math.abs(upperAfter.angle ?? 0)).toBeGreaterThan(0.05);
    } finally {
      destroyClawCraneSimulation(state);
      destroyClawCraneSimulation(state);
    }
  });

  it("blocks drop triggers on buttons, links, role=button, and contentEditable elements", () => {
    expect(shouldAcceptClawDropTrigger("running", false, { tagName: "BUTTON" })).toBe(false);
    expect(shouldAcceptClawDropTrigger("running", false, { tagName: "A" })).toBe(false);
    expect(shouldAcceptClawDropTrigger("running", false, { isContentEditable: true })).toBe(false);
    expect(
      shouldAcceptClawDropTrigger("running", false, {
        tagName: "DIV",
        getAttribute: (name: string) => (name === "role" ? "button" : null),
      }),
    ).toBe(false);
  });
});
