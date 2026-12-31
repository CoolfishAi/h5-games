import { assetUrl } from "./asset-url.js";
import type { ActivityVisualMeta } from "./saas-assets.js";

/**
 * Batch 8 (Games 121–140) visual metadata sidecar.
 */
export const BATCH8_VISUAL_BY_ACTIVITY_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  // Wave 21 (121–125 · prop-tap-lottery)
  "act-lantern-sky": {
    coverUrl: assetUrl("/assets/saas/cover-lantern-sky.jpg"),
    category: "节日",
    engineTag: "孔明放灯",
    heatLabel: "16.4w",
    featureNote: "祈愿升空",
    fallbackBg: "#1E1B4B",
  },
  "act-music-box": {
    coverUrl: assetUrl("/assets/saas/cover-music-box.jpg"),
    category: "活动抽奖",
    engineTag: "水晶八音",
    heatLabel: "14.8w",
    featureNote: "发条旋乐",
    fallbackBg: "#3B0764",
  },
  "act-bottle-drift": {
    coverUrl: assetUrl("/assets/saas/cover-bottle-drift.jpg"),
    category: "裂变引流",
    engineTag: "星海漂流",
    heatLabel: "15.2w",
    featureNote: "启塞寻宝",
    fallbackBg: "#0C4A6E",
  },
  "act-dragon-drum": {
    coverUrl: assetUrl("/assets/saas/cover-dragon-drum.jpg"),
    category: "节日",
    engineTag: "祥龙擂鼓",
    heatLabel: "17.3w",
    featureNote: "击鼓开奖",
    fallbackBg: "#7F1D1D",
  },
  "act-origami-crane": {
    coverUrl: assetUrl("/assets/saas/cover-origami-crane.jpg"),
    category: "商业促销",
    engineTag: "千纸拆福",
    heatLabel: "15.1w",
    featureNote: "金箔展翼",
    fallbackBg: "#831843",
  },
  // Wave 22 (126–130 · L3a Matter.js + L2 Canvas 2D)
  "act-coin-pusher": {
    coverUrl: assetUrl("/assets/saas/cover-coin-pusher.jpg"),
    category: "红包活动",
    engineTag: "物理推币",
    heatLabel: "19.1w",
    featureNote: "刚体推落",
    fallbackBg: "#1E1B4B",
  },
  "act-slingshot-star": {
    coverUrl: assetUrl("/assets/saas/cover-slingshot-star.jpg"),
    category: "现场活动",
    engineTag: "物理弹弓",
    heatLabel: "17.6w",
    featureNote: "蓄力击塔",
    fallbackBg: "#1E1B4B",
  },
  "act-curling-slide": {
    coverUrl: assetUrl("/assets/saas/cover-curling-slide.jpg"),
    category: "现场活动",
    engineTag: "冰壶60fps",
    heatLabel: "14.9w",
    featureNote: "刷冰控速",
    fallbackBg: "#0C4A6E",
  },
  "act-boxing-punch": {
    coverUrl: assetUrl("/assets/saas/cover-boxing-punch.jpg"),
    category: "商业促销",
    engineTag: "拳击60fps",
    heatLabel: "16.3w",
    featureNote: "节奏暴击",
    fallbackBg: "#7F1D1D",
  },
  "act-drone-delivery": {
    coverUrl: assetUrl("/assets/saas/cover-drone-delivery.jpg"),
    category: "裂变引流",
    engineTag: "空投60fps",
    heatLabel: "15.8w",
    featureNote: "逆风投礼",
    fallbackBg: "#1E293B",
  },
  // Wave 23 (131–135 · Lifestyle, Culinary & Rhythm)
  "act-boba-shake": {
    coverUrl: assetUrl("/assets/saas/cover-boba-shake.jpg"),
    category: "商业促销",
    engineTag: "手打奶茶",
    heatLabel: "18.2w",
    featureNote: "摇杯出单",
    fallbackBg: "#78350F",
  },
  "act-ramen-chef": {
    coverUrl: assetUrl("/assets/saas/cover-ramen-chef.jpg"),
    category: "商业促销",
    engineTag: "深夜拉面",
    heatLabel: "16.7w",
    featureNote: "热汤连击",
    fallbackBg: "#7F1D1D",
  },
  "act-flower-bouquet": {
    coverUrl: assetUrl("/assets/saas/cover-flower-bouquet.jpg"),
    category: "节日",
    engineTag: "春日花艺",
    heatLabel: "15.4w",
    featureNote: "配方花束",
    fallbackBg: "#831843",
  },
  "act-claw-bbq": {
    coverUrl: assetUrl("/assets/saas/cover-claw-bbq.jpg"),
    category: "商业促销",
    engineTag: "夜市烧烤",
    heatLabel: "17.0w",
    featureNote: "炭火控温",
    fallbackBg: "#7C2D12",
  },
  "act-guitar-hero": {
    coverUrl: assetUrl("/assets/saas/cover-guitar-hero.jpg"),
    category: "现场活动",
    engineTag: "电音吉他",
    heatLabel: "17.9w",
    featureNote: "四弦狂飙",
    fallbackBg: "#3B0764",
  },
  // Wave 24 (136–140 · Brain, Board & Spatial Puzzles)
  "act-hex-merge": {
    coverUrl: assetUrl("/assets/saas/cover-hex-merge.jpg"),
    category: "长期活动",
    engineTag: "六边合成",
    heatLabel: "15.6w",
    featureNote: "蜂巢进阶",
    fallbackBg: "#451A03",
  },
  "act-park-escape": {
    coverUrl: assetUrl("/assets/saas/cover-park-escape.jpg"),
    category: "长期活动",
    engineTag: "挪车解谜",
    heatLabel: "16.5w",
    featureNote: "6×6华容道",
    fallbackBg: "#1E293B",
  },
  "act-laser-mirror": {
    coverUrl: assetUrl("/assets/saas/cover-laser-mirror.jpg"),
    category: "AR活动",
    engineTag: "光束折射",
    heatLabel: "14.7w",
    featureNote: "棱镜导光",
    fallbackBg: "#1E1B4B",
  },
  "act-mahjong-pair": {
    coverUrl: assetUrl("/assets/saas/cover-mahjong-pair.jpg"),
    category: "节日",
    engineTag: "国潮麻将",
    heatLabel: "18.4w",
    featureNote: "叠层连消",
    fallbackBg: "#064E3B",
  },
  "act-gomoku-blitz": {
    coverUrl: assetUrl("/assets/saas/cover-gomoku-blitz.jpg"),
    category: "企微活动",
    engineTag: "极速五子棋",
    heatLabel: "18.8w",
    featureNote: "140压轴",
    fallbackBg: "#2E1065",
  },
};

export const BATCH8_VISUAL_BY_ENGINE_ID: Readonly<
  Record<string, ActivityVisualMeta>
> = {
  "coin-pusher": BATCH8_VISUAL_BY_ACTIVITY_ID["act-coin-pusher"]!,
  "slingshot-star": BATCH8_VISUAL_BY_ACTIVITY_ID["act-slingshot-star"]!,
  "curling-slide": BATCH8_VISUAL_BY_ACTIVITY_ID["act-curling-slide"]!,
  "boxing-punch": BATCH8_VISUAL_BY_ACTIVITY_ID["act-boxing-punch"]!,
  "drone-delivery": BATCH8_VISUAL_BY_ACTIVITY_ID["act-drone-delivery"]!,
  "boba-shake": BATCH8_VISUAL_BY_ACTIVITY_ID["act-boba-shake"]!,
  "ramen-chef": BATCH8_VISUAL_BY_ACTIVITY_ID["act-ramen-chef"]!,
  "flower-bouquet": BATCH8_VISUAL_BY_ACTIVITY_ID["act-flower-bouquet"]!,
  "claw-bbq": BATCH8_VISUAL_BY_ACTIVITY_ID["act-claw-bbq"]!,
  "guitar-hero": BATCH8_VISUAL_BY_ACTIVITY_ID["act-guitar-hero"]!,
  "hex-merge": BATCH8_VISUAL_BY_ACTIVITY_ID["act-hex-merge"]!,
  "park-escape": BATCH8_VISUAL_BY_ACTIVITY_ID["act-park-escape"]!,
  "laser-mirror": BATCH8_VISUAL_BY_ACTIVITY_ID["act-laser-mirror"]!,
  "mahjong-pair": BATCH8_VISUAL_BY_ACTIVITY_ID["act-mahjong-pair"]!,
  "gomoku-blitz": BATCH8_VISUAL_BY_ACTIVITY_ID["act-gomoku-blitz"]!,
};
