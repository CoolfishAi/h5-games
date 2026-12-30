import { assetUrl } from "./asset-url.js";
import type { ActivityVisualMeta } from "./saas-assets.js";

/**
 * Batch 5 (Games 51–80) visual metadata sidecar.
 * Kept separate so merges with Batch 4 (31–50) stay minimal.
 */
export const BATCH5_VISUAL_BY_ACTIVITY_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  // Wave 7 (51–55)
  "act-firecracker-pop": {
    coverUrl: assetUrl("/assets/saas/cover-firecracker-pop.jpg"),
    category: "节日",
    engineTag: "鞭炮抽奖",
    heatLabel: "11.6w",
    featureNote: "引线连响",
    fallbackBg: "#7F1D1D",
  },
  "act-koi-pond": {
    coverUrl: assetUrl("/assets/saas/cover-koi-pond.jpg"),
    category: "节日",
    engineTag: "锦鲤画布",
    heatLabel: "13.2w",
    featureNote: "投币唤鱼",
    fallbackBg: "#0F4C5C",
  },
  "act-candy-jar": {
    coverUrl: assetUrl("/assets/saas/cover-candy-jar.jpg"),
    category: "商业促销",
    engineTag: "盲罐抽奖",
    heatLabel: "9.8w",
    featureNote: "摇罐掉礼",
    fallbackBg: "#9D174D",
  },
  "act-tarot-oracle": {
    coverUrl: assetUrl("/assets/saas/cover-tarot-oracle.jpg"),
    category: "长期活动",
    engineTag: "塔罗占卜",
    heatLabel: "12.4w",
    featureNote: "鎏金翻牌",
    fallbackBg: "#2E1065",
  },
  "act-magic-hat": {
    coverUrl: assetUrl("/assets/saas/cover-magic-hat.jpg"),
    category: "现场活动",
    engineTag: "魔术礼帽",
    heatLabel: "10.5w",
    featureNote: "挥棒变奖",
    fallbackBg: "#3B0764",
  },
};

export const BATCH5_VISUAL_BY_ENGINE_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  "firecracker-pop": BATCH5_VISUAL_BY_ACTIVITY_ID["act-firecracker-pop"]!,
  "koi-pond": BATCH5_VISUAL_BY_ACTIVITY_ID["act-koi-pond"]!,
  "candy-jar": BATCH5_VISUAL_BY_ACTIVITY_ID["act-candy-jar"]!,
  "tarot-oracle": BATCH5_VISUAL_BY_ACTIVITY_ID["act-tarot-oracle"]!,
  "magic-hat": BATCH5_VISUAL_BY_ACTIVITY_ID["act-magic-hat"]!,
};
