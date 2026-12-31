import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  fruitSliceEngineParamsSchema,
  fruitSliceManifest,
  resolveFruitSliceSkin,
} from "../src/manifest.js";
import { renderFruitSliceCanvas } from "../src/renderer.js";
import {
  createFruitSliceSimulation,
  segmentIntersectsCircle,
} from "../src/simulation.js";
import {
  fruitSliceModule,
  resolveFruitSliceBackdropMode,
  shouldAcceptFruitSliceInput,
  shouldAssignFruitSliceRelativePosition,
} from "../src/index.js";

function createRecordingCtx() {
  const counts = {
    arcTo: 0,
    arc: 0,
    fillRect: 0,
    drawImage: 0,
    fillText: 0,
    save: 0,
    restore: 0,
    clearRect: 0,
    setTransform: 0,
  };
  const grad = { addColorStop: () => {} };
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    setTransform: () => {
      counts.setTransform += 1;
    },
    clearRect: () => {
      counts.clearRect += 1;
    },
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillRect: () => {
      counts.fillRect += 1;
    },
    save: () => {
      counts.save += 1;
    },
    restore: () => {
      counts.restore += 1;
    },
    translate: () => {},
    rotate: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {
      counts.arcTo += 1;
    },
    arc: () => {
      counts.arc += 1;
    },
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    fillText: () => {
      counts.fillText += 1;
    },
    drawImage: () => {
      counts.drawImage += 1;
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, counts };
}

describe("@h5-games/game-fruit-slice", () => {
  it("validates strict engine params, canonical skin slots, and backdrop transparency mode", () => {
    expect(
      fruitSliceEngineParamsSchema.safeParse({
        fruitPoints: 10,
        bonusPoints: 25,
        bombPenalty: 20,
        spawnIntervalMs: 650,
      }).success,
    ).toBe(true);
    expect(
      fruitSliceEngineParamsSchema.safeParse({ fruitPoints: 999 }).success,
    ).toBe(false);
    expect(
      fruitSliceEngineParamsSchema.safeParse({ unknown: 1 }).success,
    ).toBe(false);

    expect(fruitSliceManifest.tier).not.toBe("heavy");
    const keys = fruitSliceManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "fruitImage",
        "bonusFruitImage",
        "bombImage",
        "bladeColor",
      ]),
    );
    expect(resolveFruitSliceBackdropMode(resolveFruitSliceSkin({ bgImage: "" }))).toBe(
      "gradient",
    );
    expect(
      resolveFruitSliceBackdropMode(
        resolveFruitSliceSkin({ bgImage: "/assets/nano-banana/fruit-slice-stage-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(shouldAssignFruitSliceRelativePosition("static")).toBe(true);
    expect(shouldAssignFruitSliceRelativePosition("absolute")).toBe(false);
  });

  it("slices fruits with multi-slice combo, penalizes bombs without early finish, and clamps score <= 2000", () => {
    expect(segmentIntersectsCircle(0, 0, 100, 0, 50, 10, 15)).toBe(true);
    expect(segmentIntersectsCircle(0, 0, 100, 0, 50, 40, 15)).toBe(false);

    const sim = createFruitSliceSimulation({
      durationSec: 25,
      fruitPoints: 10,
      bonusPoints: 25,
      bombPenalty: 20,
      spawnIntervalMs: 500,
    });

    expect(sim.sliceSegment(0, 500, 750, 500)).toEqual([]);
    sim.start();

    // Inject two fruits and one bomb deterministically via spawnForTest
    sim.spawnTarget({ kind: "fruit", x: 240, y: 500, vx: 0, vy: 0, radius: 46 });
    sim.spawnTarget({ kind: "bonus", x: 460, y: 500, vx: 0, vy: 0, radius: 48 });
    const multiEvents = sim.sliceSegment(100, 500, 620, 500);
    // 10 + 25 + 5 multi-slice combo = 40
    expect(sim.getSnapshot().score).toBe(40);
    expect(sim.getSnapshot().combo).toBe(2);
    expect(multiEvents.some((e) => e.kind === "sliced")).toBe(true);

    // Bomb hit deducts penalty (floored at 0) and resets combo WITHOUT ending early
    sim.spawnTarget({ kind: "bomb", x: 375, y: 500, vx: 0, vy: 0, radius: 44 });
    const bombEvents = sim.sliceSegment(250, 500, 500, 500);
    expect(bombEvents.some((e) => e.kind === "bomb_hit")).toBe(true);
    expect(sim.getSnapshot().score).toBe(20);
    expect(sim.getSnapshot().combo).toBe(0);
    expect(sim.getSnapshot().status).toBe("running");

    // Pause blocks input
    sim.pause();
    expect(shouldAcceptFruitSliceInput("running", true)).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, { tagName: "TEXTAREA" }),
    ).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, { tagName: "BUTTON" }),
    ).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, { tagName: "A" }),
    ).toBe(false);
    expect(
      shouldAcceptFruitSliceInput("running", false, {
        tagName: "SPAN",
        closest: (sel: string) => (sel.includes("button") ? {} : null),
      }),
    ).toBe(false);
    sim.spawnTarget({ kind: "bonus", x: 375, y: 500, vx: 0, vy: 0, radius: 48 });
    expect(sim.quickSlash()).toEqual([]);

    // Resume and verify score ceiling <= 2000
    sim.resume();
    for (let i = 0; i < 120; i += 1) {
      sim.spawnTarget({ kind: "bonus", x: 375, y: 500, vx: 0, vy: 0, radius: 48 });
      sim.quickSlash();
    }
    expect(sim.getSnapshot().score).toBe(2000);
  });

  it("finishes cleanly when timer expires with durationMs >= 1500 and avoids ctx.roundRect", () => {
    const sim = createFruitSliceSimulation({ durationSec: 25 });
    sim.start();
    let finishEvent: { score: number; durationMs: number } | null = null;
    for (let i = 0; i < 260; i += 1) {
      const evs = sim.step(100);
      for (const ev of evs) {
        if (ev.kind === "finish") {
          finishEvent = ev;
        }
      }
    }
    expect(finishEvent).not.toBeNull();
    expect(finishEvent!.durationMs).toBeGreaterThanOrEqual(24_900);
    expect(sim.getSnapshot().status).toBe("finished");

    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("renders ParticleSystem juice/spark bursts and rounded popups without ctx.roundRect and guards non-drawable images", () => {
    const sim = createFruitSliceSimulation({ durationSec: 25 });
    sim.start();
    sim.spawnTarget({ kind: "fruit", x: 300, y: 480, vx: 0, vy: 0, radius: 48 });
    sim.sliceSegment(200, 480, 400, 480);
    sim.spawnTarget({ kind: "bomb", x: 520, y: 480, vx: 0, vy: 0, radius: 44 });
    sim.sliceSegment(450, 480, 600, 480);
    // Keep one active target so image fallback branch executes
    sim.spawnTarget({ kind: "bonus", x: 375, y: 400, vx: 0, vy: 0, radius: 50 });

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 300,
      y: 480,
      count: 14,
      colors: ["#16A34A", "#F43F5E", "#FACC15"],
      shapes: ["circle", "star"],
    });
    particles.burst({
      x: 520,
      y: 480,
      count: 12,
      colors: ["#EF4444", "#F97316", "#FACC15"],
      shapes: ["rect", "star"],
    });
    particles.update(1 / 60);
    expect(particles.getActiveCount()).toBe(26);

    const { ctx, counts } = createRecordingCtx();
    expect("roundRect" in ctx).toBe(false);

    const nonDrawable: AssetImageLike = {
      src: "/fake.png",
      onload: null,
      onerror: null,
      naturalWidth: 100,
      naturalHeight: 100,
    };
    const images = new Map<string, AssetImageLike>([
      ["bonusFruitImage", nonDrawable],
    ]);

    renderFruitSliceCanvas({
      ctx,
      snapshot: sim.getSnapshot(),
      skin: resolveFruitSliceSkin({ bgImage: "" }),
      images,
      particles,
    });

    // Score popups rendered via drawRoundedRectPath (arcTo), never ctx.roundRect
    expect(counts.arcTo).toBeGreaterThanOrEqual(8);
    expect(counts.fillText).toBeGreaterThanOrEqual(2);
    // Non-drawable plain object image is rejected by isDrawableImage -> safe fallback
    expect(counts.drawImage).toBe(0);
    expect(counts.arc).toBeGreaterThan(0);
    expect(counts.save).toBe(counts.restore);

    particles.update(2.0);
    expect(particles.getActiveCount()).toBe(0);
  });

  it("mounts on createCanvasStage, hot-reloads skin, and cleans up canvas on destroy", async () => {
    vi.useFakeTimers();
    const { ctx, counts } = createRecordingCtx();
    const stubCanvas = {
      style: {} as Record<string, string>,
      width: 0,
      height: 0,
      parentElement: null as unknown,
      setAttribute: () => {},
      getContext: () => ctx,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 500 }),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const stubContainer = {
      style: { position: "static" },
      textContent: "",
      clientWidth: 375,
      clientHeight: 500,
      ownerDocument: {
        defaultView: null,
        createElement: () => stubCanvas,
      },
      appendChild: (el: typeof stubCanvas) => {
        el.parentElement = stubContainer;
      },
      removeChild: (el: typeof stubCanvas) => {
        el.parentElement = null;
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 375, height: 500 }),
    };

    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-fruit-slice",
      engineId: "fruit-slice",
      title: "疯狂切水果",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#16A34A", bgImage: "" },
      rules: { maxPlaysPerDay: 5, gameDurationSec: 15, rulesText: ["规则"] },
      share: {
        title: "切水果",
        description: "描述",
        imageUrl: "/assets/saas/cover-fruit-slice.jpg",
      },
      prizes: [
        {
          prizeId: "p-1",
          kind: "none",
          name: "谢谢参与",
          imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          weight: 100,
        },
      ],
      engineParams: { fruitPoints: 10, bonusPoints: 25, bombPenalty: 20 },
    });

    const runtime = await fruitSliceModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });

    try {
      expect(stubContainer.style.position).toBe("relative");
      expect(stubCanvas.parentElement).toBe(stubContainer);
      const rendersBeforeSkin = counts.clearRect;
      runtime.applySkin({ themePrimary: "#EA580C", bladeColor: "#F97316", bgImage: "" });
      expect(counts.clearRect).toBeGreaterThan(rendersBeforeSkin);

      runtime.start();
      vi.advanceTimersByTime(200);
      expect(emitted.some((e) => e.kind === "progress")).toBe(true);

      runtime.pause();
      runtime.resume();
      runtime.reset();
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }
    expect(stubCanvas.parentElement).toBeNull();
  });
});
