import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GameEngineManifestSchema,
  parseActivityId,
  parseParticipantId,
  parsePrizeId,
  parsePrizeRecordId,
  parseRedeemCode,
  type DrawOutcome,
  type GameEvent,
  type PrizeConfig,
} from "@h5-games/contract";
import {
  CENTER_CELL_INDEX,
  DEFAULT_GRID_SKIN,
  GridEngineParamsSchema,
  GridLotteryController,
  RING_ORDER,
  compositeHexOver,
  computeMarqueePlan,
  getContrastRatio,
  getRelativeLuminance,
  gridLotteryManifest,
  mapPrizesToEightSlots,
  parseGridEngineParams,
  parseHexRgb,
  resolveBlindBoxRevealImageUrl,
  resolveGridSkin,
  resolveGridStageBackground,
  resolveGridSubtitleColor,
  resolveGridSurfaceInk,
  withHexAlpha,
} from "../src/index.js";

function makePrizes(count: number): readonly PrizeConfig[] {
  const prizes: PrizeConfig[] = [];
  for (let i = 0; i < count; i += 1) {
    if (i === count - 1) {
      prizes.push({
        kind: "none",
        prizeId: parsePrizeId(`prize-miss-${i}`),
        name: "谢谢参与",
        imageUrl: "/assets/thanks.png",
        weight: 25,
      });
      continue;
    }
    prizes.push({
      kind: "redeem_code",
      prizeId: parsePrizeId(`prize-${i}`),
      name: `奖品 ${i + 1}`,
      imageUrl: `/assets/prize-${i}.png`,
      weight: 10,
      totalStock: 20,
      instructions: "到店出示核销码",
      expiresAt: "2027-12-31T23:59:59+08:00",
    });
  }
  return prizes;
}

function makeWinOutcome(prizeId: string, prizeName = "定制礼盒"): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId(`rec-${prizeId}`),
      activityId: parseActivityId("act-grid-demo"),
      participantId: parseParticipantId("guest-1001"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/prize.png",
      wonAt: "2026-05-01T10:00:00+08:00",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("GRID-8899-ABCD"),
      instructions: "到店出示核销",
      expiresAt: "2027-12-31T23:59:59+08:00",
    },
  };
}

function makeMissOutcome(prizeId: string | null = null): DrawOutcome {
  return {
    kind: "miss",
    prizeId: prizeId === null ? null : parsePrizeId(prizeId),
    prizeName: "谢谢参与",
    message: "差一点点，下次一定中",
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("grid-lottery manifest and skin resolution", () => {
  it("conforms to GameEngineManifestSchema with required skinSlots and valid hex color defaults", () => {
    const parsed = GameEngineManifestSchema.safeParse(gridLotteryManifest);
    expect(parsed.success).toBe(true);
    expect(gridLotteryManifest.engineId).toBe("grid-lottery");
    expect(gridLotteryManifest.name).toBe("九宫格盲盒抽奖");
    expect(gridLotteryManifest.mode).toBe("lottery");
    expect(gridLotteryManifest.logicalWidth).toBe(750);
    expect(gridLotteryManifest.logicalHeight).toBe(750);

    const slotKeys = gridLotteryManifest.skinSlots.map((slot) => slot.key);
    expect(slotKeys).toEqual([
      "themePrimary",
      "accentColor",
      "cellBg",
      "activeGlowColor",
      "centerButtonText",
      "boxImage",
      "bgImage",
      "themeBgTop",
      "themeBgBottom",
    ]);

    const boxImageSlot = gridLotteryManifest.skinSlots.find(
      (slot) => slot.key === "boxImage",
    );
    expect(boxImageSlot).toEqual({
      key: "boxImage",
      label: "盲盒封面图",
      type: "image",
      required: false,
      defaultValue: "",
      description: "盲盒模式下单个未开启盲盒贴图 URL",
    });

    expect(
      resolveGridStageBackground(
        resolveGridSkin({ bgImage: "/assets/nano-banana/nine-grid-carnival-bg.jpg" }),
      ),
    ).toBe("transparent");
    expect(
      resolveGridStageBackground(resolveGridSkin({ bgImage: "" })),
    ).toContain("linear-gradient(");
    expect(
      resolveBlindBoxRevealImageUrl(makeWinOutcome("prize-1")),
    ).toBe("/assets/prize.png");
    expect(resolveBlindBoxRevealImageUrl(makeMissOutcome(null))).toBeNull();

    const hexPattern = /^#[0-9a-fA-F]{6}$/;
    const colorSlots = gridLotteryManifest.skinSlots.filter(
      (slot) => slot.type === "color",
    );
    expect(colorSlots.length).toBe(6);
    for (const slot of colorSlots) {
      expect(slot.defaultValue).toMatch(hexPattern);
    }
  });

  it("resolves canonical skin overrides, ignores legacy aliases, and skips blank values", () => {
    const resolved = resolveGridSkin({
      themePrimary: "#1D4ED8",
      cellBg: "#EFF6FF",
      activeGlowColor: "#38BDF8",
      centerButtonText: "拆开好礼",
      boxImage: "  /assets/blind-box-3d.png  ",
      themeBgTop: "   ",
    });

    expect(resolved).toEqual({
      themePrimary: "#1D4ED8",
      accentColor: DEFAULT_GRID_SKIN.accentColor,
      cellBg: "#EFF6FF",
      activeGlowColor: "#38BDF8",
      centerButtonText: "拆开好礼",
      boxImage: "/assets/blind-box-3d.png",
      bgImage: DEFAULT_GRID_SKIN.bgImage,
      themeBgTop: DEFAULT_GRID_SKIN.themeBgTop,
      themeBgBottom: DEFAULT_GRID_SKIN.themeBgBottom,
    });

    const ignoringAliases = resolveGridSkin({
      primaryColor: "#111111",
      themeSecondary: "#222222",
      buttonLabel: "旧按钮",
    });
    expect(ignoringAliases.themePrimary).toBe(DEFAULT_GRID_SKIN.themePrimary);
    expect(ignoringAliases.accentColor).toBe(DEFAULT_GRID_SKIN.accentColor);
    expect(ignoringAliases.centerButtonText).toBe(
      DEFAULT_GRID_SKIN.centerButtonText,
    );
    expect(ignoringAliases.boxImage).toBe("");
    expect(ignoringAliases.bgImage).toBe("");
  });

  it("computes WCAG contrast and adapts cell text ink for dark presets like 暗夜盲盒", () => {
    expect(parseHexRgb("#2E1065")).toEqual({ r: 46, g: 16, b: 101 });
    expect(parseHexRgb(" #fff ")).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHexRgb("rgb(0,0,0)")).toBeNull();

    expect(getRelativeLuminance("#000000")).toBeCloseTo(0, 6);
    expect(getRelativeLuminance("#FFFFFF")).toBeCloseTo(1, 6);
    expect(getContrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);

    const lightPresetInk = resolveGridSurfaceInk("#FFF7ED");
    expect(lightPresetInk.isDarkSurface).toBe(false);
    expect(lightPresetInk.textColor).toBe("#4A1515");
    expect(getContrastRatio(lightPresetInk.textColor, "#FFF7ED") ?? 0).toBeGreaterThanOrEqual(4.5);

    const oceanPresetInk = resolveGridSurfaceInk("#F0F9FF");
    expect(oceanPresetInk.isDarkSurface).toBe(false);
    expect(oceanPresetInk.textColor).toBe("#4A1515");

    const darkPresetInk = resolveGridSurfaceInk("#2E1065");
    expect(darkPresetInk.isDarkSurface).toBe(true);
    expect(darkPresetInk.textColor).toBe("#F8FAFC");
    expect(darkPresetInk.textShadow).not.toBe("none");
    expect(getContrastRatio(darkPresetInk.textColor, "#2E1065") ?? 0).toBeGreaterThanOrEqual(10);

    const brightGlowInk = resolveGridSurfaceInk("#FACC15");
    expect(brightGlowInk.isDarkSurface).toBe(false);
    expect(brightGlowInk.textColor).toBe("#4A1515");
    expect(getContrastRatio(brightGlowInk.textColor, "#FACC15") ?? 0).toBeGreaterThanOrEqual(4.5);

    const darkSubtitle = resolveGridSubtitleColor("#7C3AED", "#F472B6", "#2E1065");
    expect(darkSubtitle).toBe("#F472B6");
    expect(getContrastRatio(darkSubtitle, "#2E1065") ?? 0).toBeGreaterThanOrEqual(4.5);

    const lightSubtitle = resolveGridSubtitleColor("#DC2626", "#FBBF24", "#FFF7ED");
    expect(lightSubtitle).toBe("#DC2626");
    expect(getContrastRatio(lightSubtitle, "#FFF7ED") ?? 0).toBeGreaterThanOrEqual(4.5);

    const fallbackSubtitle = resolveGridSubtitleColor("#3B0764", "#4C1D95", "#2E1065");
    expect(fallbackSubtitle).toBe("#F8FAFC");
    expect(getContrastRatio(fallbackSubtitle, "#2E1065") ?? 0).toBeGreaterThanOrEqual(4.5);

    expect(resolveGridSurfaceInk("invalid-color")).toEqual({
      textColor: "#4A1515",
      textShadow: "none",
      isDarkSurface: false,
    });

    // Exhaustive WCAG AA guarantee across all 4,096 3-digit hex surfaces (including mid-luminance #777, #808080, #781)
    let failures = 0;
    for (let r = 0; r < 16; r += 1) {
      for (let g = 0; g < 16; g += 1) {
        for (let b = 0; b < 16; b += 1) {
          const hex = `#${r.toString(16)}${g.toString(16)}${b.toString(16)}`;
          const ink = resolveGridSurfaceInk(hex);
          const ratio = getContrastRatio(ink.textColor, hex) ?? 0;
          if (ratio < 4.5) failures += 1;
        }
      }
    }
    expect(failures).toBe(0);
    expect(getContrastRatio(resolveGridSurfaceInk("#808080").textColor, "#808080") ?? 0).toBeGreaterThanOrEqual(4.5);

    // Shipped presets composited badge & revealed subtitle WCAG AA verification
    const shippedPresets = [
      { themePrimary: "#DC2626", accentColor: "#FBBF24", cellBg: "#FFF7ED", activeGlowColor: "#F59E0B" },
      { themePrimary: "#7C3AED", accentColor: "#F472B6", cellBg: "#2E1065", activeGlowColor: "#FACC15" },
      { themePrimary: "#0284C7", accentColor: "#38BDF8", cellBg: "#F0F9FF", activeGlowColor: "#FDE047" },
    ] as const;
    for (const preset of shippedPresets) {
      const inactiveBadgeBg = compositeHexOver(preset.themePrimary, 0xcc / 255, preset.cellBg);
      const activeBadgeInk = resolveGridSurfaceInk(preset.themePrimary);
      const inactiveBadgeInk = resolveGridSurfaceInk(inactiveBadgeBg);
      const cellInk = resolveGridSurfaceInk(preset.cellBg);
      const glowInk = resolveGridSurfaceInk(preset.activeGlowColor);
      const subtitleColor = resolveGridSubtitleColor(preset.themePrimary, preset.accentColor, preset.cellBg);

      expect(getContrastRatio(activeBadgeInk.textColor, preset.themePrimary) ?? 0).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(inactiveBadgeInk.textColor, inactiveBadgeBg) ?? 0).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(cellInk.textColor, preset.cellBg) ?? 0).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(glowInk.textColor, preset.activeGlowColor) ?? 0).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(subtitleColor, preset.cellBg) ?? 0).toBeGreaterThanOrEqual(4.5);
    }

    // Equivalent shorthand (#666) and 6-digit (#666666) themePrimary produce identical composited inactive badge contrast
    expect(withHexAlpha("#666", "CC")).toBe("#666666CC");
    expect(withHexAlpha(" #abc ", "CC")).toBe("#aabbccCC");
    const shortComposite = compositeHexOver("#666", 0xcc / 255, "#FFF7ED");
    const longComposite = compositeHexOver("#666666", 0xcc / 255, "#FFF7ED");
    expect(shortComposite).toBe(longComposite);
    expect(resolveGridSurfaceInk(shortComposite)).toEqual(resolveGridSurfaceInk(longComposite));
    expect(getContrastRatio(resolveGridSurfaceInk(shortComposite).textColor, shortComposite) ?? 0).toBeGreaterThanOrEqual(4.5);
  });
});

describe("GridEngineParamsSchema boundary parsing", () => {
  it("defaults variant to nine_grid and accepts blind_box", () => {
    expect(GridEngineParamsSchema.parse({})).toEqual({ variant: "nine_grid" });
    expect(GridEngineParamsSchema.parse({ variant: "nine_grid" })).toEqual({
      variant: "nine_grid",
    });
    expect(GridEngineParamsSchema.parse({ variant: "blind_box" })).toEqual({
      variant: "blind_box",
    });
  });

  it("rejects invalid variants and falls back safely in parseGridEngineParams", () => {
    expect(GridEngineParamsSchema.safeParse({ variant: "wheel" }).success).toBe(
      false,
    );
    expect(GridEngineParamsSchema.safeParse(null).success).toBe(false);
    expect(() => GridEngineParamsSchema.parse({ variant: 123 })).toThrow();
    expect(parseGridEngineParams({ variant: "unknown" })).toEqual({
      variant: "nine_grid",
    });
  });
});

describe("mapPrizesToEightSlots", () => {
  it("maps prizes clockwise around perimeter RING_ORDER and never occupies center cell 4", () => {
    const eightPrizes = makePrizes(8);
    const slots = mapPrizesToEightSlots(eightPrizes);

    expect(slots).toHaveLength(8);
    expect(slots.map((s) => s.cellIndex)).toEqual([...RING_ORDER]);
    expect(slots.some((s) => s.cellIndex === CENTER_CELL_INDEX)).toBe(false);
    expect(slots.map((s) => s.prize.prizeId)).toEqual(
      eightPrizes.map((p) => p.prizeId),
    );
  });

  it("cycles gracefully when prizes.length < 8 and slices cleanly when prizes.length > 8", () => {
    const fourPrizes = makePrizes(4);
    const cycled = mapPrizesToEightSlots(fourPrizes);
    expect(cycled).toHaveLength(8);
    expect(cycled.map((s) => s.prize.prizeId)).toEqual([
      fourPrizes[0]?.prizeId,
      fourPrizes[1]?.prizeId,
      fourPrizes[2]?.prizeId,
      fourPrizes[3]?.prizeId,
      fourPrizes[0]?.prizeId,
      fourPrizes[1]?.prizeId,
      fourPrizes[2]?.prizeId,
      fourPrizes[3]?.prizeId,
    ]);

    const tenPrizes = makePrizes(10);
    const truncated = mapPrizesToEightSlots(tenPrizes);
    expect(truncated).toHaveLength(8);
    expect(truncated.map((s) => s.prize.prizeId)).toEqual(
      tenPrizes.slice(0, 8).map((p) => p.prizeId),
    );
  });

  it("throws RangeError when given an empty prize list", () => {
    expect(() => mapPrizesToEightSlots([])).toThrow(RangeError);
  });
});

describe("computeMarqueePlan", () => {
  it("advances strictly clockwise with decelerating delays and lands on exact target for all 64 pairs", () => {
    for (const extraLaps of [0, 2, 3]) {
      for (let start = 0; start < 8; start += 1) {
        for (let target = 0; target < 8; target += 1) {
          const plan = computeMarqueePlan({
            currentRingIndex: start,
            targetRingIndex: target,
            extraLaps,
          });

          const lastStep = plan.steps[plan.steps.length - 1];
          expect(lastStep?.ringIndex).toBe(target);
          expect(lastStep?.cellIndex).toBe(RING_ORDER[target]);
          expect(plan.targetCellIndex).toBe(RING_ORDER[target]);

          let sumDelay = 0;
          for (let i = 0; i < plan.steps.length; i += 1) {
            const step = plan.steps[i];
            expect(step).toBeDefined();
            if (step === undefined) {
              continue;
            }
            const expectedRing = (start + i + 1) % 8;
            expect(step.ringIndex).toBe(expectedRing);
            expect(step.cellIndex).toBe(RING_ORDER[expectedRing]);
            expect(step.delayMs).toBeGreaterThan(0);
            if (i > 0) {
              const prev = plan.steps[i - 1];
              expect(step.delayMs).toBeGreaterThanOrEqual(prev?.delayMs ?? 0);
            }
            sumDelay += step.delayMs;
          }

          if (plan.steps.length > 1) {
            expect(lastStep?.delayMs).toBeGreaterThan(plan.steps[0].delayMs);
          }
          expect(plan.totalDurationMs).toBe(sumDelay);
        }
      }
    }
  });

  it("rejects out-of-bounds indices and invalid delay configuration", () => {
    expect(() =>
      computeMarqueePlan({ currentRingIndex: -1, targetRingIndex: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      computeMarqueePlan({ currentRingIndex: 0, targetRingIndex: 8 }),
    ).toThrow(RangeError);
    expect(() =>
      computeMarqueePlan({
        currentRingIndex: 0,
        targetRingIndex: 2,
        extraLaps: -1,
      }),
    ).toThrow(RangeError);
    expect(() =>
      computeMarqueePlan({
        currentRingIndex: 0,
        targetRingIndex: 2,
        minDelayMs: 200,
        maxDelayMs: 100,
      }),
    ).toThrow(RangeError);
  });
});

describe("GridLotteryController nine_grid mode", () => {
  it("lands deterministically on every single prize ID across all 8 perimeter slots", () => {
    vi.useFakeTimers();
    const prizes = makePrizes(8);

    for (const prize of prizes) {
      const events: GameEvent[] = [];
      const visitedCells: number[] = [];

      const controller = new GridLotteryController({
        prizes,
        engineParams: { variant: "nine_grid" },
        extraLaps: 2,
        minStepDelayMs: 40,
        maxStepDelayMs: 160,
        onEmit: (event) => events.push(event),
        onStateChange: (state) => {
          if (state.kind === "animating") {
            visitedCells.push(state.activeCellIndex);
          }
        },
      });

      expect(controller.requestDraw()).toBe(true);
      expect(controller.getState().kind).toBe("requesting");

      const outcome =
        prize.kind === "none"
          ? makeMissOutcome(prize.prizeId)
          : makeWinOutcome(prize.prizeId, prize.name);

      expect(
        controller.dispatch({
          kind: "reveal_draw",
          prizeId: prize.prizeId,
          outcome,
        }),
      ).toBe(true);
      expect(controller.getState().kind).toBe("animating");

      vi.runAllTimers();

      const finalState = controller.getState();
      expect(finalState.kind).toBe("revealed");
      if (finalState.kind === "revealed") {
        const landedSlot = controller
          .getSlots()
          .find((slot) => slot.cellIndex === finalState.activeCellIndex);
        expect(landedSlot?.prize.prizeId).toBe(prize.prizeId);
        expect(visitedCells[visitedCells.length - 1]).toBe(
          finalState.activeCellIndex,
        );
      }

      expect(events).toEqual([
        { kind: "draw_request", source: "wheel_spin" },
        { kind: "reveal_complete", prizeId: prize.prizeId },
      ]);
    }
  });

  it("blocks double-click during requesting, animating, and revealed states until reset", () => {
    vi.useFakeTimers();
    const prizes = makePrizes(6);
    const events: GameEvent[] = [];

    const controller = new GridLotteryController({
      prizes,
      extraLaps: 2,
      minStepDelayMs: 50,
      maxStepDelayMs: 150,
      onEmit: (event) => events.push(event),
    });

    expect(controller.requestDraw()).toBe(true);
    expect(controller.requestDraw()).toBe(false);
    expect(events).toHaveLength(1);

    const targetPrize = prizes[2];
    expect(targetPrize).toBeDefined();
    if (targetPrize === undefined) {
      return;
    }

    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: targetPrize.prizeId,
        outcome: makeWinOutcome(targetPrize.prizeId, targetPrize.name),
      }),
    ).toBe(true);

    expect(controller.requestDraw()).toBe(false);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: prizes[0]?.prizeId ?? null,
        outcome: makeMissOutcome(null),
      }),
    ).toBe(false);

    vi.runAllTimers();
    expect(controller.getState().kind).toBe("revealed");
    expect(controller.requestDraw()).toBe(false);

    controller.reset();
    expect(controller.getState()).toEqual({
      kind: "idle",
      variant: "nine_grid",
    });
    expect(controller.requestDraw()).toBe(true);
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId: targetPrize.prizeId },
      { kind: "draw_request", source: "wheel_spin" },
    ]);
  });

  it("cancels scheduled marquee timers cleanly on reset mid-animation and supports pause/resume", () => {
    vi.useFakeTimers();
    const prizes = makePrizes(4);
    const events: GameEvent[] = [];

    const controller = new GridLotteryController({
      prizes,
      extraLaps: 3,
      minStepDelayMs: 50,
      maxStepDelayMs: 200,
      onEmit: (event) => events.push(event),
    });

    controller.requestDraw();
    controller.dispatch({
      kind: "reveal_draw",
      prizeId: prizes[1]?.prizeId ?? null,
      outcome: makeWinOutcome(prizes[1]?.prizeId ?? "prize-1"),
    });

    vi.advanceTimersByTime(150);
    expect(controller.getState().kind).toBe("animating");

    controller.reset();
    expect(controller.getState().kind).toBe("idle");

    vi.advanceTimersByTime(10_000);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Verify pause halts timer progression and resume completes landing
    controller.requestDraw();
    const targetId = prizes[0]?.prizeId ?? parsePrizeId("prize-0");
    controller.dispatch({
      kind: "reveal_draw",
      prizeId: targetId,
      outcome: makeWinOutcome(targetId),
    });
    controller.pause();
    vi.advanceTimersByTime(10_000);
    expect(controller.getState().kind).toBe("animating");

    controller.resume();
    vi.runAllTimers();
    expect(controller.getState().kind).toBe("revealed");
    expect(events[events.length - 1]).toEqual({
      kind: "reveal_complete",
      prizeId: targetId,
    });
  });
});

describe("GridLotteryController blind_box mode", () => {
  it("flips the selected mystery box after reveal delay and emits reveal_complete", () => {
    vi.useFakeTimers();
    const prizes = makePrizes(6);
    const events: GameEvent[] = [];

    const controller = new GridLotteryController({
      prizes,
      engineParams: { variant: "blind_box" },
      blindBoxRevealDelayMs: 500,
      onEmit: (event) => events.push(event),
    });

    expect(controller.getVariant()).toBe("blind_box");
    expect(controller.requestDraw(7)).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      variant: "blind_box",
      selectedBoxIndex: 7,
    });

    // Double-click on another box while requesting is ignored
    expect(controller.requestDraw(2)).toBe(false);

    const prizeId = parsePrizeId("prize-1");
    const outcome = makeWinOutcome("prize-1", "二等奖 瑞幸咖啡券");
    expect(
      controller.dispatch({ kind: "reveal_draw", prizeId, outcome }),
    ).toBe(true);
    expect(controller.getState().kind).toBe("animating");

    vi.advanceTimersByTime(499);
    expect(controller.getState().kind).toBe("animating");
    expect(events).toHaveLength(1);

    vi.advanceTimersByTime(1);
    const revealed = controller.getState();
    expect(revealed).toEqual({
      kind: "revealed",
      variant: "blind_box",
      activeRingIndex: null,
      activeCellIndex: 7,
      selectedBoxIndex: 7,
      prizeId,
      outcome,
    });
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);
  });

  it("defaults blind_box selection to center box 4 when started without preferredBoxIndex", () => {
    vi.useFakeTimers();
    const prizes = makePrizes(4);
    const events: GameEvent[] = [];

    const controller = new GridLotteryController({
      prizes,
      engineParams: { variant: "blind_box" },
      blindBoxRevealDelayMs: 300,
      onEmit: (event) => events.push(event),
    });

    expect(controller.requestDraw()).toBe(true);
    expect(controller.getState()).toEqual({
      kind: "requesting",
      variant: "blind_box",
      selectedBoxIndex: CENTER_CELL_INDEX,
    });

    controller.dispatch({
      kind: "reveal_draw",
      prizeId: null,
      outcome: makeMissOutcome(null),
    });
    vi.runAllTimers();

    const finalState = controller.getState();
    expect(finalState.kind).toBe("revealed");
    if (finalState.kind === "revealed") {
      expect(finalState.selectedBoxIndex).toBe(CENTER_CELL_INDEX);
      expect(finalState.outcome.kind).toBe("miss");
    }
    expect(events[events.length - 1]).toEqual({
      kind: "reveal_complete",
      prizeId: null,
    });
  });
});
