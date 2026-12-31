import type { ActivitySummary } from "@h5-games/contract";
import { assetUrl } from "./asset-url.js";
import {
  BATCH5_VISUAL_BY_ACTIVITY_ID,
  BATCH5_VISUAL_BY_ENGINE_ID,
} from "./saas-assets-batch5.js";
import {
  BATCH6_VISUAL_BY_ACTIVITY_ID,
  BATCH6_VISUAL_BY_ENGINE_ID,
} from "./saas-assets-batch6.js";
import {
  BATCH7_VISUAL_BY_ACTIVITY_ID,
  BATCH7_VISUAL_BY_ENGINE_ID,
} from "./saas-assets-batch7.js";
import {
  BATCH8_VISUAL_BY_ACTIVITY_ID,
  BATCH8_VISUAL_BY_ENGINE_ID,
} from "./saas-assets-batch8.js";
import {
  BATCH9_VISUAL_BY_ACTIVITY_ID,
  BATCH9_VISUAL_BY_ENGINE_ID,
} from "./saas-assets-batch9.js";

export type WorkbenchView =
  | "home"
  | "gallery"
  | "player"
  | "editor"
  | "analytics"
  | "verify"
  | "pricing"
  | "cases";

export interface ActivityVisualMeta {
  readonly coverUrl: string;
  readonly category: string;
  readonly engineTag: string;
  readonly heatLabel: string;
  readonly featureNote: string;
  readonly fallbackBg: string;
}

const VISUAL_BY_ACTIVITY_ID: Readonly<Record<string, ActivityVisualMeta>> = {
  "act-spring-wheel": {
    coverUrl: assetUrl("/assets/saas/cover-spring-wheel.jpg"),
    category: "活动抽奖",
    engineTag: "大转盘引擎",
    heatLabel: "12.8w",
    featureNote: "免费试用",
    fallbackBg: "#9F1239",
  },
  "act-redpacket-rain": {
    coverUrl: assetUrl("/assets/saas/cover-redpacket-rain.jpg"),
    category: "红包活动",
    engineTag: "接物引擎",
    heatLabel: "9.6w",
    featureNote: "满60分抽奖",
    fallbackBg: "#B91C1C",
  },
  "act-midautumn-mooncake": {
    coverUrl: assetUrl("/assets/saas/cover-midautumn-mooncake.jpg"),
    category: "节日",
    engineTag: "接物 · 换皮",
    heatLabel: "8.4w",
    featureNote: "零代码皮肤",
    fallbackBg: "#1E1B4B",
  },
  "act-knowledge-quiz": {
    coverUrl: assetUrl("/assets/saas/cover-knowledge-quiz.jpg"),
    category: "答题活动",
    engineTag: "答题引擎",
    heatLabel: "7.9w",
    featureNote: "连击加分",
    fallbackBg: "#1E3A8A",
  },
  "act-nine-grid": {
    coverUrl: assetUrl("/assets/saas/cover-nine-grid.jpg"),
    category: "活动抽奖",
    engineTag: "九宫格引擎",
    heatLabel: "10.2w",
    featureNote: "跑马灯落点",
    fallbackBg: "#991B1B",
  },
  "act-mystery-blindbox": {
    coverUrl: assetUrl("/assets/saas/cover-mystery-blindbox.jpg"),
    category: "商业促销",
    engineTag: "九宫格 · 盲盒",
    heatLabel: "11.4w",
    featureNote: "翻牌揭晓",
    fallbackBg: "#3B0764",
  },
  "act-lucky-scratch": {
    coverUrl: assetUrl("/assets/saas/cover-lucky-scratch.jpg"),
    category: "裂变引流",
    engineTag: "刮刮乐引擎",
    heatLabel: "9.1w",
    featureNote: "42%自动揭晓",
    fallbackBg: "#7C2D12",
  },
  "act-golden-egg": {
    coverUrl: assetUrl("/assets/saas/cover-golden-egg.jpg"),
    category: "活动抽奖",
    engineTag: "砸金蛋引擎",
    heatLabel: "13.6w",
    featureNote: "金锤破壳",
    fallbackBg: "#7F1D1D",
  },
  "act-flip-card": {
    coverUrl: assetUrl("/assets/saas/cover-flip-card.jpg"),
    category: "商业促销",
    engineTag: "3D 翻牌引擎",
    heatLabel: "10.9w",
    featureNote: "国潮翻牌",
    fallbackBg: "#0F3D3E",
  },
  "act-gashapon": {
    coverUrl: assetUrl("/assets/saas/cover-gashapon.jpg"),
    category: "裂变引流",
    engineTag: "扭蛋机引擎",
    heatLabel: "11.8w",
    featureNote: "旋钮摇蛋",
    fallbackBg: "#BE123C",
  },
  "act-slot-machine": {
    coverUrl: assetUrl("/assets/saas/cover-slot-machine.jpg"),
    category: "活动抽奖",
    engineTag: "老虎机引擎",
    heatLabel: "14.2w",
    featureNote: "三连拉杆",
    fallbackBg: "#3B0764",
  },
  "act-shake-gift": {
    coverUrl: assetUrl("/assets/saas/cover-shake-gift.jpg"),
    category: "现场活动",
    engineTag: "摇一摇引擎",
    heatLabel: "12.5w",
    featureNote: "体感摇礼",
    fallbackBg: "#831843",
  },
  "act-fortune-stick": {
    coverUrl: assetUrl("/assets/saas/cover-fortune-stick.jpg"),
    category: "节日",
    engineTag: "上上签引擎",
    heatLabel: "11.1w",
    featureNote: "国风求签",
    fallbackBg: "#7F1D1D",
  },
  "act-dice-bobing": {
    coverUrl: assetUrl("/assets/saas/cover-dice-bobing.jpg"),
    category: "节日",
    engineTag: "博饼掷骰引擎",
    heatLabel: "10.6w",
    featureNote: "六骰夺魁",
    fallbackBg: "#7F1D1D",
  },
  "act-whack-mole": {
    coverUrl: assetUrl("/assets/saas/cover-whack-mole.jpg"),
    category: "商业促销",
    engineTag: "打地鼠引擎",
    heatLabel: "13.1w",
    featureNote: "20s连击",
    fallbackBg: "#14532D",
  },
  "act-money-count": {
    coverUrl: assetUrl("/assets/saas/cover-money-count.jpg"),
    category: "红包活动",
    engineTag: "手速数钱引擎",
    heatLabel: "15.4w",
    featureNote: "15s狂飙",
    fallbackBg: "#991B1B",
  },
  "act-claw-crane": {
    coverUrl: assetUrl("/assets/saas/cover-claw-crane.jpg"),
    category: "现场活动",
    engineTag: "娃娃机 · 60fps",
    heatLabel: "14.8w",
    featureNote: "精准下爪",
    fallbackBg: "#1E3A8A",
  },
  "act-piano-tiles": {
    coverUrl: assetUrl("/assets/saas/cover-piano-tiles.jpg"),
    category: "商业促销",
    engineTag: "节奏白块引擎",
    heatLabel: "12.9w",
    featureNote: "四轨连击",
    fallbackBg: "#312E81",
  },
  "act-merge-2048": {
    coverUrl: assetUrl("/assets/saas/cover-merge-2048.jpg"),
    category: "长期活动",
    engineTag: "2048 益智引擎",
    heatLabel: "13.7w",
    featureNote: "冲刺256",
    fallbackBg: "#0369A1",
  },
  "act-match-three": {
    coverUrl: assetUrl("/assets/saas/cover-match-three.jpg"),
    category: "裂变引流",
    engineTag: "糖果消消乐",
    heatLabel: "16.2w",
    featureNote: "6×6连消",
    fallbackBg: "#9D174D",
  },
  "act-pinball-drop": {
    coverUrl: assetUrl("/assets/saas/cover-pinball-drop.jpg"),
    category: "现场活动",
    engineTag: "弹珠台 · 60fps",
    heatLabel: "15.8w",
    featureNote: "钉阵落珠",
    fallbackBg: "#3B0764",
  },
  "act-ring-toss": {
    coverUrl: assetUrl("/assets/saas/cover-ring-toss.jpg"),
    category: "节日",
    engineTag: "套圈圈引擎",
    heatLabel: "14.5w",
    featureNote: "庙会抛环",
    fallbackBg: "#7F1D1D",
  },
  "act-fruit-slice": {
    coverUrl: assetUrl("/assets/saas/cover-fruit-slice.jpg"),
    category: "AR活动",
    engineTag: "切水果 · 60fps",
    heatLabel: "17.4w",
    featureNote: "刀光连切",
    fallbackBg: "#78350F",
  },
  "act-basketball-shot": {
    coverUrl: assetUrl("/assets/saas/cover-basketball-shot.jpg"),
    category: "现场活动",
    engineTag: "灌篮 · 60fps",
    heatLabel: "16.1w",
    featureNote: "空心三分",
    fallbackBg: "#581C87",
  },
  "act-archery-target": {
    coverUrl: assetUrl("/assets/saas/cover-archery-target.jpg"),
    category: "商业促销",
    engineTag: "射靶 · 60fps",
    heatLabel: "15.2w",
    featureNote: "一箭十环",
    fallbackBg: "#14532D",
  },
  "act-jump-hop": {
    coverUrl: assetUrl("/assets/saas/cover-jump-hop.jpg"),
    category: "裂变引流",
    engineTag: "跳一跳 · 60fps",
    heatLabel: "18.6w",
    featureNote: "蓄力落心",
    fallbackBg: "#0284C7",
  },
  "act-memory-match": {
    coverUrl: assetUrl("/assets/saas/cover-memory-match.jpg"),
    category: "答题活动",
    engineTag: "翻翻乐引擎",
    heatLabel: "16.5w",
    featureNote: "4×4记忆",
    fallbackBg: "#0F766E",
  },
  "act-sliding-puzzle": {
    coverUrl: assetUrl("/assets/saas/cover-sliding-puzzle.jpg"),
    category: "长期活动",
    engineTag: "九宫拼图引擎",
    heatLabel: "14.9w",
    featureNote: "极速还原",
    fallbackBg: "#78350F",
  },
  "act-link-match": {
    coverUrl: assetUrl("/assets/saas/cover-link-match.jpg"),
    category: "商业促销",
    engineTag: "连连看引擎",
    heatLabel: "17.2w",
    featureNote: "两折快消",
    fallbackBg: "#0D9488",
  },
  "act-spot-odd": {
    coverUrl: assetUrl("/assets/saas/cover-spot-odd.jpg"),
    category: "AR活动",
    engineTag: "找不同引擎",
    heatLabel: "16.8w",
    featureNote: "5×5眼力",
    fallbackBg: "#312E81",
  },
  "act-redpacket-grab": {
    coverUrl: assetUrl("/assets/saas/cover-redpacket-grab.jpg"),
    category: "红包活动",
    engineTag: "拆红包引擎",
    heatLabel: "18.6w",
    featureNote: "撕印爆金币",
    fallbackBg: "#7F1D1D",
  },
  "act-treasure-chest": {
    coverUrl: assetUrl("/assets/saas/cover-treasure-chest.jpg"),
    category: "活动抽奖",
    engineTag: "开宝箱引擎",
    heatLabel: "15.9w",
    featureNote: "金钥启箱",
    fallbackBg: "#0C4A6E",
  },
  "act-dart-wheel": {
    coverUrl: assetUrl("/assets/saas/cover-dart-wheel.jpg"),
    category: "现场活动",
    engineTag: "飞镖气球",
    heatLabel: "14.8w",
    featureNote: "爆球开奖",
    fallbackBg: "#4C1D95",
  },
  "act-gold-miner": {
    coverUrl: assetUrl("/assets/saas/cover-gold-miner.jpg"),
    category: "商业促销",
    engineTag: "矿工 · 60fps",
    heatLabel: "19.2w",
    featureNote: "放钩淘金",
    fallbackBg: "#78350F",
  },
  "act-fishing-joy": {
    coverUrl: assetUrl("/assets/saas/cover-fishing-joy.jpg"),
    category: "AR活动",
    engineTag: "捕鱼 · 60fps",
    heatLabel: "17.7w",
    featureNote: "连网暴击",
    fallbackBg: "#0E7490",
  },
  "act-wish-tree": {
    coverUrl: assetUrl("/assets/saas/cover-wish-tree.jpg"),
    category: "节日",
    engineTag: "许愿树引擎",
    heatLabel: "13.4w",
    featureNote: "签文展开",
    fallbackBg: "#831843",
  },
  "act-lucky-card-pack": {
    coverUrl: assetUrl("/assets/saas/cover-lucky-card-pack.jpg"),
    category: "商业促销",
    engineTag: "撕卡包引擎",
    heatLabel: "16.5w",
    featureNote: "全息闪卡",
    fallbackBg: "#312E81",
  },
  "act-penalty-kick": {
    coverUrl: assetUrl("/assets/saas/cover-penalty-kick.jpg"),
    category: "现场活动",
    engineTag: "点球 · 60fps",
    heatLabel: "15.8w",
    featureNote: "弧线破门",
    fallbackBg: "#064E3B",
  },
  "act-balloon-pop": {
    coverUrl: assetUrl("/assets/saas/cover-balloon-pop.jpg"),
    category: "裂变引流",
    engineTag: "戳气球 · 60fps",
    heatLabel: "14.3w",
    featureNote: "连击爆破",
    fallbackBg: "#581C87",
  },
  "act-knife-hit": {
    coverUrl: assetUrl("/assets/saas/cover-knife-hit.jpg"),
    category: "AR活动",
    engineTag: "见缝插针",
    heatLabel: "16.9w",
    featureNote: "旋盘飞刀",
    fallbackBg: "#4C0519",
  },
  "act-lantern-riddle": {
    coverUrl: assetUrl("/assets/saas/cover-lantern-riddle.jpg"),
    category: "投票竞猜",
    engineTag: "猜灯谜引擎",
    heatLabel: "12.6w",
    featureNote: "点灯开奖",
    fallbackBg: "#7F1D1D",
  },
  "act-brick-breaker": {
    coverUrl: assetUrl("/assets/saas/cover-brick-breaker.jpg"),
    category: "长期活动",
    engineTag: "打砖块 · 60fps",
    heatLabel: "13.8w",
    featureNote: "光球弹射",
    fallbackBg: "#1E1B4B",
  },
  "act-lane-racer": {
    coverUrl: assetUrl("/assets/saas/cover-lane-racer.jpg"),
    category: "现场活动",
    engineTag: "飙车 · 60fps",
    heatLabel: "17.1w",
    featureNote: "三道疾驰",
    fallbackBg: "#0F172A",
  },
  "act-tower-stack": {
    coverUrl: assetUrl("/assets/saas/cover-tower-stack.jpg"),
    category: "商业促销",
    engineTag: "叠叠乐 · 60fps",
    heatLabel: "14.5w",
    featureNote: "完美对齐",
    fallbackBg: "#1E3A8A",
  },
  "act-space-shooter": {
    coverUrl: assetUrl("/assets/saas/cover-space-shooter.jpg"),
    category: "AR活动",
    engineTag: "打飞机 · 60fps",
    heatLabel: "18.3w",
    featureNote: "激光连发",
    fallbackBg: "#030712",
  },
  "act-idiom-chain": {
    coverUrl: assetUrl("/assets/saas/cover-idiom-chain.jpg"),
    category: "答题活动",
    engineTag: "成语填字",
    heatLabel: "13.2w",
    featureNote: "国潮益智",
    fallbackBg: "#134E4A",
  },
  "act-number-sprint": {
    coverUrl: assetUrl("/assets/saas/cover-number-sprint.jpg"),
    category: "裂变引流",
    engineTag: "舒尔特排数",
    heatLabel: "14.1w",
    featureNote: "极速专注",
    fallbackBg: "#0F172A",
  },
  "act-color-stroop": {
    coverUrl: assetUrl("/assets/saas/cover-color-stroop.jpg"),
    category: "企微活动",
    engineTag: "颜色作战",
    heatLabel: "12.9w",
    featureNote: "色弱友好",
    fallbackBg: "#4C1D95",
  },
  "act-math-blitz": {
    coverUrl: assetUrl("/assets/saas/cover-math-blitz.jpg"),
    category: "答题活动",
    engineTag: "极速口算",
    heatLabel: "13.7w",
    featureNote: "闪电心算",
    fallbackBg: "#064E3B",
  },
  "act-lucky-guess": {
    coverUrl: assetUrl("/assets/saas/cover-lucky-guess.jpg"),
    category: "投票竞猜",
    engineTag: "猜大小引擎",
    heatLabel: "15.4w",
    featureNote: "丝绒翻牌",
    fallbackBg: "#78350F",
  },
};

const VISUAL_BY_ENGINE_ID: Readonly<Record<string, ActivityVisualMeta>> = {
  "wheel-lottery": VISUAL_BY_ACTIVITY_ID["act-spring-wheel"]!,
  "falling-catch": VISUAL_BY_ACTIVITY_ID["act-redpacket-rain"]!,
  "quiz-standard": VISUAL_BY_ACTIVITY_ID["act-knowledge-quiz"]!,
  "grid-lottery": VISUAL_BY_ACTIVITY_ID["act-nine-grid"]!,
  "scratch-card": VISUAL_BY_ACTIVITY_ID["act-lucky-scratch"]!,
  "golden-egg": VISUAL_BY_ACTIVITY_ID["act-golden-egg"]!,
  "flip-card": VISUAL_BY_ACTIVITY_ID["act-flip-card"]!,
  gashapon: VISUAL_BY_ACTIVITY_ID["act-gashapon"]!,
  "slot-machine": VISUAL_BY_ACTIVITY_ID["act-slot-machine"]!,
  "shake-gift": VISUAL_BY_ACTIVITY_ID["act-shake-gift"]!,
  "fortune-stick": VISUAL_BY_ACTIVITY_ID["act-fortune-stick"]!,
  "dice-bobing": VISUAL_BY_ACTIVITY_ID["act-dice-bobing"]!,
  "whack-mole": VISUAL_BY_ACTIVITY_ID["act-whack-mole"]!,
  "money-count": VISUAL_BY_ACTIVITY_ID["act-money-count"]!,
  "claw-crane": VISUAL_BY_ACTIVITY_ID["act-claw-crane"]!,
  "piano-tiles": VISUAL_BY_ACTIVITY_ID["act-piano-tiles"]!,
  "merge-2048": VISUAL_BY_ACTIVITY_ID["act-merge-2048"]!,
  "match-three": VISUAL_BY_ACTIVITY_ID["act-match-three"]!,
  "pinball-drop": VISUAL_BY_ACTIVITY_ID["act-pinball-drop"]!,
  "ring-toss": VISUAL_BY_ACTIVITY_ID["act-ring-toss"]!,
  "fruit-slice": VISUAL_BY_ACTIVITY_ID["act-fruit-slice"]!,
  "basketball-shot": VISUAL_BY_ACTIVITY_ID["act-basketball-shot"]!,
  "archery-target": VISUAL_BY_ACTIVITY_ID["act-archery-target"]!,
  "jump-hop": VISUAL_BY_ACTIVITY_ID["act-jump-hop"]!,
  "memory-match": VISUAL_BY_ACTIVITY_ID["act-memory-match"]!,
  "sliding-puzzle": VISUAL_BY_ACTIVITY_ID["act-sliding-puzzle"]!,
  "link-match": VISUAL_BY_ACTIVITY_ID["act-link-match"]!,
  "spot-odd": VISUAL_BY_ACTIVITY_ID["act-spot-odd"]!,
  "redpacket-grab": VISUAL_BY_ACTIVITY_ID["act-redpacket-grab"]!,
  "treasure-chest": VISUAL_BY_ACTIVITY_ID["act-treasure-chest"]!,
  "dart-wheel": VISUAL_BY_ACTIVITY_ID["act-dart-wheel"]!,
  "gold-miner": VISUAL_BY_ACTIVITY_ID["act-gold-miner"]!,
  "fishing-joy": VISUAL_BY_ACTIVITY_ID["act-fishing-joy"]!,
  "wish-tree": VISUAL_BY_ACTIVITY_ID["act-wish-tree"]!,
  "lucky-card-pack": VISUAL_BY_ACTIVITY_ID["act-lucky-card-pack"]!,
  "penalty-kick": VISUAL_BY_ACTIVITY_ID["act-penalty-kick"]!,
  "balloon-pop": VISUAL_BY_ACTIVITY_ID["act-balloon-pop"]!,
  "knife-hit": VISUAL_BY_ACTIVITY_ID["act-knife-hit"]!,
  "lantern-riddle": VISUAL_BY_ACTIVITY_ID["act-lantern-riddle"]!,
  "brick-breaker": VISUAL_BY_ACTIVITY_ID["act-brick-breaker"]!,
  "lane-racer": VISUAL_BY_ACTIVITY_ID["act-lane-racer"]!,
  "tower-stack": VISUAL_BY_ACTIVITY_ID["act-tower-stack"]!,
  "space-shooter": VISUAL_BY_ACTIVITY_ID["act-space-shooter"]!,
  "idiom-chain": VISUAL_BY_ACTIVITY_ID["act-idiom-chain"]!,
  "number-sprint": VISUAL_BY_ACTIVITY_ID["act-number-sprint"]!,
  "color-stroop": VISUAL_BY_ACTIVITY_ID["act-color-stroop"]!,
  "math-blitz": VISUAL_BY_ACTIVITY_ID["act-math-blitz"]!,
  "lucky-guess": VISUAL_BY_ACTIVITY_ID["act-lucky-guess"]!,
  ...BATCH5_VISUAL_BY_ENGINE_ID,
  ...BATCH6_VISUAL_BY_ENGINE_ID,
  ...BATCH7_VISUAL_BY_ENGINE_ID,
  ...BATCH8_VISUAL_BY_ENGINE_ID,
  ...BATCH9_VISUAL_BY_ENGINE_ID,
};

const DEFAULT_VISUAL_META: ActivityVisualMeta = {
  coverUrl: assetUrl("/assets/saas/cover-flash-coupon.jpg"),
  category: "商业促销",
  engineTag: "互动引擎",
  heatLabel: "6.8w",
  featureNote: "在线体验",
  fallbackBg: "#1E3A8A",
};

export function resolveActivityVisualMeta(
  activity: Pick<ActivitySummary, "activityId" | "engineId">,
): ActivityVisualMeta {
  return (
    VISUAL_BY_ACTIVITY_ID[activity.activityId] ??
    BATCH5_VISUAL_BY_ACTIVITY_ID[activity.activityId] ??
    BATCH6_VISUAL_BY_ACTIVITY_ID[activity.activityId] ??
    BATCH7_VISUAL_BY_ACTIVITY_ID[activity.activityId] ??
    BATCH8_VISUAL_BY_ACTIVITY_ID[activity.activityId] ??
    BATCH9_VISUAL_BY_ACTIVITY_ID[activity.activityId] ??
    VISUAL_BY_ENGINE_ID[activity.engineId] ??
    DEFAULT_VISUAL_META
  );
}

export interface ShowcaseExtensionCard {
  readonly id: string;
  readonly title: string;
  readonly engineTag: string;
  readonly category: string;
  readonly meta: string;
  readonly heatLabel: string;
  readonly coverUrl: string;
  readonly linkedActivityId: string;
}

export const SHOWCASE_EXTENSION_CARDS: readonly ShowcaseExtensionCard[] = [
  {
    id: "ext-flash-coupon",
    title: "限时神券大派送 · 大促",
    engineTag: "商业促销",
    category: "商业促销",
    meta: "4 项奖品 · 领券核销",
    heatLabel: "6.8w",
    coverUrl: assetUrl("/assets/saas/cover-flash-coupon.jpg"),
    linkedActivityId: "act-lucky-scratch",
  },
  {
    id: "ext-brand-checkin",
    title: "企微每日打卡 · 裂变拉新",
    engineTag: "企微活动",
    category: "企微活动",
    meta: "4 项奖品 · 连续签到",
    heatLabel: "7.3w",
    coverUrl: assetUrl("/assets/saas/cover-brand-checkin.jpg"),
    linkedActivityId: "act-spring-wheel",
  },
];
