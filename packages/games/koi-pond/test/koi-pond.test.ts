import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ParticleSystem, type AssetImageLike } from "@h5-games/canvas-kit";
import {
  ActivitySnapshotSchema,
  DrawOutcomeSchema,
  parsePrizeId,
  type GameEvent,
} from "@h5-games/contract";
import {
  createKoiPondState,
  koiPondManifest,
  koiPondModule,
  resolveKoiPondSkin,
  shouldAcceptKoiPondInput,
  stepKoiPond,
} from "../src/index.js";
import { renderKoiPondCanvas } from "../src/renderer.js";

function createRecordingCtx() {
  const counts = {
    arcTo: 0,
    arc: 0,
    ellipse: 0,
    fillRect: 0,
    drawImage: 0,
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
    globalAlpha: 1,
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
    ellipse: () => {
      counts.ellipse += 1;
    },
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    drawImage: () => {
      counts.drawImage += 1;
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, counts };
}

function createKoiPondTestMount(swimDurationMs = 1000) {
  const { ctx, counts } = createRecordingCtx();
  const stubCanvas = {
    style: {} as Record<string, string>,
    width: 0,
    height: 0,
    parentElement: null as unknown,
    setAttribute: () => {},
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 340, height: 400 }),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const stubContainer = {
    style: { position: "static" },
    textContent: "",
    clientWidth: 340,
    clientHeight: 400,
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
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 340, height: 400 }),
  };

  const emitted: GameEvent[] = [];
  const snapshot = ActivitySnapshotSchema.parse({
    activityId: "act-koi-pond",
    engineId: "koi-pond",
    title: "锦鲤祈福池",
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: {
      themePrimary: "#0D9488",
      accentColor: "#FACC15",
      themeBgTop: "#0F4C5C",
      themeBgBottom: "#062A33",
      bgImage: "",
      koiImage: "",
    },
    rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
    share: {
      title: "锦鲤祈福池",
      description: "描述",
      imageUrl: "/assets/saas/cover-koi-pond.jpg",
    },
    prizes: [
      {
        prizeId: "kp-1",
        kind: "redeem_code",
        name: "一等奖 锦鲤金券",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 50,
        totalStock: 100,
        instructions: "凭核销码到店核销",
        expiresAt: "2028-12-31T23:59:59+08:00",
      },
      {
        prizeId: "kp-2",
        kind: "none",
        name: "谢谢参与",
        imageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
        weight: 50,
      },
    ],
    engineParams: { swimDurationMs },
  });

  return {
    stubCanvas,
    stubContainer,
    emitted,
    counts,
    snapshot,
  };
}

describe("koi-pond engine", () => {
  it("declares manifest and resolves custom water skin", () => {
    expect(koiPondManifest.engineId).toBe("koi-pond");
    expect(koiPondManifest.mode).toBe("lottery");
    expect(koiPondManifest.tier).not.toBe("heavy");
    const skin = resolveKoiPondSkin({ waterColor: "#1D4ED8" });
    expect(skin.waterColor).toBe("#1D4ED8");
  });

  it("completes swimming animation deterministically into revealed", () => {
    const state = createKoiPondState(1000);
    state.phase = "swimming";
    state.targetPrizeId = parsePrizeId("kp-win");
    expect(stepKoiPond(state, 0.5)).toBe(false);
    expect(state.phase).toBe("swimming");
    expect(stepKoiPond(state, 0.6)).toBe(true);
    expect(state.phase).toBe("revealed");
  });

  it("renders particles and coin hole via arcTo without ctx.roundRect and guards non-drawable koi sprites", () => {
    const rendererSrc = readFileSync(
      path.resolve(process.cwd(), "src/renderer.ts"),
      "utf8",
    );
    expect(rendererSrc).not.toContain("ctx.roundRect(");

    const state = createKoiPondState(1000);
    state.phase = "swimming";
    stepKoiPond(state, 0.25);

    const particles = new ParticleSystem({ maxParticles: 64 });
    particles.burst({
      x: 375,
      y: 450,
      count: 16,
      colors: ["#FACC15", "#FDA4AF", "#67E8F9", "#FFFFFF"],
      shapes: ["star", "circle"],
    });
    particles.update(1 / 60);
    expect(particles.getActiveCount()).toBe(16);

    const { ctx, counts } = createRecordingCtx();
    expect("roundRect" in ctx).toBe(false);

    const nonDrawableKoi: AssetImageLike = {
      src: "/fake-koi.png",
      onload: null,
      onerror: null,
      naturalWidth: 192,
      naturalHeight: 192,
    };

    renderKoiPondCanvas(
      ctx,
      state,
      resolveKoiPondSkin({ bgImage: "" }),
      nonDrawableKoi,
      particles,
    );

    expect(counts.arcTo).toBe(4);
    expect(counts.drawImage).toBe(0);
    expect(counts.ellipse).toBe(1);
    expect(counts.arc).toBeGreaterThan(3);
    expect(counts.save).toBe(counts.restore);

    particles.update(2.0);
    expect(particles.getActiveCount()).toBe(0);
  });

  it("guards paused state, active phases, and editable/button targets in shouldAcceptKoiPondInput", () => {
    expect(shouldAcceptKoiPondInput("idle", false)).toBe(true);
    expect(shouldAcceptKoiPondInput("revealed", false)).toBe(true);
    expect(shouldAcceptKoiPondInput("requesting", false)).toBe(false);
    expect(shouldAcceptKoiPondInput("swimming", false)).toBe(false);
    expect(shouldAcceptKoiPondInput("idle", true)).toBe(false);
    expect(shouldAcceptKoiPondInput("idle", false, { tagName: "INPUT" })).toBe(
      false,
    );
    expect(shouldAcceptKoiPondInput("idle", false, { tagName: "BUTTON" })).toBe(
      false,
    );
    expect(shouldAcceptKoiPondInput("idle", false, { tagName: "A" })).toBe(
      false,
    );
    expect(
      shouldAcceptKoiPondInput("idle", false, { isContentEditable: true }),
    ).toBe(false);
    expect(
      shouldAcceptKoiPondInput("idle", false, {
        tagName: "DIV",
        getAttribute: (name: string) => (name === "role" ? "button" : null),
      }),
    ).toBe(false);
    expect(
      shouldAcceptKoiPondInput("idle", false, {
        tagName: "SPAN",
        closest: (sel: string) => (sel.includes("button") ? {} : null),
      }),
    ).toBe(false);
  });

  it("ignores overlapping reveal_draw while swimming and hot-reloads skin cleanly", async () => {
    vi.useFakeTimers();
    const { stubCanvas, stubContainer, emitted, counts, snapshot } =
      createKoiPondTestMount(1000);

    const runtime = await koiPondModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });

    try {
      const winOutcome = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          status: "issued",
          kind: "redeem_code",
          recordId: "rec-kp-1",
          activityId: "act-koi-pond",
          participantId: "user-1",
          prizeId: "kp-1",
          prizeName: "一等奖 锦鲤金券",
          prizeImageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          wonAt: "2026-06-01T10:00:00+08:00",
          redeemCode: "KOI-8888",
          instructions: "凭核销码到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      });
      const missOutcome = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "kp-2",
        prizeName: "谢谢参与",
        message: "下次好运",
      });

      runtime.start();
      expect(emitted).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("kp-1"),
        outcome: winOutcome,
      });

      vi.advanceTimersByTime(300);
      // Overlapping duplicate reveal_draw while swimming must be ignored
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("kp-2"),
        outcome: missOutcome,
      });

      const rendersBeforeSkin = counts.clearRect;
      runtime.applySkin({ waterColor: "#2563EB", themePrimary: "#14B8A6", bgImage: "" });
      expect(counts.clearRect).toBeGreaterThan(rendersBeforeSkin);

      vi.advanceTimersByTime(1500);
      const completes = emitted.filter((e) => e.kind === "reveal_complete");
      expect(completes).toEqual([
        { kind: "reveal_complete", prizeId: parsePrizeId("kp-1") },
      ]);
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }
    expect(stubCanvas.parentElement).toBeNull();
  });

  it("preserves explicit pause across reveal_draw and overlapping commands until resume()", async () => {
    vi.useFakeTimers();
    const { stubContainer, emitted, snapshot } = createKoiPondTestMount(1000);

    const runtime = await koiPondModule.mount({
      container: stubContainer as unknown as HTMLElement,
      snapshot,
      hostEnv: "browser",
      muted: true,
      emit: (ev) => emitted.push(ev),
    });

    try {
      const outcome1 = DrawOutcomeSchema.parse({
        kind: "win",
        record: {
          status: "issued",
          kind: "redeem_code",
          recordId: "rec-kp-2",
          activityId: "act-koi-pond",
          participantId: "user-1",
          prizeId: "kp-1",
          prizeName: "一等奖 锦鲤金券",
          prizeImageUrl: "/assets/nano-banana/prize-lucky-charm.jpg",
          wonAt: "2026-06-01T10:00:00+08:00",
          redeemCode: "KOI-9999",
          instructions: "凭核销码到店核销",
          expiresAt: "2028-12-31T23:59:59+08:00",
        },
      });
      const outcome2 = DrawOutcomeSchema.parse({
        kind: "miss",
        prizeId: "kp-2",
        prizeName: "谢谢参与",
        message: "下次好运",
      });

      runtime.start();
      runtime.pause();
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("kp-1"),
        outcome: outcome1,
      });
      runtime.dispatch({
        kind: "reveal_draw",
        prizeId: parsePrizeId("kp-2"),
        outcome: outcome2,
      });

      vi.advanceTimersByTime(2500);
      expect(emitted.some((e) => e.kind === "reveal_complete")).toBe(false);

      runtime.resume();
      vi.advanceTimersByTime(1800);
      expect(emitted.filter((e) => e.kind === "reveal_complete")).toEqual([
        { kind: "reveal_complete", prizeId: parsePrizeId("kp-1") },
      ]);
    } finally {
      runtime.destroy();
      vi.useRealTimers();
    }
  });
});
