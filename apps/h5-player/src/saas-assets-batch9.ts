import { assetUrl } from "./asset-url.js";
import type { ActivityVisualMeta } from "./saas-assets.js";

/**
 * Batch 9 (Games 141–160) visual metadata sidecar.
 */
export const BATCH9_VISUAL_BY_ACTIVITY_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  // Wave 25 (141–145 · prop-tap-lottery)
  "act-amber-fossil": {
    coverUrl: assetUrl("/assets/saas/cover-amber-fossil.jpg"),
    category: "活动抽奖",
    engineTag: "琥珀寻宝",
    heatLabel: "16.8w",
    featureNote: "晶光破珀",
    fallbackBg: "#78350F",
  },
  "act-perfume-mist": {
    coverUrl: assetUrl("/assets/saas/cover-perfume-mist.jpg"),
    category: "商业促销",
    engineTag: "星夜香氛",
    heatLabel: "18.1w",
    featureNote: "雾化盲瓶",
    fallbackBg: "#3B0764",
  },
  "act-kite-fly": {
    coverUrl: assetUrl("/assets/saas/cover-kite-fly.jpg"),
    category: "节日",
    engineTag: "春日纸鸢",
    heatLabel: "15.9w",
    featureNote: "踏青放飞",
    fallbackBg: "#0284C7",
  },
  "act-river-lantern": {
    coverUrl: assetUrl("/assets/saas/cover-river-lantern.jpg"),
    category: "节日",
    engineTag: "荷塘河灯",
    heatLabel: "17.4w",
    featureNote: "漂灯祈愿",
    fallbackBg: "#0F766E",
  },
  "act-jade-pendant": {
    coverUrl: assetUrl("/assets/saas/cover-jade-pendant.jpg"),
    category: "商业促销",
    engineTag: "御玉启福",
    heatLabel: "16.6w",
    featureNote: "流光开礼",
    fallbackBg: "#064E3B",
  },
  // Wave 26 (146–150 · L3a Matter.js + L2 Canvas 2D)
  "act-marble-maze": {
    coverUrl: assetUrl("/assets/saas/cover-marble-maze.jpg"),
    category: "现场活动",
    engineTag: "物理迷珠",
    heatLabel: "18.9w",
    featureNote: "重力滚珠",
    fallbackBg: "#451A03",
  },
  "act-domino-chain": {
    coverUrl: assetUrl("/assets/saas/cover-domino-chain.jpg"),
    category: "裂变引流",
    engineTag: "物理骨牌",
    heatLabel: "19.3w",
    featureNote: "连锁狂潮",
    fallbackBg: "#1E1B4B",
  },
  "act-tennis-rally": {
    coverUrl: assetUrl("/assets/saas/cover-tennis-rally.jpg"),
    category: "现场活动",
    engineTag: "网球60fps",
    heatLabel: "17.1w",
    featureNote: "霓虹对拉",
    fallbackBg: "#1E1B4B",
  },
  "act-kayak-rapids": {
    coverUrl: assetUrl("/assets/saas/cover-kayak-rapids.jpg"),
    category: "现场活动",
    engineTag: "急流60fps",
    heatLabel: "16.4w",
    featureNote: "三道冲浪",
    fallbackBg: "#0C4A6E",
  },
  "act-trampoline-flip": {
    coverUrl: assetUrl("/assets/saas/cover-trampoline-flip.jpg"),
    category: "裂变引流",
    engineTag: "空翻60fps",
    heatLabel: "17.8w",
    featureNote: "高空连翻",
    fallbackBg: "#3B0764",
  },
  // Wave 27 (151–155 · Lifestyle, Craft & Rhythm)
  "act-dimsum-steam": {
    coverUrl: assetUrl("/assets/saas/cover-dimsum-steam.jpg"),
    category: "商业促销",
    engineTag: "广式早茶",
    heatLabel: "18.5w",
    featureNote: "蒸笼出餐",
    fallbackBg: "#78350F",
  },
  "act-taco-truck": {
    coverUrl: assetUrl("/assets/saas/cover-taco-truck.jpg"),
    category: "商业促销",
    engineTag: "塔可餐车",
    heatLabel: "16.2w",
    featureNote: "极速配餐",
    fallbackBg: "#7C2D12",
  },
  "act-pottery-wheel": {
    coverUrl: assetUrl("/assets/saas/cover-pottery-wheel.jpg"),
    category: "节日",
    engineTag: "青花拉坯",
    heatLabel: "17.5w",
    featureNote: "陶艺塑形",
    fallbackBg: "#1E3A8A",
  },
  "act-cocktail-mix": {
    coverUrl: assetUrl("/assets/saas/cover-cocktail-mix.jpg"),
    category: "商业促销",
    engineTag: "星夜调酒",
    heatLabel: "17.2w",
    featureNote: "分层特调",
    fallbackBg: "#3B0764",
  },
  "act-violin-bow": {
    coverUrl: assetUrl("/assets/saas/cover-violin-bow.jpg"),
    category: "现场活动",
    engineTag: "星空提琴",
    heatLabel: "18.0w",
    featureNote: "四弦音游",
    fallbackBg: "#2E1065",
  },
  // Wave 28 (156–160 · Brain, Board & Spatial Puzzles)
  "act-xiangqi-endgame": {
    coverUrl: assetUrl("/assets/saas/cover-xiangqi-endgame.jpg"),
    category: "长期活动",
    engineTag: "象棋残局",
    heatLabel: "18.7w",
    featureNote: "一步绝杀",
    fallbackBg: "#7F1D1D",
  },
  "act-bridges-hashi": {
    coverUrl: assetUrl("/assets/saas/cover-bridges-hashi.jpg"),
    category: "长期活动",
    engineTag: "孤岛连桥",
    heatLabel: "15.8w",
    featureNote: "逻辑连通",
    fallbackBg: "#0C4A6E",
  },
  "act-sokoban-mini": {
    coverUrl: assetUrl("/assets/saas/cover-sokoban-mini.jpg"),
    category: "长期活动",
    engineTag: "迷你推箱",
    heatLabel: "16.9w",
    featureNote: "智推闯关",
    fallbackBg: "#451A03",
  },
  "act-tile-triple": {
    coverUrl: assetUrl("/assets/saas/cover-tile-triple.jpg"),
    category: "裂变引流",
    engineTag: "国潮三消",
    heatLabel: "19.6w",
    featureNote: "七槽清台",
    fallbackBg: "#064E3B",
  },
  "act-go-capture": {
    coverUrl: assetUrl("/assets/saas/cover-go-capture.jpg"),
    category: "企微活动",
    engineTag: "围棋提子",
    heatLabel: "19.9w",
    featureNote: "160压轴",
    fallbackBg: "#2E1065",
  },
};

export const BATCH9_VISUAL_BY_ENGINE_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  "marble-maze": BATCH9_VISUAL_BY_ACTIVITY_ID["act-marble-maze"]!,
  "domino-chain": BATCH9_VISUAL_BY_ACTIVITY_ID["act-domino-chain"]!,
  "tennis-rally": BATCH9_VISUAL_BY_ACTIVITY_ID["act-tennis-rally"]!,
  "kayak-rapids": BATCH9_VISUAL_BY_ACTIVITY_ID["act-kayak-rapids"]!,
  "trampoline-flip": BATCH9_VISUAL_BY_ACTIVITY_ID["act-trampoline-flip"]!,
  "dimsum-steam": BATCH9_VISUAL_BY_ACTIVITY_ID["act-dimsum-steam"]!,
  "taco-truck": BATCH9_VISUAL_BY_ACTIVITY_ID["act-taco-truck"]!,
  "pottery-wheel": BATCH9_VISUAL_BY_ACTIVITY_ID["act-pottery-wheel"]!,
  "cocktail-mix": BATCH9_VISUAL_BY_ACTIVITY_ID["act-cocktail-mix"]!,
  "violin-bow": BATCH9_VISUAL_BY_ACTIVITY_ID["act-violin-bow"]!,
  "xiangqi-endgame": BATCH9_VISUAL_BY_ACTIVITY_ID["act-xiangqi-endgame"]!,
  "bridges-hashi": BATCH9_VISUAL_BY_ACTIVITY_ID["act-bridges-hashi"]!,
  "sokoban-mini": BATCH9_VISUAL_BY_ACTIVITY_ID["act-sokoban-mini"]!,
  "tile-triple": BATCH9_VISUAL_BY_ACTIVITY_ID["act-tile-triple"]!,
  "go-capture": BATCH9_VISUAL_BY_ACTIVITY_ID["act-go-capture"]!,
};
