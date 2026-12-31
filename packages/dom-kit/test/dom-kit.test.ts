import { describe, expect, it, vi } from "vitest";
import {
  parseActivityId,
  parseParticipantId,
  parsePrizeId,
  parsePrizeRecordId,
  parseRedeemCode,
  type GameEvent,
  type ShellCommand,
} from "@h5-games/contract";
import {
  bindSkinCssVars,
  createLotteryController,
  createSafeImage,
  createScoreTimer,
  pickSkinToken,
} from "../src/index.js";

function makeRevealCommand(): ShellCommand {
  const prizeId = parsePrizeId("prize-1");
  return {
    kind: "reveal_draw",
    prizeId,
    outcome: {
      kind: "win",
      record: {
        recordId: parsePrizeRecordId("rec-1"),
        activityId: parseActivityId("act-test"),
        participantId: parseParticipantId("p-1"),
        prizeId,
        prizeName: "头等奖",
        prizeImageUrl: "/assets/nano-banana/prize-coffee.jpg",
        wonAt: "2026-06-01T10:00:00+08:00",
        status: "issued",
        kind: "redeem_code",
        redeemCode: parseRedeemCode("CF-ABCD-1234"),
        instructions: "门店核销",
        expiresAt: "2028-12-31T23:59:59+08:00",
      },
    },
  };
}

describe("DomLotteryController", () => {
  it("debounces duplicate clicks, defers completion while paused, and completes reveal on resume", () => {
    const events: GameEvent[] = [];
    const phases: string[] = [];
    const pendingTimers: Array<() => void> = [];

    const ctrl = createLotteryController({
      durationMs: 900,
      onEmit: (e) => events.push(e),
      onStateChange: (s) => phases.push(s.kind),
      scheduleTimeout: (cb) => {
        pendingTimers.push(cb);
        return () => {
          const idx = pendingTimers.indexOf(cb);
          if (idx >= 0) {
            pendingTimers.splice(idx, 1);
          }
        };
      },
    });

    expect(ctrl.requestDraw(2)).toBe(true);
    expect(ctrl.requestDraw(3)).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    ctrl.dispatch(makeRevealCommand());
    expect(ctrl.getState().kind).toBe("animating");

    ctrl.setPaused(true);
    pendingTimers.shift()?.();
    expect(ctrl.getState().kind).toBe("animating");
    expect(events.length).toBe(1);

    ctrl.setPaused(false);
    expect(ctrl.getState().kind).toBe("revealed");
    expect(events[1]).toEqual({
      kind: "reveal_complete",
      prizeId: parsePrizeId("prize-1"),
    });
    expect(phases).toEqual(["requesting", "animating", "revealed"]);

    ctrl.reset();
    expect(ctrl.getState().kind).toBe("idle");
    ctrl.destroy();
  });

  it("ignores overlapping reveal_draw while an active reveal animation is in flight", () => {
    const events: GameEvent[] = [];
    const pendingTimers: Array<() => void> = [];
    const ctrl = createLotteryController({
      durationMs: 900,
      onEmit: (e) => events.push(e),
      scheduleTimeout: (cb) => {
        pendingTimers.push(cb);
        return () => {
          const idx = pendingTimers.indexOf(cb);
          if (idx >= 0) pendingTimers.splice(idx, 1);
        };
      },
    });

    expect(ctrl.requestDraw(0)).toBe(true);
    ctrl.dispatch(makeRevealCommand());
    expect(ctrl.getState().kind).toBe("animating");

    const secondCmd = makeRevealCommand();
    if (secondCmd.kind === "reveal_draw") {
      ctrl.dispatch({
        ...secondCmd,
        prizeId: parsePrizeId("prize-2"),
      });
    }

    pendingTimers.shift()?.();
    expect(events[1]).toEqual({
      kind: "reveal_complete",
      prizeId: parsePrizeId("prize-1"),
    });
    ctrl.destroy();
  });
});

describe("DomScoreTimer", () => {
  it("throttles progress events, clamps scores to [0, 2000], passes deltaMs to onTick, and reports real elapsed duration", () => {
    const events: GameEvent[] = [];
    const tickDeltas: number[] = [];
    const timer = createScoreTimer({
      durationSec: 10,
      tickIntervalMs: 50,
      progressEmitIntervalMs: 200,
      onEmit: (e) => events.push(e),
      onTick: (_snap, deltaMs) => tickDeltas.push(deltaMs),
    });

    timer.start();
    timer.stop();
    expect(timer.addScore(1500, 3)).toBe(1500);
    expect(timer.addScore(900, 4)).toBe(500);
    expect(timer.getSnapshot().score).toBe(2000);

    timer.tick(50);
    timer.tick(50);
    timer.tick(50);
    const progressBefore200 = events.filter((e) => e.kind === "progress").length;
    expect(progressBefore200).toBe(1);

    timer.tick(50);
    expect(events.filter((e) => e.kind === "progress").length).toBe(2);
    expect(tickDeltas).toEqual([0, 50, 50, 50, 50]);

    timer.pause();
    expect(timer.getSnapshot().phase).toBe("paused");
    expect(timer.addScore(10)).toBe(0);
    timer.tick(500);
    expect(timer.getSnapshot().elapsedMs).toBe(200);
    timer.resume();
    timer.stop();

    timer.finishEarly({ hits: 4 });
    const finishEvent = events.find((e) => e.kind === "finish");
    expect(finishEvent).toEqual({
      kind: "finish",
      score: 2000,
      durationMs: 200,
      metrics: { hits: 4 },
    });
    timer.destroy();
  });

  it("tracks real wall-clock deltas under delayed interval callbacks without counting paused time", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 10_000;
      const tickDeltas: number[] = [];
      const timer = createScoreTimer({
        durationSec: 10,
        tickIntervalMs: 50,
        now: () => wallMs,
        onEmit: () => {},
        onTick: (_snap, deltaMs) => tickDeltas.push(deltaMs),
      });

      timer.start();
      // Simulate main-thread stall: a single 50ms interval fires after 260ms of real wall time
      wallMs += 260;
      vi.advanceTimersByTime(50);
      expect(timer.getSnapshot().elapsedMs).toBe(260);
      expect(tickDeltas).toEqual([0, 260]);

      // Pause for 5000ms of wall time; resumed tick must not count paused time
      timer.pause();
      wallMs += 5000;
      vi.advanceTimersByTime(500);
      expect(timer.getSnapshot().elapsedMs).toBe(260);

      timer.resume();
      wallMs += 50;
      vi.advanceTimersByTime(50);
      expect(timer.getSnapshot().elapsedMs).toBe(310);

      // Pausing after un-delivered active wall time must preserve that elapsed time
      wallMs += 2500;
      timer.pause();
      expect(timer.getSnapshot().elapsedMs).toBe(2810);

      // Resume and jump past the 10,000ms deadline without an interval callback firing:
      // addScore() must expire immediately and award 0 points
      timer.resume();
      wallMs += 7500;
      expect(timer.addScore(20, 1)).toBe(0);
      expect(timer.getSnapshot().phase).toBe("ended");
      expect(timer.getSnapshot().score).toBe(0);
      expect(timer.getSnapshot().elapsedMs).toBe(10_000);
      timer.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("supports syncClock, expireIfPastDeadline, resetCombo emit, and getFinishMetrics", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 50_000;
      const events: GameEvent[] = [];
      let ticks = 0;
      const timer = createScoreTimer({
        durationSec: 10,
        tickIntervalMs: 50,
        now: () => wallMs,
        onEmit: (e) => events.push(e),
        onTick: (_snap, dt) => {
          if (dt > 0) ticks += 1;
        },
        getFinishMetrics: () => ({ answered: 3 }),
      });

      timer.start();
      expect(timer.addScore(20, 2, { syncClock: false })).toBe(20);
      wallMs += 10;
      // expireIfPastDeadline must not fire onTick before the deadline
      expect(timer.expireIfPastDeadline()).toBe(true);
      expect(ticks).toBe(0);

      expect(timer.resetCombo({ emit: true, syncClock: false })).toBe(true);
      expect(events[events.length - 1]).toEqual({
        kind: "score",
        score: 20,
        delta: 0,
        combo: 0,
      });

      wallMs += 10_000;
      expect(timer.syncClock()).toBe(false);
      expect(timer.getSnapshot().phase).toBe("ended");
      expect(events.filter((e) => e.kind === "finish")).toEqual([
        {
          kind: "finish",
          score: 20,
          durationMs: 10_000,
          metrics: { answered: 3 },
        },
      ]);
      timer.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces phase and deadline guards on setScore, keeps { syncClock: false } atomic across millisecond boundaries, and prevents reentrant start interval leaks", () => {
    vi.useFakeTimers();
    try {
      let wallMs = 0;
      const events: GameEvent[] = [];
      const timer = createScoreTimer({
        durationSec: 5,
        now: () => wallMs,
        onEmit: (e) => events.push(e),
      });

      // Idle write rejected
      expect(timer.setScore(500, 3)).toBe(false);
      expect(timer.getSnapshot().score).toBe(0);

      timer.start();
      // Active write accepted
      expect(timer.setScore(120, 2)).toBe(true);
      expect(timer.getSnapshot().score).toBe(120);

      // Paused write rejected
      timer.pause();
      expect(timer.setScore(777, 8)).toBe(false);
      expect(timer.getSnapshot().score).toBe(120);
      timer.resume();

      // Atomic synchronous input crossing deadline between entry check (4999) and addScore (5000)
      wallMs = 4999;
      expect(timer.syncClock()).toBe(true);
      wallMs = 5000;
      expect(timer.addScore(30, 3, { syncClock: false })).toBe(30);
      expect(timer.getSnapshot().phase).toBe("playing");
      expect(timer.getSnapshot().score).toBe(150);

      // Next boundary check expires with exact committed score and rejects post-deadline setScore
      expect(timer.setScore(987, 9)).toBe(false);
      expect(timer.getSnapshot().phase).toBe("ended");
      expect(timer.getSnapshot().score).toBe(150);
      expect(events.filter((e) => e.kind === "finish")).toEqual([
        { kind: "finish", score: 150, durationMs: 5000 },
      ]);
      // Ended write rejected
      expect(timer.setScore(432)).toBe(false);
      expect(timer.getSnapshot().score).toBe(150);
      timer.destroy();

      // Reentrant destroy during start() must not schedule a leaked interval
      let reentrant!: ReturnType<typeof createScoreTimer>;
      reentrant = createScoreTimer({
        durationSec: 5,
        now: () => wallMs,
        onEmit: (e) => {
          if (e.kind === "progress") {
            reentrant.destroy();
          }
        },
      });
      reentrant.start();
      expect(reentrant.isDestroyed).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("skin-dom helpers", () => {
  it("binds CSS custom properties, data attributes, and preserves failed image fallback on repeated unchanged URLs", () => {
    const cssProps = new Map<string, string>();
    const attrs = new Map<string, string>();
    const fakeEl = {
      style: {
        setProperty(k: string, v: string) {
          cssProps.set(k, v);
        },
      },
      setAttribute(k: string, v: string) {
        attrs.set(k, v);
      },
    } as unknown as HTMLElement;

    bindSkinCssVars(fakeEl, {
      themePrimary: "#E11D48",
      accentColor: "#FACC15",
      themeBgTop: "#881337",
    });

    expect(cssProps.get("--h5-theme-primary")).toBe("#E11D48");
    expect(cssProps.get("--h5-accent-color")).toBe("#FACC15");
    expect(cssProps.get("--h5-theme-bg-top")).toBe("#881337");
    expect(attrs.get("data-skin-primary")).toBe("#E11D48");
    expect(attrs.get("data-skin-accent")).toBe("#FACC15");
    expect(pickSkinToken({ themePrimary: "  " }, "themePrimary", "#000000")).toBe(
      "#000000",
    );

    const imgEl = {
      alt: "",
      draggable: true,
      src: "",
      style: { cssText: "", display: "" },
      onerror: null as (() => void) | null,
      onload: null as (() => void) | null,
      getAttribute(name: string) {
        return name === "src" ? this.src : null;
      },
    };
    const fallbackEl = {
      textContent: "",
      style: { cssText: "", display: "", background: "", borderColor: "", color: "" },
    };
    const fakeDoc = {
      createElement(tag: string) {
        return tag === "img" ? imgEl : fallbackEl;
      },
    } as unknown as Document;

    const handle = createSafeImage(fakeDoc, {
      alt: "礼盒",
      fallbackText: "幸运礼盒",
    });
    handle.setSrc("/assets/box.png");
    expect(imgEl.src).toBe("/assets/box.png");
    expect(imgEl.style.display).toBe("block");
    expect(fallbackEl.style.display).toBe("none");

    imgEl.onerror?.();
    expect(imgEl.style.display).toBe("none");
    expect(fallbackEl.style.display).toBe("flex");

    handle.setSrc("/assets/box.png");
    expect(imgEl.style.display).toBe("none");
    expect(fallbackEl.style.display).toBe("flex");

    handle.setSrc("/assets/box-v2.png");
    expect(imgEl.src).toBe("/assets/box-v2.png");
    expect(imgEl.style.display).toBe("block");
    expect(fallbackEl.style.display).toBe("none");

    const staleOnLoad = imgEl.onload;
    handle.setSrc("");
    expect(imgEl.style.display).toBe("none");
    expect(fallbackEl.style.display).toBe("flex");
    staleOnLoad?.();
    expect(imgEl.style.display).toBe("none");
    expect(fallbackEl.style.display).toBe("flex");

    handle.destroy();
    expect(imgEl.onerror).toBeNull();
  });
});
