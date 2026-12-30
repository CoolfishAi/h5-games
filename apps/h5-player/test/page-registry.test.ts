import { describe, expect, it } from "vitest";
import { ActivitySnapshotSchema } from "@h5-games/contract";
import {
  REGISTERED_GAME_PAGES,
  resolvePageEntry,
  type RegisteredGamePage,
} from "../src/pages/page-registry.js";

function makeActivity(input: {
  readonly activityId: string;
  readonly engineId: string;
  readonly engineParams?: Record<string, unknown>;
}) {
  return ActivitySnapshotSchema.parse({
    activityId: input.activityId,
    title: `Activity ${input.activityId}`,
    engineId: input.engineId,
    status: "active",
    startsAt: "2025-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    skin: { themePrimary: "#e11d48" },
    rules: { maxPlaysPerDay: 5, rulesText: ["规则"] },
    share: {
      title: "分享",
      description: "描述",
      imageUrl: "/assets/saas/cover-spring-wheel.jpg",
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
    engineParams: input.engineParams ?? {},
  });
}

const dummyLoader = async () => ({ default: () => null });

const MOCK_ENTRIES: readonly RegisteredGamePage[] = [
  {
    meta: {
      pageId: "wheel",
      activityIds: ["act-spring-wheel"],
      engineIds: ["wheel-lottery"],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "redpacket-rain",
      activityIds: ["act-redpacket-rain"],
      engineIds: ["falling-catch"],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "mooncake-rain",
      activityIds: ["act-midautumn-mooncake"],
      engineIds: [],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "nine-grid",
      activityIds: ["act-nine-grid"],
      engineIds: ["grid-lottery"],
    },
    load: dummyLoader,
  },
  {
    meta: {
      pageId: "blindbox",
      activityIds: ["act-mystery-blindbox"],
      engineIds: [],
      match: (activity) =>
        activity.engineId === "grid-lottery" &&
        activity.engineParams["variant"] === "blind_box",
    },
    load: dummyLoader,
  },
];

describe("resolvePageEntry", () => {
  it("prioritizes exact activityId match over engineId fallback", () => {
    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: "act-midautumn-mooncake",
      engineId: "falling-catch",
    });
    expect(matched?.meta.pageId).toBe("mooncake-rain");
  });

  it("matches custom grid-lottery blind_box templates via predicate on both C-end and Workbench", () => {
    const customBlindbox = makeActivity({
      activityId: "act-custom-summer-box",
      engineId: "grid-lottery",
      engineParams: { variant: "blind_box" },
    });

    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: customBlindbox.activityId,
      activity: customBlindbox,
      engineId: customBlindbox.engineId,
    });
    expect(matched?.meta.pageId).toBe("blindbox");
  });

  it("resolves future custom templates via engineId fallback", () => {
    const customWheel = makeActivity({
      activityId: "act-summer-wheel",
      engineId: "wheel-lottery",
    });

    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: customWheel.activityId,
      activity: customWheel,
    });
    expect(matched?.meta.pageId).toBe("wheel");
  });

  it("returns null for unknown engines so GamePageHost falls back safely", () => {
    const unknown = makeActivity({
      activityId: "act-future-slot",
      engineId: "slot-machine",
    });

    const matched = resolvePageEntry(MOCK_ENTRIES, {
      activityId: unknown.activityId,
      activity: unknown,
    });
    expect(matched).toBeNull();
  });

  it("auto-discovers all 15 real Wave 1 + Wave 2 + Wave 3 game pages via Vite glob", () => {
    expect(REGISTERED_GAME_PAGES).toHaveLength(15);
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-spring-wheel",
      })?.meta.pageId,
    ).toBe("wheel");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-nine-grid",
      })?.meta.pageId,
    ).toBe("nine-grid");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-mystery-blindbox",
      })?.meta.pageId,
    ).toBe("blindbox");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-lucky-scratch",
      })?.meta.pageId,
    ).toBe("scratch");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-redpacket-rain",
      })?.meta.pageId,
    ).toBe("redpacket-rain");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-midautumn-mooncake",
      })?.meta.pageId,
    ).toBe("mooncake-rain");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-knowledge-quiz",
      })?.meta.pageId,
    ).toBe("quiz");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-golden-egg",
      })?.meta.pageId,
    ).toBe("golden-egg");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-flip-card",
      })?.meta.pageId,
    ).toBe("flip-card");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-gashapon",
      })?.meta.pageId,
    ).toBe("gashapon");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-slot-machine",
      })?.meta.pageId,
    ).toBe("slot-machine");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-shake-gift",
      })?.meta.pageId,
    ).toBe("shake-gift");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-fortune-stick",
      })?.meta.pageId,
    ).toBe("fortune-stick");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-dice-bobing",
      })?.meta.pageId,
    ).toBe("dice-bobing");
    expect(
      resolvePageEntry(REGISTERED_GAME_PAGES, {
        activityId: "act-whack-mole",
      })?.meta.pageId,
    ).toBe("whack-mole");
  });
});
