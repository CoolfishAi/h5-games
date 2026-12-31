import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ActivitySummarySchema,
  type ActivitySummary,
} from "@h5-games/contract";
import { ActivityGallery } from "../src/components/ActivityGallery.js";
import { buildCEndShareUrl } from "../src/share-url.js";

function makeActivitySummary(
  index: number,
  engineId: string,
  activityId = `act-gallery-${index}`,
): ActivitySummary {
  return ActivitySummarySchema.parse({
    activityId,
    engineId,
    title: `测试活动 ${index} · 副标题`,
    subtitle: `测试描述 ${index}`,
    status: "active",
    startsAt: "2026-01-01T00:00:00+08:00",
    endsAt: "2028-12-31T23:59:59+08:00",
    coverImageUrl: "/assets/saas/cover-spring-wheel.jpg",
    prizeCount: 4,
  });
}

describe("buildCEndShareUrl", () => {
  it("routes static mockApi deployments to player.html?activity=...", () => {
    expect(
      buildCEndShareUrl("act-spring-wheel", {
        origin: "https://coolfishai.github.io",
        baseUrl: "/h5-games/",
        mockApi: true,
      }),
    ).toBe(
      "https://coolfishai.github.io/h5-games/player.html?activity=act-spring-wheel",
    );

    expect(
      buildCEndShareUrl("act-boba-shake", {
        origin: "https://coolfishai.github.io/",
        baseUrl: "/h5-games",
        mockApi: true,
      }),
    ).toBe(
      "https://coolfishai.github.io/h5-games/player.html?activity=act-boba-shake",
    );
  });

  it("routes live API deployments to root ?activity=... and encodes activityId", () => {
    expect(
      buildCEndShareUrl("act-spring-wheel", {
        origin: "http://127.0.0.1:4173",
        baseUrl: "/",
        mockApi: false,
      }),
    ).toBe("http://127.0.0.1:4173/?activity=act-spring-wheel");

    expect(
      buildCEndShareUrl("act-a&b=1", {
        origin: "https://example.com",
        baseUrl: "promo",
        mockApi: false,
      }),
    ).toBe("https://example.com/promo/?activity=act-a%26b%3D1");
  });

  it("normalizes redundant slashes and dot-relative baseUrl values cleanly", () => {
    expect(
      buildCEndShareUrl("act-spring-wheel", {
        origin: "https://coolfishai.github.io",
        baseUrl: "//",
        mockApi: true,
      }),
    ).toBe("https://coolfishai.github.io/player.html?activity=act-spring-wheel");

    expect(
      buildCEndShareUrl("act-spring-wheel", {
        origin: "https://coolfishai.github.io",
        baseUrl: "/h5-games//",
        mockApi: true,
      }),
    ).toBe(
      "https://coolfishai.github.io/h5-games/player.html?activity=act-spring-wheel",
    );

    expect(
      buildCEndShareUrl("act-spring-wheel", {
        origin: "https://coolfishai.github.io",
        baseUrl: "./",
        mockApi: false,
      }),
    ).toBe("https://coolfishai.github.io/?activity=act-spring-wheel");
  });
});

describe("ActivityGallery slimming and above-the-fold loading", () => {
  it("derives dynamic engine count & filter chips without requiring registry and eager-loads first 12 covers", () => {
    const specs: readonly { readonly engineId: string; readonly activityId?: string }[] = [
      { engineId: "wheel-lottery" },
      { engineId: "prop-tap-lottery", activityId: "act-bottle-drift" },
      { engineId: "prop-tap-lottery", activityId: "act-fortune-cookie" },
      { engineId: "grid-lottery", activityId: "act-mystery-blindbox" },
      { engineId: "grid-lottery", activityId: "act-nine-grid" },
      { engineId: "falling-catch", activityId: "act-midautumn-mooncake" },
      { engineId: "falling-catch", activityId: "act-redpacket-rain" },
      { engineId: "scratch-card" },
      { engineId: "boba-shake" },
      { engineId: "golden-egg" },
      { engineId: "flip-card" },
      { engineId: "gashapon" },
      { engineId: "slot-machine" },
      { engineId: "whack-mole" },
    ];
    const activities = specs.map((spec, idx) =>
      makeActivitySummary(idx + 1, spec.engineId, spec.activityId),
    );

    const html = renderToStaticMarkup(
      <ActivityGallery
        activities={activities}
        loading={false}
        error={null}
        onRetry={() => {}}
        onSelectActivity={() => {}}
      />,
    );

    // 11 unique engineIds across 14 activities
    expect(html).toContain("11 大核心引擎");
    // Dynamic filter bar uses canonical shared engine labels rather than first activity's engineTag
    expect(html).toContain("全部引擎 (16)");
    expect(html).toContain("单道具互动抽奖 (2)");
    expect(html).toContain("接物引擎 (2)");
    expect(html).toContain("九宫格 / 盲盒 (2)");

    const imgTags = [...html.matchAll(/<img\b[^>]*class="saas-card-cover-img"[^>]*>/g)].map(
      (m) => m[0],
    );
    // 14 real activities + 2 showcase extension cards = 16 cover images
    expect(imgTags).toHaveLength(16);

    for (let i = 0; i < imgTags.length; i += 1) {
      const tag = imgTags[i]!;
      if (i < 12) {
        expect(tag).toContain('loading="eager"');
      } else {
        expect(tag).toContain('loading="lazy"');
      }
      if (i < 4) {
        expect(tag.toLowerCase()).toContain('fetchpriority="high"');
      } else {
        expect(tag.toLowerCase()).not.toContain('fetchpriority="high"');
      }
    }
  });

  it("keeps activity switcher single-row scrollable and kit buttons non-wrapping in CSS", () => {
    const stylesCss = readFileSync(
      path.resolve(process.cwd(), "src/styles.css"),
      "utf8",
    );
    const bobaCss = readFileSync(
      path.resolve(process.cwd(), "src/pages/boba-shake/boba-shake.css"),
      "utf8",
    );

    const switcherBlock = /\.app-activity-switcher\s*\{[^}]*\}/.exec(stylesCss)?.[0] ?? "";
    expect(switcherBlock).toContain("flex-wrap: nowrap");
    expect(switcherBlock).toContain("overflow-x: auto");

    const switchChipBlock = /\.app-switch-chip\s*\{[^}]*\}/.exec(stylesCss)?.[0] ?? "";
    expect(switchChipBlock).toContain("flex-shrink: 0");
    expect(switchChipBlock).toContain("white-space: nowrap");

    const kitTriggerBlock = /\.h5s-kit-trigger\s*\{[^}]*\}/.exec(stylesCss)?.[0] ?? "";
    expect(kitTriggerBlock).toContain("white-space: nowrap");

    const bobaKitBlock = /\.gp-bs3-kit-btn\s*\{[^}]*\}/.exec(bobaCss)?.[0] ?? "";
    expect(bobaKitBlock).toContain("white-space: nowrap");
    expect(bobaKitBlock).toContain("flex-shrink: 0");

    const chipRowBlock = /\.saas-chip-row\s*\{[^}]*\}/.exec(stylesCss)?.[0] ?? "";
    expect(chipRowBlock).not.toContain("flex: 1 1 320px");
    const subtoolbarChipRowBlock =
      /\.saas-subtoolbar\s*>\s*\.saas-chip-row\s*\{[^}]*\}/.exec(stylesCss)?.[0] ?? "";
    expect(subtoolbarChipRowBlock).toContain("flex: 1 1 320px");
  });
});
