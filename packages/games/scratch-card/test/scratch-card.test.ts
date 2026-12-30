import { describe, expect, it } from "vitest";
import {
  GameEngineManifestSchema,
  parseActivityId,
  parseParticipantId,
  parsePrizeId,
  parsePrizeRecordId,
  parseRedeemCode,
  type DrawOutcome,
  type GameEvent,
} from "@h5-games/contract";
import {
  DEFAULT_FOIL_RECT,
  DEFAULT_SCRATCH_SKIN,
  ScratchCardController,
  ScratchCoverageGrid,
  computeCoverFitRect,
  resolveScratchSkin,
  scratchCardManifest,
} from "../src/index.js";

function makeWinOutcome(prizeId: string, prizeName: string): DrawOutcome {
  return {
    kind: "win",
    record: {
      recordId: parsePrizeRecordId("rec-scratch-1"),
      activityId: parseActivityId("act-scratch-demo"),
      participantId: parseParticipantId("guest-2001"),
      prizeId: parsePrizeId(prizeId),
      prizeName,
      prizeImageUrl: "/assets/prize.png",
      wonAt: "2026-05-01T10:00:00.000Z",
      status: "issued",
      kind: "redeem_code",
      redeemCode: parseRedeemCode("SC-2026-WIN1"),
      instructions: "到店出示核销码",
      expiresAt: "2026-12-31T23:59:59.000Z",
    },
  };
}

function makeMissOutcome(prizeName = "谢谢参与"): DrawOutcome {
  return {
    kind: "miss",
    prizeId: null,
    prizeName,
    message: "差一点就刮中了，再试试手气",
  };
}

describe("scratch-card manifest and skin resolution", () => {
  it("conforms to GameEngineManifestSchema with expected dimensions and hex color slots", () => {
    const parsed = GameEngineManifestSchema.safeParse(scratchCardManifest);
    expect(parsed.success).toBe(true);
    expect(scratchCardManifest.engineId).toBe("scratch-card");
    expect(scratchCardManifest.name).toBe("幸运刮刮乐");
    expect(scratchCardManifest.mode).toBe("lottery");
    expect(scratchCardManifest.logicalWidth).toBe(750);
    expect(scratchCardManifest.logicalHeight).toBe(520);

    const slotKeys = scratchCardManifest.skinSlots.map((slot) => slot.key);
    expect(slotKeys).toEqual([
      "themePrimary",
      "accentColor",
      "foilColor",
      "foilText",
      "foilImage",
      "bgImage",
      "themeBgTop",
      "themeBgBottom",
    ]);

    const foilImageSlot = scratchCardManifest.skinSlots.find(
      (slot) => slot.key === "foilImage",
    );
    expect(foilImageSlot).toEqual({
      key: "foilImage",
      label: "涂层材质图",
      type: "image",
      required: false,
      defaultValue: "",
      description: "可选刮奖金属涂层贴图 URL",
    });

    for (const slot of scratchCardManifest.skinSlots) {
      if (slot.type === "color") {
        expect(slot.defaultValue).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it("applies canonical skin overrides, ignores legacy aliases, and falls back to defaults", () => {
    const resolved = resolveScratchSkin({
      themePrimary: "#0284C7",
      foilColor: "#D4D4D8",
      foilText: "刮开领大奖",
      foilImage: "  /assets/scratch-foil.png  ",
      themeBgTop: "   ",
    });

    expect(resolved.themePrimary).toBe("#0284C7");
    expect(resolved.foilColor).toBe("#D4D4D8");
    expect(resolved.foilText).toBe("刮开领大奖");
    expect(resolved.foilImage).toBe("/assets/scratch-foil.png");
    expect(resolved.themeBgTop).toBe(DEFAULT_SCRATCH_SKIN.themeBgTop);
    expect(resolved.accentColor).toBe(DEFAULT_SCRATCH_SKIN.accentColor);

    const ignoringAliases = resolveScratchSkin({
      primaryColor: "#111111",
      themeSecondary: "#222222",
    });
    expect(ignoringAliases.themePrimary).toBe(DEFAULT_SCRATCH_SKIN.themePrimary);
    expect(ignoringAliases.accentColor).toBe(DEFAULT_SCRATCH_SKIN.accentColor);
    expect(ignoringAliases.foilImage).toBe("");
    expect(ignoringAliases.bgImage).toBe("");
  });

  it("cover-fits foil textures symmetrically inside the scratch foil rect", () => {
    const fittedTall = computeCoverFitRect(1000, 600, {
      x: 68,
      y: 164,
      width: 614,
      height: 236,
    });
    expect(fittedTall).toEqual({
      x: 68,
      y: 164 + (236 - 614 * 0.6) / 2,
      width: 614,
      height: 614 * 0.6,
    });

    const fittedWide = computeCoverFitRect(1200, 200, {
      x: 68,
      y: 164,
      width: 614,
      height: 236,
    });
    expect(fittedWide).toEqual({
      x: 68 + (614 - 236 * 6) / 2,
      y: 164,
      width: 236 * 6,
      height: 236,
    });

    expect(computeCoverFitRect(0, 100, DEFAULT_FOIL_RECT)).toBeNull();
  });
});

describe("ScratchCoverageGrid stroke interpolation and coverage ratio", () => {
  const rect = { x: 100, y: 100, width: 240, height: 120 };

  it("interpolates long strokes across intermediate cells without double-counting", () => {
    const grid = new ScratchCoverageGrid({ rect, cols: 24, rows: 12 });
    expect(grid.getRatio()).toBe(0);

    // Out-of-bounds stroke marks nothing
    expect(grid.markStroke(0, 0, 40, 40, 20)).toBe(0);

    // Single dab marks a small patch
    const afterDab = grid.markStroke(110, 160, 110, 160, 15);
    expect(afterDab).toBeGreaterThan(0);
    expect(afterDab).toBeLessThan(0.1);

    // Fast horizontal swipe interpolates all columns along y = 160
    const afterSwipe = grid.markStroke(100, 160, 340, 160, 20);
    expect(afterSwipe).toBeGreaterThan(0.25);

    // Re-stroking the exact same path is idempotent
    expect(grid.markStroke(100, 160, 340, 160, 20)).toBe(afterSwipe);

    // Full sweep reaches 1.0 and reset() clears back to 0
    for (let y = 110; y <= 215; y += 20) {
      grid.markStroke(100, y, 340, y, 24);
    }
    expect(grid.getRatio()).toBe(1);

    grid.reset();
    expect(grid.getRatio()).toBe(0);
  });

  it("rejects non-positive dimensions or grid counts", () => {
    expect(
      () =>
        new ScratchCoverageGrid({
          rect: { x: 0, y: 0, width: 0, height: 100 },
        }),
    ).toThrow(RangeError);
    expect(() => new ScratchCoverageGrid({ cols: 0 })).toThrow(RangeError);
    expect(() => new ScratchCoverageGrid({ rows: -2 })).toThrow(RangeError);
  });
});

describe("ScratchCardController server-authoritative reveal lifecycle", () => {
  it("blocks scratching and quick-reveal before reveal_draw arrives", () => {
    const events: GameEvent[] = [];
    const sfx: string[] = [];
    const controller = new ScratchCardController({
      foilRect: DEFAULT_FOIL_RECT,
      onEmit: (event) => events.push(event),
      onPlaySfx: (effect) => sfx.push(effect),
    });

    // Scratching in idle does nothing
    const idleAfterScratch = controller.applyScratchPoint(
      DEFAULT_FOIL_RECT.x,
      DEFAULT_FOIL_RECT.y,
      DEFAULT_FOIL_RECT.x + DEFAULT_FOIL_RECT.width,
      DEFAULT_FOIL_RECT.y + DEFAULT_FOIL_RECT.height,
      120,
    );
    expect(idleAfterScratch.kind).toBe("idle");
    expect(controller.revealAll()).toBe(false);
    expect(events).toEqual([]);

    // Request draw transitions idle -> requesting and blocks duplicates
    expect(controller.requestDraw()).toBe(true);
    expect(controller.getState().kind).toBe("requesting");
    expect(controller.requestDraw()).toBe(false);
    expect(events).toEqual([{ kind: "draw_request", source: "wheel_spin" }]);

    // Scratching while requesting still does not reveal or pre-fill coverage
    const reqAfterScratch = controller.applyScratchPoint(
      DEFAULT_FOIL_RECT.x,
      DEFAULT_FOIL_RECT.y + 80,
      DEFAULT_FOIL_RECT.x + DEFAULT_FOIL_RECT.width,
      DEFAULT_FOIL_RECT.y + 80,
      140,
    );
    expect(reqAfterScratch.kind).toBe("requesting");
    expect(controller.revealAll()).toBe(false);
    expect(events).toHaveLength(1);
    expect(sfx).toEqual([]);
  });

  it("auto-reveals at 42% coverage, emits reveal_complete, and plays win SFX", () => {
    const events: GameEvent[] = [];
    const sfx: string[] = [];
    const controller = new ScratchCardController({
      foilRect: DEFAULT_FOIL_RECT,
      onEmit: (event) => events.push(event),
      onPlaySfx: (effect) => sfx.push(effect),
    });

    const prizeId = parsePrizeId("prize-gold-bar");
    expect(controller.requestDraw()).toBe(true);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId,
        outcome: makeWinOutcome("prize-gold-bar", "足金转运珠"),
      }),
    ).toBe(true);

    const initialScratchState = controller.getState();
    expect(initialScratchState.kind).toBe("scratching");
    if (initialScratchState.kind === "scratching") {
      expect(initialScratchState.prizeId).toBe(prizeId);
      expect(initialScratchState.prizeTitle).toBe("足金转运珠");
      expect(initialScratchState.isWin).toBe(true);
      expect(initialScratchState.coverage).toBe(0);
    }

    // Duplicate reveal_draw and requestDraw are rejected while scratching
    expect(controller.requestDraw()).toBe(false);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: null,
        outcome: makeMissOutcome(),
      }),
    ).toBe(false);

    // Small stroke stays below 42% threshold
    const partial = controller.applyScratchPoint(
      DEFAULT_FOIL_RECT.x + 20,
      DEFAULT_FOIL_RECT.y + 40,
      DEFAULT_FOIL_RECT.x + 120,
      DEFAULT_FOIL_RECT.y + 40,
      28,
    );
    expect(partial.kind).toBe("scratching");
    expect(events).toHaveLength(1);

    // Sweep bands until crossing 42% coverage
    let finalState = partial;
    for (let y = DEFAULT_FOIL_RECT.y + 30; y < DEFAULT_FOIL_RECT.y + DEFAULT_FOIL_RECT.height; y += 44) {
      finalState = controller.applyScratchPoint(
        DEFAULT_FOIL_RECT.x + 10,
        y,
        DEFAULT_FOIL_RECT.x + DEFAULT_FOIL_RECT.width - 10,
        y,
        32,
      );
      if (finalState.kind === "revealed") {
        break;
      }
    }

    expect(finalState.kind).toBe("revealed");
    if (finalState.kind === "revealed") {
      expect(finalState.coverage).toBeGreaterThanOrEqual(0.42);
      expect(finalState.prizeTitle).toBe("足金转运珠");
    }
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId },
    ]);
    expect(sfx).toEqual(["win"]);

    // Post-reveal actions do not re-emit or start draw before reset()
    expect(controller.revealAll()).toBe(false);
    expect(controller.requestDraw()).toBe(false);
    expect(events).toHaveLength(2);
  });

  it("supports revealAll() quick-reveal on miss and full reset() for replay", () => {
    const events: GameEvent[] = [];
    const sfx: string[] = [];
    const controller = new ScratchCardController({
      foilRect: DEFAULT_FOIL_RECT,
      onEmit: (event) => events.push(event),
      onPlaySfx: (effect) => sfx.push(effect),
    });

    expect(controller.requestDraw()).toBe(true);
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: null,
        outcome: makeMissOutcome("再接再厉"),
      }),
    ).toBe(true);

    expect(controller.revealAll()).toBe(true);
    expect(controller.revealAll()).toBe(false);

    const revealed = controller.getState();
    expect(revealed.kind).toBe("revealed");
    if (revealed.kind === "revealed") {
      expect(revealed.prizeId).toBeNull();
      expect(revealed.prizeTitle).toBe("再接再厉");
      expect(revealed.isWin).toBe(false);
      expect(revealed.coverage).toBe(1);
    }
    expect(sfx).toEqual(["lose"]);
    expect(events).toEqual([
      { kind: "draw_request", source: "wheel_spin" },
      { kind: "reveal_complete", prizeId: null },
    ]);

    // Reset clears coverage and allows a fresh draw cycle
    controller.reset();
    expect(controller.getState().kind).toBe("idle");
    expect(controller.requestDraw()).toBe(true);
    const secondPrize = parsePrizeId("prize-coupon");
    expect(
      controller.dispatch({
        kind: "reveal_draw",
        prizeId: secondPrize,
        outcome: makeWinOutcome("prize-coupon", "满100减20券"),
      }),
    ).toBe(true);

    const secondState = controller.getState();
    expect(secondState.kind).toBe("scratching");
    if (secondState.kind === "scratching") {
      expect(secondState.coverage).toBe(0);
      expect(secondState.prizeTitle).toBe("满100减20券");
    }
  });

  it("stays idle when onEmit synchronously triggers reset() on quota rejection", () => {
    let controller: ScratchCardController | null = null;
    controller = new ScratchCardController({
      onEmit: (event) => {
        if (event.kind === "draw_request") {
          controller?.reset();
        }
      },
    });

    expect(controller.requestDraw()).toBe(true);
    expect(controller.getState().kind).toBe("idle");
  });
});
