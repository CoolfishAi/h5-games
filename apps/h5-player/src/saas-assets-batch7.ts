import { assetUrl } from "./asset-url.js";
import type { ActivityVisualMeta } from "./saas-assets.js";

/**
 * Batch 7 (Games 101–120) visual metadata sidecar.
 */
export const BATCH7_VISUAL_BY_ACTIVITY_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  // Wave 17 (101–105 · Lottery)
  "act-gift-ribbon": {
    coverUrl: assetUrl("/assets/saas/cover-gift-ribbon.jpg"),
    category: "活动抽奖",
    engineTag: "拆缎带礼",
    heatLabel: "15.6w",
    featureNote: "丝带拆盒",
    fallbackBg: "#7F1D1D",
  },
  "act-zodiac-compass": {
    coverUrl: assetUrl("/assets/saas/cover-zodiac-compass.jpg"),
    category: "长期活动",
    engineTag: "星象罗盘",
    heatLabel: "13.9w",
    featureNote: "星宫定格",
    fallbackBg: "#1E1B4B",
  },
  "act-lucky-pot": {
    coverUrl: assetUrl("/assets/saas/cover-lucky-pot.jpg"),
    category: "红包活动",
    engineTag: "聚宝摇金",
    heatLabel: "17.8w",
    featureNote: "元宝溢盆",
    fallbackBg: "#7F1D1D",
  },
  "act-wax-seal": {
    coverUrl: assetUrl("/assets/saas/cover-wax-seal.jpg"),
    category: "商业促销",
    engineTag: "火漆印章",
    heatLabel: "14.2w",
    featureNote: "皇冠启封",
    fallbackBg: "#451A03",
  },
  "act-crystal-prism": {
    coverUrl: assetUrl("/assets/saas/cover-crystal-prism.jpg"),
    category: "现场活动",
    engineTag: "棱镜折射",
    heatLabel: "13.4w",
    featureNote: "虹光抽奖",
    fallbackBg: "#1E1B4B",
  },
  // Wave 18 (106–110 · Canvas 2D Sports & Arcade)
  "act-ski-slalom": {
    coverUrl: assetUrl("/assets/saas/cover-ski-slalom.jpg"),
    category: "现场活动",
    engineTag: "滑雪60fps",
    heatLabel: "15.3w",
    featureNote: "穿越旗门",
    fallbackBg: "#0C4A6E",
  },
  "act-surf-wave": {
    coverUrl: assetUrl("/assets/saas/cover-surf-wave.jpg"),
    category: "裂变引流",
    engineTag: "冲浪60fps",
    heatLabel: "14.7w",
    featureNote: "踏浪拾贝",
    fallbackBg: "#0E7490",
  },
  "act-badminton-smash": {
    coverUrl: assetUrl("/assets/saas/cover-badminton-smash.jpg"),
    category: "现场活动",
    engineTag: "羽球60fps",
    heatLabel: "15.9w",
    featureNote: "凌空暴扣",
    fallbackBg: "#1E3A8A",
  },
  "act-frog-cross": {
    coverUrl: assetUrl("/assets/saas/cover-frog-cross.jpg"),
    category: "长期活动",
    engineTag: "跳荷叶60fps",
    heatLabel: "16.4w",
    featureNote: "跃莲捕萤",
    fallbackBg: "#065F46",
  },
  "act-cannon-blast": {
    coverUrl: assetUrl("/assets/saas/cover-cannon-blast.jpg"),
    category: "商业促销",
    engineTag: "弹射炮击",
    heatLabel: "14.8w",
    featureNote: "彩虹连爆",
    fallbackBg: "#312E81",
  },
  // Wave 19 (111–115 · Lifestyle & Rhythm)
  "act-icecream-scoop": {
    coverUrl: assetUrl("/assets/saas/cover-icecream-scoop.jpg"),
    category: "商业促销",
    engineTag: "甜筒堆堆",
    heatLabel: "16.2w",
    featureNote: "五球樱桃",
    fallbackBg: "#831843",
  },
  "act-cake-decor": {
    coverUrl: assetUrl("/assets/saas/cover-cake-decor.jpg"),
    category: "商业促销",
    engineTag: "烘焙裱花",
    heatLabel: "14.5w",
    featureNote: "旋转点缀",
    fallbackBg: "#881337",
  },
  "act-popcorn-pop": {
    coverUrl: assetUrl("/assets/saas/cover-popcorn-pop.jpg"),
    category: "商业促销",
    engineTag: "爆米花60fps",
    heatLabel: "15.1w",
    featureNote: "焦糖连爆",
    fallbackBg: "#7C2D12",
  },
  "act-luggage-pack": {
    coverUrl: assetUrl("/assets/saas/cover-luggage-pack.jpg"),
    category: "裂变引流",
    engineTag: "旅行收纳",
    heatLabel: "14.9w",
    featureNote: "4×4装箱",
    fallbackBg: "#0C4A6E",
  },
  "act-dj-scratch": {
    coverUrl: assetUrl("/assets/saas/cover-dj-scratch.jpg"),
    category: "现场活动",
    engineTag: "电音打碟",
    heatLabel: "16.8w",
    featureNote: "三轨混音",
    fallbackBg: "#3B0764",
  },
  // Wave 20 (116–120 · Brain & Board Puzzles)
  "act-lights-out": {
    coverUrl: assetUrl("/assets/saas/cover-lights-out.jpg"),
    category: "长期活动",
    engineTag: "点灯益智",
    heatLabel: "13.6w",
    featureNote: "十字全亮",
    fallbackBg: "#1E1B4B",
  },
  "act-reversi-blitz": {
    coverUrl: assetUrl("/assets/saas/cover-reversi-blitz.jpg"),
    category: "答题活动",
    engineTag: "迷你翻转棋",
    heatLabel: "14.1w",
    featureNote: "4×4翻盘",
    fallbackBg: "#064E3B",
  },
  "act-tangram-fit": {
    coverUrl: assetUrl("/assets/saas/cover-tangram-fit.jpg"),
    category: "节日",
    engineTag: "几何拼影",
    heatLabel: "15.0w",
    featureNote: "国潮七巧",
    fallbackBg: "#4C0519",
  },
  "act-word-link": {
    coverUrl: assetUrl("/assets/saas/cover-word-link.jpg"),
    category: "答题活动",
    engineTag: "诗词飞花",
    heatLabel: "15.7w",
    featureNote: "九宫竹简",
    fallbackBg: "#451A03",
  },
  "act-chess-knight": {
    coverUrl: assetUrl("/assets/saas/cover-chess-knight.jpg"),
    category: "企微活动",
    engineTag: "骑士夺宝",
    heatLabel: "16.9w",
    featureNote: "百廿压轴",
    fallbackBg: "#2E1065",
  },
};

export const BATCH7_VISUAL_BY_ENGINE_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  "ski-slalom": BATCH7_VISUAL_BY_ACTIVITY_ID["act-ski-slalom"]!,
  "surf-wave": BATCH7_VISUAL_BY_ACTIVITY_ID["act-surf-wave"]!,
  "badminton-smash": BATCH7_VISUAL_BY_ACTIVITY_ID["act-badminton-smash"]!,
  "frog-cross": BATCH7_VISUAL_BY_ACTIVITY_ID["act-frog-cross"]!,
  "cannon-blast": BATCH7_VISUAL_BY_ACTIVITY_ID["act-cannon-blast"]!,
  "icecream-scoop": BATCH7_VISUAL_BY_ACTIVITY_ID["act-icecream-scoop"]!,
  "cake-decor": BATCH7_VISUAL_BY_ACTIVITY_ID["act-cake-decor"]!,
  "popcorn-pop": BATCH7_VISUAL_BY_ACTIVITY_ID["act-popcorn-pop"]!,
  "luggage-pack": BATCH7_VISUAL_BY_ACTIVITY_ID["act-luggage-pack"]!,
  "dj-scratch": BATCH7_VISUAL_BY_ACTIVITY_ID["act-dj-scratch"]!,
  "lights-out": BATCH7_VISUAL_BY_ACTIVITY_ID["act-lights-out"]!,
  "reversi-blitz": BATCH7_VISUAL_BY_ACTIVITY_ID["act-reversi-blitz"]!,
  "tangram-fit": BATCH7_VISUAL_BY_ACTIVITY_ID["act-tangram-fit"]!,
  "word-link": BATCH7_VISUAL_BY_ACTIVITY_ID["act-word-link"]!,
  "chess-knight": BATCH7_VISUAL_BY_ACTIVITY_ID["act-chess-knight"]!,
};
