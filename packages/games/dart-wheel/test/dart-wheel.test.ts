import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ActivitySnapshotSchema, type GameEvent } from "@h5-games/contract";
import {
  dartWheelEngineParamsSchema,
  dartWheelManifest,
  resolveDartWheelSkin,
} from "../src/manifest.js";
import {
  createDartWheelSimulation,
  type DartPrizeSlot,
} from "../src/simulation.js";
import {
  dartWheelModule,
  resolveDartWheelBackdropMode,
  shouldAcceptDartWheelTrigger,
  shouldAssignDartWheelRelativePosition,
} from "../src/index.js";

const SAMPLE_PRIZES: readonly DartPrizeSlot[] = [
  { prizeId: "dw-top", label: "一等奖 蓝牙耳机", isMiss: false },
  { prizeId: "dw-coffee", label: "二等奖 咖啡券", isMiss: false },
  { prizeId: "dw-miss", label: "谢谢参与", isMiss: true },
];

describe("@h5-games/game-dart-wheel", () => {
  it("validates strict engine params, canonical skin slots, and backdrop transparency", () => {
    expect(
      dartWheelEngineParamsSchema.safeParse({ throwDurationMs: 1000 }).success,
    ).toBe(true);
    expect(
      dartWheelEngineParamsSchema.safeParse({ throwDurationMs: 300 }).success,
    ).toBe(false);
    expect(
      dartWheelEngineParamsSchema.safeParse({
        throwDurationMs: 1000,
        extra: true,
      }).success,
    ).toBe(false);

    const keys = dartWheelManifest.skinSlots.map((s) => s.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "themePrimary",
        "accentColor",
        "themeBgTop",
        "themeBgBottom",
        "bgImage",
        "centerButtonText",
        "dartImage",
        "balloonAccent",
      ]),
    );
    expect(
      resolveDartWheelBackdropMode(resolveDartWheelSkin({ bgImage: "" })),
    ).toBe("gradient");
    expect(
      resolveDartWheelBackdropMode(
        resolveDartWheelSkin({
          bgImage: "/assets/nano-banana/dart-wheel-stage-bg.jpg",
        }),
      ),
    ).toBe("transparent");
    expect(shouldAssignDartWheelRelativePosition("static")).toBe(true);
    expect(shouldAssignDartWheelRelativePosition("relative")).toBe(false);
  });

  it("guards double clicks/pause/editable targets and pops exact target balloon", () => {
    const sim = createDartWheelSimulation({
      prizes: SAMPLE_PRIZES,
      throwDurationMs: 1000,
    });

    expect(sim.getSnapshot().balloons).toHaveLength(9);
    expect(shouldAcceptDartWheelTrigger("idle", true)).toBe(false);
    expect(
      shouldAcceptDartWheelTrigger("idle", false, { tagName: "INPUT" }),
    ).toBe(false);
    expect(
      shouldAcceptDartWheelTrigger("idle", false, { isContentEditable: true }),
    ).toBe(false);

    sim.setPaused(true);
    expect(sim.requestThrow()).toBe(false);
    sim.setPaused(false);

    expect(sim.requestThrow()).toBe(true);
    expect(sim.getSnapshot().phase).toBe("requesting");
    expect(sim.requestThrow()).toBe(false);

    expect(sim.beginThrow("dw-coffee", "win")).toBe(true);
    const snap0 = sim.getSnapshot();
    expect(snap0.phase).toBe("animating");
    expect(snap0.balloons[snap0.targetBalloonIndex]?.prizeId).toBe("dw-coffee");

    let popped = false;
    let revealedPrizeId: string | null = null;
    for (let i = 0; i < 25; i += 1) {
      const evs = sim.step(50);
      for (const ev of evs) {
        if (ev.kind === "balloon_pop") popped = true;
        if (ev.kind === "reveal_complete") revealedPrizeId = ev.prizeId;
      }
    }
    expect(popped).toBe(true);
    expect(revealedPrizeId).toBe("dw-coffee");
    expect(sim.getSnapshot().phase).toBe("revealed");
    expect(
      sim.getSnapshot().balloons[sim.getSnapshot().targetBalloonIndex]?.popped,
    ).toBe(true);

    // Direct re-throw restores balloons and allows draw_request
    expect(sim.requestThrow()).toBe(true);
    expect(sim.getSnapshot().balloons.every((b) => !b.popped)).toBe(true);

    // Miss outcome targets a miss balloon
    expect(sim.beginThrow("dw-miss", "miss")).toBe(true);
    const missSnap = sim.getSnapshot();
    expect(missSnap.balloons[missSnap.targetBalloonIndex]?.isMiss).toBe(true);

    sim.reset();
    expect(sim.getSnapshot().phase).toBe("idle");
    expect(sim.step(2000)).toEqual([]);

    const rendererSrc = readFileSync(
      new URL("../src/renderer.ts", import.meta.url),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");
  });

  it("emits draw_request on runtime.start()", async () => {
    const stubCanvas = {
      style: {} as Record<string, string>,
      width: 0,
      height: 0,
      parentElement: null as unknown,
      setAttribute: () => {},
      getContext: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const stubContainer = {
      style: { position: "relative" },
      textContent: "",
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
      getBoundingClientRect: () => ({ width: 340, height: 450 }),
    };

    const emitted: GameEvent[] = [];
    const snapshot = ActivitySnapshotSchema.parse({
      activityId: "act-dart-wheel",
      engineId: "dart-wheel",
      title: "飞镖扎气球",
      status: "active",
      startsAt: "2026-01-01T00:00:00+08:00",
      endsAt: "2028-12-31T23:59:59+08:00",
      skin: { themePrimary: "#E11D48" },
      rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
      share: {
        title: "飞镖扎气球",
        description: "描述",
        imageUrl: "/assets/saas/cover-dart-wheel.jpg",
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
      engineParams: { throwDurationMs: 1000 },
    });

    const runtime = await dartWheelModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });

    try {
      runtime.start();
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);
    } finally {
      runtime.destroy();
    }
  });
});
