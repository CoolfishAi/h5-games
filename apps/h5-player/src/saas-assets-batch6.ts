import { assetUrl } from "./asset-url.js";
import type { ActivityVisualMeta } from "./saas-assets.js";

/**
 * Batch 6 (Games 81–100) visual metadata sidecar.
 */
export const BATCH6_VISUAL_BY_ACTIVITY_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  // Wave 13 (81–85 · Lottery)
  "act-fortune-cookie": {
    coverUrl: assetUrl("/assets/saas/cover-fortune-cookie.jpg"),
    category: "商业促销",
    engineTag: "掰签抽奖",
    heatLabel: "13.5w",
    featureNote: "鎏金签文",
    fallbackBg: "#7C2D12",
  },
  "act-capsule-vending": {
    coverUrl: assetUrl("/assets/saas/cover-capsule-vending.jpg"),
    category: "商业促销",
    engineTag: "盲盒贩卖",
    heatLabel: "15.2w",
    featureNote: "六格货道",
    fallbackBg: "#31105E",
  },
  "act-pearl-oyster": {
    coverUrl: assetUrl("/assets/saas/cover-pearl-oyster.jpg"),
    category: "活动抽奖",
    engineTag: "深海开贝",
    heatLabel: "12.9w",
    featureNote: "珠光爆礼",
    fallbackBg: "#0E4D64",
  },
  "act-vinyl-spin": {
    coverUrl: assetUrl("/assets/saas/cover-vinyl-spin.jpg"),
    category: "现场活动",
    engineTag: "黑胶点唱",
    heatLabel: "14.1w",
    featureNote: "落针开奖",
    fallbackBg: "#3B0764",
  },
  "act-snow-globe": {
    coverUrl: assetUrl("/assets/saas/cover-snow-globe.jpg"),
    category: "节日",
    engineTag: "水晶雪球",
    heatLabel: "13.8w",
    featureNote: "金雪旋舞",
    fallbackBg: "#1E3A8A",
  },
  // Wave 14 (86–90 · Canvas 2D Arcade & Physics)
  "act-billiards-shot": {
    coverUrl: assetUrl("/assets/saas/cover-billiards-shot.jpg"),
    category: "现场活动",
    engineTag: "桌球60fps",
    heatLabel: "15.8w",
    featureNote: "一杆清台",
    fallbackBg: "#064E3B",
  },
  "act-skateboard-jump": {
    coverUrl: assetUrl("/assets/saas/cover-skateboard-jump.jpg"),
    category: "裂变引流",
    engineTag: "滑板跑酷",
    heatLabel: "14.6w",
    featureNote: "二段翻板",
    fallbackBg: "#4C1D95",
  },
  "act-pingpong-rally": {
    coverUrl: assetUrl("/assets/saas/cover-pingpong-rally.jpg"),
    category: "现场活动",
    engineTag: "乒乓竞技",
    heatLabel: "13.4w",
    featureNote: "弧圈扣杀",
    fallbackBg: "#1E3A8A",
  },
  "act-melon-merge": {
    coverUrl: assetUrl("/assets/saas/cover-melon-merge.jpg"),
    category: "裂变引流",
    engineTag: "合成西瓜",
    heatLabel: "19.8w",
    featureNote: "物理连爆",
    fallbackBg: "#92400E",
  },
  "act-baseball-homerun": {
    coverUrl: assetUrl("/assets/saas/cover-baseball-homerun.jpg"),
    category: "现场活动",
    engineTag: "全垒打击",
    heatLabel: "14.3w",
    featureNote: "满贯挥棒",
    fallbackBg: "#065F46",
  },
  // Wave 15 (91–95 · F&B & Rhythm)
  "act-burger-stack": {
    coverUrl: assetUrl("/assets/saas/cover-burger-stack.jpg"),
    category: "商业促销",
    engineTag: "汉堡叠叠",
    heatLabel: "16.1w",
    featureNote: "极速出餐",
    fallbackBg: "#7C2D12",
  },
  "act-coffee-latte": {
    coverUrl: assetUrl("/assets/saas/cover-coffee-latte.jpg"),
    category: "商业促销",
    engineTag: "咖啡拉花",
    heatLabel: "14.9w",
    featureNote: "黄金奶泡",
    fallbackBg: "#451A03",
  },
  "act-pizza-slice": {
    coverUrl: assetUrl("/assets/saas/cover-pizza-slice.jpg"),
    category: "商业促销",
    engineTag: "披萨切配",
    heatLabel: "13.7w",
    featureNote: "利落分切",
    fallbackBg: "#7F1D1D",
  },
  "act-rhythm-drum": {
    coverUrl: assetUrl("/assets/saas/cover-rhythm-drum.jpg"),
    category: "节日",
    engineTag: "节拍击鼓",
    heatLabel: "16.7w",
    featureNote: "红咚蓝咔",
    fallbackBg: "#7F1D1D",
  },
  "act-cat-cafe": {
    coverUrl: assetUrl("/assets/saas/cover-cat-cafe.jpg"),
    category: "长期活动",
    engineTag: "萌猫配餐",
    heatLabel: "17.3w",
    featureNote: "呼噜连击",
    fallbackBg: "#831843",
  },
  // Wave 16 (96–100 · Puzzle & Strategy)
  "act-sudoku-mini": {
    coverUrl: assetUrl("/assets/saas/cover-sudoku-mini.jpg"),
    category: "答题活动",
    engineTag: "4×4数独",
    heatLabel: "13.9w",
    featureNote: "逻辑速通",
    fallbackBg: "#1E3A8A",
  },
  "act-nonogram-pic": {
    coverUrl: assetUrl("/assets/saas/cover-nonogram-pic.jpg"),
    category: "长期活动",
    engineTag: "5×5数织",
    heatLabel: "12.8w",
    featureNote: "像素绘图",
    fallbackBg: "#3B0764",
  },
  "act-maze-runner": {
    coverUrl: assetUrl("/assets/saas/cover-maze-runner.jpg"),
    category: "AR活动",
    engineTag: "迷宫逃脱",
    heatLabel: "15.1w",
    featureNote: "宝石寻路",
    fallbackBg: "#083344",
  },
  "act-pipe-connect": {
    coverUrl: assetUrl("/assets/saas/cover-pipe-connect.jpg"),
    category: "长期活动",
    engineTag: "管道接通",
    heatLabel: "14.4w",
    featureNote: "光路连通",
    fallbackBg: "#0C4A6E",
  },
  "act-color-flood": {
    coverUrl: assetUrl("/assets/saas/cover-color-flood.jpg"),
    category: "企微活动",
    engineTag: "染色策略",
    heatLabel: "16.5w",
    featureNote: "百款压轴",
    fallbackBg: "#4C1D95",
  },
};

export const BATCH6_VISUAL_BY_ENGINE_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  "fortune-cookie": BATCH6_VISUAL_BY_ACTIVITY_ID["act-fortune-cookie"]!,
  "capsule-vending": BATCH6_VISUAL_BY_ACTIVITY_ID["act-capsule-vending"]!,
  "pearl-oyster": BATCH6_VISUAL_BY_ACTIVITY_ID["act-pearl-oyster"]!,
  "vinyl-spin": BATCH6_VISUAL_BY_ACTIVITY_ID["act-vinyl-spin"]!,
  "snow-globe": BATCH6_VISUAL_BY_ACTIVITY_ID["act-snow-globe"]!,
  "billiards-shot": BATCH6_VISUAL_BY_ACTIVITY_ID["act-billiards-shot"]!,
  "skateboard-jump": BATCH6_VISUAL_BY_ACTIVITY_ID["act-skateboard-jump"]!,
  "pingpong-rally": BATCH6_VISUAL_BY_ACTIVITY_ID["act-pingpong-rally"]!,
  "melon-merge": BATCH6_VISUAL_BY_ACTIVITY_ID["act-melon-merge"]!,
  "baseball-homerun": BATCH6_VISUAL_BY_ACTIVITY_ID["act-baseball-homerun"]!,
  "burger-stack": BATCH6_VISUAL_BY_ACTIVITY_ID["act-burger-stack"]!,
  "coffee-latte": BATCH6_VISUAL_BY_ACTIVITY_ID["act-coffee-latte"]!,
  "pizza-slice": BATCH6_VISUAL_BY_ACTIVITY_ID["act-pizza-slice"]!,
  "rhythm-drum": BATCH6_VISUAL_BY_ACTIVITY_ID["act-rhythm-drum"]!,
  "cat-cafe": BATCH6_VISUAL_BY_ACTIVITY_ID["act-cat-cafe"]!,
  "sudoku-mini": BATCH6_VISUAL_BY_ACTIVITY_ID["act-sudoku-mini"]!,
  "nonogram-pic": BATCH6_VISUAL_BY_ACTIVITY_ID["act-nonogram-pic"]!,
  "maze-runner": BATCH6_VISUAL_BY_ACTIVITY_ID["act-maze-runner"]!,
  "pipe-connect": BATCH6_VISUAL_BY_ACTIVITY_ID["act-pipe-connect"]!,
  "color-flood": BATCH6_VISUAL_BY_ACTIVITY_ID["act-color-flood"]!,
};
