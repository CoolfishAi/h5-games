import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  EditorPreviewMessageSchema,
  type ActivityId,
  type GameEngineManifest,
} from "@h5-games/contract";
import { BATCH5_ENGINE_PRESETS } from "./skin-presets-batch5.js";
import { BATCH6_ENGINE_PRESETS } from "./skin-presets-batch6.js";
import { BATCH7_ENGINE_PRESETS } from "./skin-presets-batch7.js";
import { BATCH8_ENGINE_PRESETS } from "./skin-presets-batch8.js";
import { BATCH9_ENGINE_PRESETS } from "./skin-presets-batch9.js";

export interface SkinPreviewDrawerProps {
  readonly open: boolean;
  readonly activityId: ActivityId;
  readonly manifest: GameEngineManifest | undefined;
  readonly currentSkin: Readonly<Record<string, string>>;
  readonly initialSkin?: Readonly<Record<string, string>>;
  readonly onClose: () => void;
}

interface SkinPreset {
  readonly label: string;
  readonly swatch: string;
  readonly skin: Readonly<Record<string, string>>;
}

const WHEEL_PRESETS: readonly SkinPreset[] = [
  {
    label: "新春红金",
    swatch: "#E63946",
    skin: {
      themePrimary: "#E63946",
      accentColor: "#FFD166",
      rimColor: "#9B1C1C",
      pointerColor: "#FF9F1C",
      centerButtonText: "立即抽奖",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#2A0808",
    },
  },
  {
    label: "尊享星夜",
    swatch: "#312E81",
    skin: {
      themePrimary: "#4338CA",
      accentColor: "#FCD34D",
      rimColor: "#1E1B4B",
      pointerColor: "#F59E0B",
      centerButtonText: "星愿抽奖",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
    },
  },
  {
    label: "春日森语",
    swatch: "#059669",
    skin: {
      themePrimary: "#059669",
      accentColor: "#FDE68A",
      rimColor: "#065F46",
      pointerColor: "#F97316",
      centerButtonText: "春日好礼",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
    },
  },
];

const FALLING_CATCH_PRESETS: readonly SkinPreset[] = [
  {
    label: "天降红包雨",
    swatch: "#D62828",
    skin: {
      themePrimary: "#D62828",
      themeBgTop: "#780000",
      themeBgBottom: "#2B0707",
      catcherLabel: "聚宝盆",
      goodItemLabel: "福",
      bonusItemLabel: "大吉",
      hazardItemLabel: "雷",
    },
  },
  {
    label: "中秋月饼雨",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#0F172A",
      catcherLabel: "玉兔篮",
      goodItemLabel: "月饼",
      bonusItemLabel: "金月",
      hazardItemLabel: "乌云",
    },
  },
  {
    label: "夏日冰爽节",
    swatch: "#0284C7",
    skin: {
      themePrimary: "#0284C7",
      themeBgTop: "#0C4A6E",
      themeBgBottom: "#082F49",
      catcherLabel: "冰桶",
      goodItemLabel: "冷饮",
      bonusItemLabel: "免单",
      hazardItemLabel: "晒伤",
    },
  },
];

const QUIZ_PRESETS: readonly SkinPreset[] = [
  {
    label: "科技蓝金",
    swatch: "#2563EB",
    skin: {
      themePrimary: "#2563EB",
      accentColor: "#F59E0B",
      themeBgTop: "#1E3A8A",
      themeBgBottom: "#0F172A",
      cardBg: "#FFFFFF",
      badgeText: "限时知识闯关",
    },
  },
  {
    label: "国风朱砂",
    swatch: "#B91C1C",
    skin: {
      themePrimary: "#B91C1C",
      accentColor: "#FBBF24",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#2A0808",
      cardBg: "#FFFDF9",
      badgeText: "文状元挑战赛",
    },
  },
  {
    label: "翡翠青绿",
    swatch: "#059669",
    skin: {
      themePrimary: "#059669",
      accentColor: "#FCD34D",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
      cardBg: "#FFFFFF",
      badgeText: "春日知识问答",
    },
  },
];

const GRID_PRESETS: readonly SkinPreset[] = [
  {
    label: "喜庆九宫",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FBBF24",
      cellBg: "#FFF7ED",
      activeGlowColor: "#F59E0B",
      centerButtonText: "立即抽奖",
      themeBgTop: "#991B1B",
      themeBgBottom: "#450A0A",
    },
  },
  {
    label: "暗夜盲盒",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#F472B6",
      cellBg: "#2E1065",
      activeGlowColor: "#FACC15",
      centerButtonText: "随机拆盒",
      themeBgTop: "#3B0764",
      themeBgBottom: "#0F172A",
    },
  },
  {
    label: "海洋清凉",
    swatch: "#0284C7",
    skin: {
      themePrimary: "#0284C7",
      accentColor: "#38BDF8",
      cellBg: "#F0F9FF",
      activeGlowColor: "#FDE047",
      centerButtonText: "夏日开抽",
      themeBgTop: "#0C4A6E",
      themeBgBottom: "#082F49",
    },
  },
];

const SCRATCH_PRESETS: readonly SkinPreset[] = [
  {
    label: "流金银箔",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      accentColor: "#FDE047",
      foilColor: "#94A3B8",
      foilText: "滑动刮开涂层赢大奖",
      themeBgTop: "#7C2D12",
      themeBgBottom: "#1C1917",
    },
  },
  {
    label: "新春红卡",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FCD34D",
      foilColor: "#CBD5E1",
      foilText: "刮开好运赢红包",
      themeBgTop: "#881337",
      themeBgBottom: "#2A0808",
    },
  },
  {
    label: "星曜黑金",
    swatch: "#4F46E5",
    skin: {
      themePrimary: "#4F46E5",
      accentColor: "#FACC15",
      foilColor: "#64748B",
      foilText: "轻刮涂层揭晓惊喜",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
    },
  },
];

const GOLDEN_EGG_PRESETS: readonly SkinPreset[] = [
  {
    label: "红毯金蛋",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FACC15",
      centerButtonText: "挥锤砸金蛋",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#240808",
    },
  },
  {
    label: "黑金尊享",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      accentColor: "#FDE047",
      centerButtonText: "尊享砸金蛋",
      themeBgTop: "#292524",
      themeBgBottom: "#0C0A09",
    },
  },
  {
    label: "紫金盛典",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#FBBF24",
      centerButtonText: "开锤抽好礼",
      themeBgTop: "#3B0764",
      themeBgBottom: "#17072B",
    },
  },
];

const FLIP_CARD_PRESETS: readonly SkinPreset[] = [
  {
    label: "翡翠国潮",
    swatch: "#0F766E",
    skin: {
      themePrimary: "#0F766E",
      accentColor: "#FBBF24",
      cardFrontBg: "#FFFDF5",
      centerButtonText: "随机翻一张",
      themeBgTop: "#134E4A",
      themeBgBottom: "#062020",
    },
  },
  {
    label: "朱红锦鲤",
    swatch: "#B91C1C",
    skin: {
      themePrimary: "#B91C1C",
      accentColor: "#FDE047",
      cardFrontBg: "#FFFBEB",
      centerButtonText: "翻开好运牌",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#260808",
    },
  },
  {
    label: "星夜秘牌",
    swatch: "#4338CA",
    skin: {
      themePrimary: "#4338CA",
      accentColor: "#FACC15",
      cardFrontBg: "#F8FAFC",
      centerButtonText: "揭晓星运牌",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
    },
  },
];

const GASHAPON_PRESETS: readonly SkinPreset[] = [
  {
    label: "草莓糖果",
    swatch: "#F43F5E",
    skin: {
      themePrimary: "#F43F5E",
      accentColor: "#FBBF24",
      centerButtonText: "扭动开关抽好礼",
      themeBgTop: "#FFE4E6",
      themeBgBottom: "#FCE7F3",
    },
  },
  {
    label: "薄荷汽水",
    swatch: "#0EA5E9",
    skin: {
      themePrimary: "#0EA5E9",
      accentColor: "#FDE047",
      centerButtonText: "扭出清爽惊喜",
      themeBgTop: "#E0F2FE",
      themeBgBottom: "#CCFBF1",
    },
  },
  {
    label: "香芋梦幻",
    swatch: "#8B5CF6",
    skin: {
      themePrimary: "#8B5CF6",
      accentColor: "#F472B6",
      centerButtonText: "开启盲盒扭蛋",
      themeBgTop: "#EDE9FE",
      themeBgBottom: "#FCE7F3",
    },
  },
];

const SLOT_MACHINE_PRESETS: readonly SkinPreset[] = [
  {
    label: "霓虹紫金",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#FACC15",
      cabinetAccent: "#E11D48",
      centerButtonText: "拉杆赢大奖",
      themeBgTop: "#2E1065",
      themeBgBottom: "#0F0728",
    },
  },
  {
    label: "红金赌场",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FDE047",
      cabinetAccent: "#F59E0B",
      centerButtonText: "一拉中头奖",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#1F070A",
    },
  },
  {
    label: "赛博电蓝",
    swatch: "#2563EB",
    skin: {
      themePrimary: "#2563EB",
      accentColor: "#38BDF8",
      cabinetAccent: "#EC4899",
      centerButtonText: "极速三连抽",
      themeBgTop: "#172554",
      themeBgBottom: "#090D1F",
    },
  },
];

const SHAKE_GIFT_PRESETS: readonly SkinPreset[] = [
  {
    label: "狂欢玫红",
    swatch: "#E11D48",
    skin: {
      themePrimary: "#E11D48",
      accentColor: "#FDE047",
      centerButtonText: "摇一摇抽好礼",
      themeBgTop: "#9D174D",
      themeBgBottom: "#3B0726",
    },
  },
  {
    label: "琥珀流金",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      accentColor: "#FEF08A",
      centerButtonText: "摇出惊喜礼盒",
      themeBgTop: "#78350F",
      themeBgBottom: "#240E05",
    },
  },
  {
    label: "星夜紫光",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#F472B6",
      centerButtonText: "摇动派对大奖",
      themeBgTop: "#3B0764",
      themeBgBottom: "#140626",
    },
  },
];

const FORTUNE_STICK_PRESETS: readonly SkinPreset[] = [
  {
    label: "国风朱红",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FDE047",
      centerButtonText: "摇一摇求上上签",
      themeBgTop: "#B91C1C",
      themeBgBottom: "#450A0A",
    },
  },
  {
    label: "桃花粉金",
    swatch: "#EC4899",
    skin: {
      themePrimary: "#EC4899",
      accentColor: "#FEF08A",
      centerButtonText: "求一支姻缘签",
      themeBgTop: "#9D174D",
      themeBgBottom: "#4C0519",
    },
  },
  {
    label: "青玉古韵",
    swatch: "#0F766E",
    skin: {
      themePrimary: "#0F766E",
      accentColor: "#FBBF24",
      centerButtonText: "诚心抽吉签",
      themeBgTop: "#134E4A",
      themeBgBottom: "#062020",
    },
  },
];

const DICE_BOBING_PRESETS: readonly SkinPreset[] = [
  {
    label: "状元朱红",
    swatch: "#C81E1E",
    skin: {
      themePrimary: "#C81E1E",
      accentColor: "#FACC15",
      centerButtonText: "掷骰博状元",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#240707",
    },
  },
  {
    label: "中秋月夜",
    swatch: "#4338CA",
    skin: {
      themePrimary: "#4338CA",
      accentColor: "#FDE047",
      centerButtonText: "月下博好礼",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
    },
  },
  {
    label: "暖金宴席",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      accentColor: "#FEF08A",
      centerButtonText: "一掷夺状元",
      themeBgTop: "#78350F",
      themeBgBottom: "#260B04",
    },
  },
];

const WHACK_MOLE_PRESETS: readonly SkinPreset[] = [
  {
    label: "晴空草地",
    swatch: "#16A34A",
    skin: {
      themePrimary: "#16A34A",
      accentColor: "#FACC15",
      themeBgTop: "#38BDF8",
      themeBgBottom: "#15803D",
    },
  },
  {
    label: "落日农场",
    swatch: "#EA580C",
    skin: {
      themePrimary: "#EA580C",
      accentColor: "#FDE047",
      themeBgTop: "#FB923C",
      themeBgBottom: "#7C2D12",
    },
  },
  {
    label: "霓虹夜场",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#38BDF8",
      themeBgTop: "#312E81",
      themeBgBottom: "#0F172A",
    },
  },
];

const MONEY_COUNT_PRESETS: readonly SkinPreset[] = [
  {
    label: "财神红金",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#F59E0B",
      themeBgTop: "#FEF3C7",
      themeBgBottom: "#991B1B",
      billLabel: "壹佰圆",
    },
  },
  {
    label: "翡翠招财",
    swatch: "#059669",
    skin: {
      themePrimary: "#059669",
      accentColor: "#FDE047",
      themeBgTop: "#D1FAE5",
      themeBgBottom: "#064E3B",
      billLabel: "旺财券",
    },
  },
  {
    label: "尊享黑金",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      accentColor: "#FDE047",
      themeBgTop: "#292524",
      themeBgBottom: "#0C0A09",
      billLabel: "金钞礼",
    },
  },
];

const CLAW_CRANE_PRESETS: readonly SkinPreset[] = [
  {
    label: "街机钴蓝",
    swatch: "#2563EB",
    skin: {
      themePrimary: "#2563EB",
      accentColor: "#FACC15",
      themeBgTop: "#60A5FA",
      themeBgBottom: "#1E3A8A",
    },
  },
  {
    label: "蜜桃糖果",
    swatch: "#EC4899",
    skin: {
      themePrimary: "#EC4899",
      accentColor: "#FDE047",
      themeBgTop: "#FBCFE8",
      themeBgBottom: "#9D174D",
    },
  },
  {
    label: "暗夜电玩",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#38BDF8",
      themeBgTop: "#312E81",
      themeBgBottom: "#0F172A",
    },
  },
];

const PIANO_TILES_PRESETS: readonly SkinPreset[] = [
  {
    label: "梦幻紫蓝",
    swatch: "#6366F1",
    skin: {
      themePrimary: "#6366F1",
      accentColor: "#38BDF8",
      themeBgTop: "#C4B5FD",
      themeBgBottom: "#3B82F6",
      tileColor: "#1E1B4B",
      wrongFlashColor: "#EF4444",
    },
  },
  {
    label: "暗夜霓虹",
    swatch: "#06B6D4",
    skin: {
      themePrimary: "#06B6D4",
      accentColor: "#F472B6",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
      tileColor: "#0F172A",
      wrongFlashColor: "#F43F5E",
    },
  },
  {
    label: "落日音浪",
    swatch: "#EA580C",
    skin: {
      themePrimary: "#EA580C",
      accentColor: "#FDE047",
      themeBgTop: "#FDBA74",
      themeBgBottom: "#9A3412",
      tileColor: "#431407",
      wrongFlashColor: "#DC2626",
    },
  },
];

const MERGE_2048_PRESETS: readonly SkinPreset[] = [
  {
    label: "晴空暖阳",
    swatch: "#0284C7",
    skin: {
      themePrimary: "#0284C7",
      accentColor: "#F59E0B",
      themeBgTop: "#BAE6FD",
      themeBgBottom: "#FDE68A",
      boardBg: "#FEF3C7",
      tileAccent: "#F97316",
    },
  },
  {
    label: "薄荷青柠",
    swatch: "#10B981",
    skin: {
      themePrimary: "#10B981",
      accentColor: "#FACC15",
      themeBgTop: "#A7F3D0",
      themeBgBottom: "#065F46",
      boardBg: "#ECFDF5",
      tileAccent: "#059669",
    },
  },
  {
    label: "星际深蓝",
    swatch: "#4F46E5",
    skin: {
      themePrimary: "#4F46E5",
      accentColor: "#FDE047",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#0F172A",
      boardBg: "#E2E8F0",
      tileAccent: "#6366F1",
    },
  },
];

const MATCH_THREE_PRESETS: readonly SkinPreset[] = [
  {
    label: "彩虹萌宠",
    swatch: "#EC4899",
    skin: {
      themePrimary: "#EC4899",
      accentColor: "#FACC15",
      themeBgTop: "#FBCFE8",
      themeBgBottom: "#A7F3D0",
      boardBg: "#FFF5F9",
    },
  },
  {
    label: "夏日冰果",
    swatch: "#0EA5E9",
    skin: {
      themePrimary: "#0EA5E9",
      accentColor: "#FDE047",
      themeBgTop: "#BAE6FD",
      themeBgBottom: "#FDE68A",
      boardBg: "#F0F9FF",
    },
  },
  {
    label: "星愿甜心",
    swatch: "#9333EA",
    skin: {
      themePrimary: "#9333EA",
      accentColor: "#F472B6",
      themeBgTop: "#E9D5FF",
      themeBgBottom: "#FBCFE8",
      boardBg: "#FAF5FF",
    },
  },
];

const PINBALL_DROP_PRESETS: readonly SkinPreset[] = [
  {
    label: "霓虹紫金",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#FACC15",
      themeBgTop: "#3B0764",
      themeBgBottom: "#0F0728",
      pegColor: "#FDE047",
      centerButtonText: "发射幸运弹珠",
    },
  },
  {
    label: "电玩赛博",
    swatch: "#0284C7",
    skin: {
      themePrimary: "#0284C7",
      accentColor: "#38BDF8",
      themeBgTop: "#0C4A6E",
      themeBgBottom: "#020617",
      pegColor: "#7DD3FC",
      centerButtonText: "极速发球",
    },
  },
  {
    label: "红金贺岁",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FDE047",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#2A0808",
      pegColor: "#FACC15",
      centerButtonText: "福珠落袋",
    },
  },
];

const RING_TOSS_PRESETS: readonly SkinPreset[] = [
  {
    label: "朱红灯会",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FACC15",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#2A0A0A",
      boothAccent: "#F59E0B",
      centerButtonText: "抛环套好礼",
    },
  },
  {
    label: "青花国潮",
    swatch: "#1D4ED8",
    skin: {
      themePrimary: "#1D4ED8",
      accentColor: "#FDE047",
      themeBgTop: "#1E3A8A",
      themeBgBottom: "#0F172A",
      boothAccent: "#38BDF8",
      centerButtonText: "抛出幸运环",
    },
  },
  {
    label: "春日市集",
    swatch: "#059669",
    skin: {
      themePrimary: "#059669",
      accentColor: "#FDE68A",
      themeBgTop: "#065F46",
      themeBgBottom: "#022C22",
      boothAccent: "#34D399",
      centerButtonText: "春日套大奖",
    },
  },
];

const FRUIT_SLICE_PRESETS: readonly SkinPreset[] = [
  {
    label: "盛夏果吧",
    swatch: "#16A34A",
    skin: {
      themePrimary: "#16A34A",
      accentColor: "#FACC15",
      themeBgTop: "#92400E",
      themeBgBottom: "#451A03",
      bladeColor: "#38BDF8",
    },
  },
  {
    label: "炽焰切斩",
    swatch: "#EA580C",
    skin: {
      themePrimary: "#EA580C",
      accentColor: "#FEF08A",
      themeBgTop: "#7C2D12",
      themeBgBottom: "#1C0A04",
      bladeColor: "#FB923C",
    },
  },
  {
    label: "冰爽薄荷",
    swatch: "#0891B2",
    skin: {
      themePrimary: "#0891B2",
      accentColor: "#A5F3FC",
      themeBgTop: "#164E63",
      themeBgBottom: "#082F49",
      bladeColor: "#22D3EE",
    },
  },
];

const BASKETBALL_SHOT_PRESETS: readonly SkinPreset[] = [
  {
    label: "落日霓虹",
    swatch: "#EA580C",
    skin: {
      themePrimary: "#EA580C",
      accentColor: "#FACC15",
      themeBgTop: "#581C87",
      themeBgBottom: "#1E1B4B",
      hoopAccent: "#F43F5E",
    },
  },
  {
    label: "紫金王朝",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#FDE047",
      themeBgTop: "#3B0764",
      themeBgBottom: "#0F0728",
      hoopAccent: "#FACC15",
    },
  },
  {
    label: "冰蓝球馆",
    swatch: "#0284C7",
    skin: {
      themePrimary: "#0284C7",
      accentColor: "#38BDF8",
      themeBgTop: "#0C4A6E",
      themeBgBottom: "#082F49",
      hoopAccent: "#FB923C",
    },
  },
];

const ARCHERY_TARGET_PRESETS: readonly SkinPreset[] = [
  {
    label: "森系游侠",
    swatch: "#15803D",
    skin: {
      themePrimary: "#15803D",
      accentColor: "#FACC15",
      themeBgTop: "#38BDF8",
      themeBgBottom: "#14532D",
      targetRingColor: "#DC2626",
    },
  },
  {
    label: "金秋狩猎",
    swatch: "#B45309",
    skin: {
      themePrimary: "#B45309",
      accentColor: "#FDE047",
      themeBgTop: "#D97706",
      themeBgBottom: "#451A03",
      targetRingColor: "#E11D48",
    },
  },
  {
    label: "暗夜星弓",
    swatch: "#4338CA",
    skin: {
      themePrimary: "#4338CA",
      accentColor: "#FDE047",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#090D1F",
      targetRingColor: "#F43F5E",
    },
  },
];

const JUMP_HOP_PRESETS: readonly SkinPreset[] = [
  {
    label: "晴空云岛",
    swatch: "#0284C7",
    skin: {
      themePrimary: "#0284C7",
      accentColor: "#FACC15",
      themeBgTop: "#38BDF8",
      themeBgBottom: "#F9A8D4",
      platformAccent: "#F472B6",
    },
  },
  {
    label: "蜜桃晚霞",
    swatch: "#EC4899",
    skin: {
      themePrimary: "#EC4899",
      accentColor: "#FDE047",
      themeBgTop: "#FB7185",
      themeBgBottom: "#7C3AED",
      platformAccent: "#FBBF24",
    },
  },
  {
    label: "星梦浮城",
    swatch: "#4F46E5",
    skin: {
      themePrimary: "#4F46E5",
      accentColor: "#38BDF8",
      themeBgTop: "#1E1B4B",
      themeBgBottom: "#0F172A",
      platformAccent: "#A78BFA",
    },
  },
];

const MEMORY_MATCH_PRESETS: readonly SkinPreset[] = [
  {
    label: "国潮青金",
    swatch: "#0F766E",
    skin: {
      themePrimary: "#0F766E",
      accentColor: "#FACC15",
      themeBgTop: "#115E59",
      themeBgBottom: "#042F2E",
      cardAccent: "#F59E0B",
    },
  },
  {
    label: "朱砂锦鲤",
    swatch: "#B91C1C",
    skin: {
      themePrimary: "#B91C1C",
      accentColor: "#FDE047",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#260808",
      cardAccent: "#FBBF24",
    },
  },
  {
    label: "紫宸星阁",
    swatch: "#6D28D9",
    skin: {
      themePrimary: "#6D28D9",
      accentColor: "#F472B6",
      themeBgTop: "#3B0764",
      themeBgBottom: "#140626",
      cardAccent: "#E879F9",
    },
  },
];

const SLIDING_PUZZLE_PRESETS: readonly SkinPreset[] = [
  {
    label: "暖木工坊",
    swatch: "#D97706",
    skin: {
      themePrimary: "#D97706",
      accentColor: "#F59E0B",
      themeBgTop: "#78350F",
      themeBgBottom: "#29150A",
      boardBg: "#FFFBEB",
    },
  },
  {
    label: "盛典红金",
    swatch: "#DC2626",
    skin: {
      themePrimary: "#DC2626",
      accentColor: "#FACC15",
      themeBgTop: "#7F1D1D",
      themeBgBottom: "#240707",
      boardBg: "#FEF2F2",
    },
  },
  {
    label: "青瓷雅韵",
    swatch: "#0D9488",
    skin: {
      themePrimary: "#0D9488",
      accentColor: "#38BDF8",
      themeBgTop: "#134E4A",
      themeBgBottom: "#042F2E",
      boardBg: "#F0FDFA",
    },
  },
];

const LINK_MATCH_PRESETS: readonly SkinPreset[] = [
  {
    label: "薄荷糖果",
    swatch: "#0D9488",
    skin: {
      themePrimary: "#0D9488",
      accentColor: "#F472B6",
      themeBgTop: "#0F766E",
      themeBgBottom: "#134E4A",
      boardBg: "#FFF7ED",
      lineColor: "#F43F5E",
    },
  },
  {
    label: "蜜桃派对",
    swatch: "#E11D48",
    skin: {
      themePrimary: "#E11D48",
      accentColor: "#FBBF24",
      themeBgTop: "#9D174D",
      themeBgBottom: "#4C0519",
      boardBg: "#FFF1F2",
      lineColor: "#F59E0B",
    },
  },
  {
    label: "蓝莓气泡",
    swatch: "#2563EB",
    skin: {
      themePrimary: "#2563EB",
      accentColor: "#38BDF8",
      themeBgTop: "#1E3A8A",
      themeBgBottom: "#0F172A",
      boardBg: "#EFF6FF",
      lineColor: "#EC4899",
    },
  },
];

const SPOT_ODD_PRESETS: readonly SkinPreset[] = [
  {
    label: "柑橘波普",
    swatch: "#EA580C",
    skin: {
      themePrimary: "#EA580C",
      accentColor: "#FACC15",
      themeBgTop: "#312E81",
      themeBgBottom: "#1E1B4B",
      boardBg: "#FFFBEB",
      oddHighlightColor: "#F97316",
    },
  },
  {
    label: "电光青柠",
    swatch: "#16A34A",
    skin: {
      themePrimary: "#16A34A",
      accentColor: "#A3E635",
      themeBgTop: "#064E3B",
      themeBgBottom: "#022C22",
      boardBg: "#F7FEE7",
      oddHighlightColor: "#22C55E",
    },
  },
  {
    label: "赛博霓虹",
    swatch: "#7C3AED",
    skin: {
      themePrimary: "#7C3AED",
      accentColor: "#F472B6",
      themeBgTop: "#3B0764",
      themeBgBottom: "#0F0728",
      boardBg: "#FAF5FF",
      oddHighlightColor: "#EC4899",
    },
  },
];

const REDPACKET_GRAB_PRESETS: readonly SkinPreset[] = [
  { label: "鎏金新春", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#2A0A0A", centerButtonText: "拆开好礼", sealColor: "#FACC15" } },
  { label: "翡翠纳福", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FDE68A", themeBgTop: "#064E3B", themeBgBottom: "#022C22", centerButtonText: "开启福包", sealColor: "#FCD34D" } },
  { label: "紫禁宫灯", swatch: "#7C3AED", skin: { themePrimary: "#7C3AED", accentColor: "#FBBF24", themeBgTop: "#4C1D95", themeBgBottom: "#1E1B4B", centerButtonText: "撕印抢礼", sealColor: "#FDE047" } },
];
const TREASURE_CHEST_PRESETS: readonly SkinPreset[] = [
  { label: "深海蓝宝", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FBBF24", themeBgTop: "#0C4A6E", themeBgBottom: "#082F49", centerButtonText: "开启秘境宝箱" } },
  { label: "赤焰金库", swatch: "#B91C1C", skin: { themePrimary: "#B91C1C", accentColor: "#FDE047", themeBgTop: "#7F1D1D", themeBgBottom: "#2A0808", centerButtonText: "寻宝启箱" } },
  { label: "暗影翡翠", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FCD34D", themeBgTop: "#064E3B", themeBgBottom: "#022C22", centerButtonText: "金钥开宝" } },
];
const DART_WHEEL_PRESETS: readonly SkinPreset[] = [
  { label: "游园狂欢", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FDE047", themeBgTop: "#4C1D95", themeBgBottom: "#1E1B4B", centerButtonText: "掷出飞镖", balloonAccent: "#F43F5E" } },
  { label: "霓虹极光", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#F472B6", themeBgTop: "#0F172A", themeBgBottom: "#020617", centerButtonText: "极速投镖", balloonAccent: "#22D3EE" } },
  { label: "暖金庙会", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#7C2D12", themeBgBottom: "#2A0A0A", centerButtonText: "扎爆好礼", balloonAccent: "#FB7185" } },
];
const GOLD_MINER_PRESETS: readonly SkinPreset[] = [
  { label: "蒸汽金矿", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#38BDF8", themeBgTop: "#78350F", themeBgBottom: "#1C1917" } },
  { label: "深渊晶钻", swatch: "#0284C7", skin: { themePrimary: "#0284C7", accentColor: "#FDE047", themeBgTop: "#0C4A6E", themeBgBottom: "#090D1F" } },
  { label: "赤铜秘洞", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FBBF24", themeBgTop: "#451A03", themeBgBottom: "#0F0A07" } },
];
const FISHING_JOY_PRESETS: readonly SkinPreset[] = [
  { label: "珊瑚晴海", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#F97316", themeBgTop: "#0E7490", themeBgBottom: "#083344", netColor: "#38BDF8" } },
  { label: "荧光深渊", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#22D3EE", themeBgTop: "#1E1B4B", themeBgBottom: "#020617", netColor: "#818CF8" } },
  { label: "翡翠礁屿", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FACC15", themeBgTop: "#065F46", themeBgBottom: "#022C22", netColor: "#34D399" } },
];
const WISH_TREE_PRESETS: readonly SkinPreset[] = [
  { label: "粉樱祈福", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#831843", themeBgBottom: "#2D0A1F", centerButtonText: "摇落祈福签", petalColor: "#F9A8D4" } },
  { label: "赤金古树", swatch: "#DC2626", skin: { themePrimary: "#DC2626", accentColor: "#FBBF24", themeBgTop: "#7F1D1D", themeBgBottom: "#2A0808", centerButtonText: "祈愿抽签", petalColor: "#FCA5A5" } },
  { label: "月夜紫藤", swatch: "#8B5CF6", skin: { themePrimary: "#8B5CF6", accentColor: "#FCD34D", themeBgTop: "#4C1D95", themeBgBottom: "#140826", centerButtonText: "摘取星愿", petalColor: "#DDD6FE" } },
];
const LUCKY_CARD_PACK_PRESETS: readonly SkinPreset[] = [
  { label: "星耀全息", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#38BDF8", themeBgTop: "#312E81", themeBgBottom: "#090D1F", centerButtonText: "撕开星耀卡包", foilAccent: "#38BDF8" } },
  { label: "黑金典藏", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#451A03", themeBgBottom: "#0C0A09", centerButtonText: "开包抽SSR", foilAccent: "#FACC15" } },
  { label: "幻彩镭射", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#22D3EE", themeBgTop: "#581C87", themeBgBottom: "#0F172A", centerButtonText: "撕袋爆闪卡", foilAccent: "#F472B6" } },
];
const PENALTY_KICK_PRESETS: readonly SkinPreset[] = [
  { label: "夜间绿茵", swatch: "#16A34A", skin: { themePrimary: "#16A34A", accentColor: "#FACC15", themeBgTop: "#064E3B", themeBgBottom: "#022C22", goalAccent: "#22C55E" } },
  { label: "决战伯纳乌", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#FDE047", themeBgTop: "#1E3A8A", themeBgBottom: "#0F172A", goalAccent: "#38BDF8" } },
  { label: "烈焰世界杯", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FACC15", themeBgTop: "#881337", themeBgBottom: "#1F0610", goalAccent: "#FB7185" } },
];
const BALLOON_POP_PRESETS: readonly SkinPreset[] = [
  { label: "夏夜霓虹", swatch: "#A855F7", skin: { themePrimary: "#A855F7", accentColor: "#22D3EE", themeBgTop: "#581C87", themeBgBottom: "#140826" } },
  { label: "晴空派对", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#FACC15", themeBgTop: "#0369A1", themeBgBottom: "#082F49" } },
  { label: "多巴胺粉", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FDE047", themeBgTop: "#831843", themeBgBottom: "#2D0A1F" } },
];
const KNIFE_HIT_PRESETS: readonly SkinPreset[] = [
  { label: "霓虹绯轮", swatch: "#F43F5E", skin: { themePrimary: "#F43F5E", accentColor: "#FACC15", themeBgTop: "#4C0519", themeBgBottom: "#1A050A", wheelAccent: "#F43F5E" } },
  { label: "赛博青锋", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#38BDF8", themeBgTop: "#0F172A", themeBgBottom: "#020617", wheelAccent: "#22D3EE" } },
  { label: "金木宗师", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE047", themeBgTop: "#78350F", themeBgBottom: "#1C1917", wheelAccent: "#F59E0B" } },
];
const LANTERN_RIDDLE_PRESETS: readonly SkinPreset[] = [
  { label: "朱檐元宵", swatch: "#B91C1C", skin: { themePrimary: "#B91C1C", accentColor: "#FDE047", themeBgTop: "#7F1D1D", themeBgBottom: "#260808", centerButtonText: "点灯揭晓好礼", glowColor: "#FDE047" } },
  { label: "青灯雅韵", swatch: "#0F766E", skin: { themePrimary: "#0F766E", accentColor: "#FCD34D", themeBgTop: "#134E4A", themeBgBottom: "#042F2E", centerButtonText: "猜谜点花灯", glowColor: "#FBBF24" } },
  { label: "紫夜星灯", swatch: "#6D28D9", skin: { themePrimary: "#6D28D9", accentColor: "#FDE68A", themeBgTop: "#4C1D95", themeBgBottom: "#140826", centerButtonText: "揭秘领好礼", glowColor: "#FDE68A" } },
];
const BRICK_BREAKER_PRESETS: readonly SkinPreset[] = [
  { label: "赛博紫青", swatch: "#38BDF8", skin: { themePrimary: "#38BDF8", accentColor: "#A855F7", themeBgTop: "#1E1B4B", themeBgBottom: "#090B1A", paddleColor: "#38BDF8", brickAccent: "#A855F7" } },
  { label: "烈焰街机", swatch: "#F97316", skin: { themePrimary: "#F97316", accentColor: "#FACC15", themeBgTop: "#7C2D12", themeBgBottom: "#1C1917", paddleColor: "#F97316", brickAccent: "#FACC15" } },
  { label: "矩阵翡翠", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#22D3EE", themeBgTop: "#064E3B", themeBgBottom: "#020617", paddleColor: "#10B981", brickAccent: "#22D3EE" } },
];
const LANE_RACER_PRESETS: readonly SkinPreset[] = [
  { label: "午夜高架", swatch: "#06B6D4", skin: { themePrimary: "#06B6D4", accentColor: "#F43F5E", themeBgTop: "#0F172A", themeBgBottom: "#020617" } },
  { label: "落日海岸", swatch: "#F97316", skin: { themePrimary: "#F97316", accentColor: "#FACC15", themeBgTop: "#7C2D12", themeBgBottom: "#1E1B4B" } },
  { label: "雷霆极紫", swatch: "#8B5CF6", skin: { themePrimary: "#8B5CF6", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#090D1F" } },
];
const TOWER_STACK_PRESETS: readonly SkinPreset[] = [
  { label: "糖果云端", swatch: "#F472B6", skin: { themePrimary: "#F472B6", accentColor: "#FDE047", themeBgTop: "#3B82F6", themeBgBottom: "#1E3A8A", craneAccent: "#F472B6", perfectGlow: "#FDE047" } },
  { label: "摩登金塔", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FDE68A", themeBgTop: "#1E293B", themeBgBottom: "#020617", craneAccent: "#F59E0B", perfectGlow: "#FEF08A" } },
  { label: "冰蓝天际", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#34D399", themeBgTop: "#0C4A6E", themeBgBottom: "#082F49", craneAccent: "#38BDF8", perfectGlow: "#6EE7B7" } },
];
const SPACE_SHOOTER_PRESETS: readonly SkinPreset[] = [
  { label: "银河蓝星", swatch: "#3B82F6", skin: { themePrimary: "#3B82F6", accentColor: "#38BDF8", themeBgTop: "#0F172A", themeBgBottom: "#030712", laserColor: "#38BDF8" } },
  { label: "红莲星舰", swatch: "#E11D48", skin: { themePrimary: "#E11D48", accentColor: "#FACC15", themeBgTop: "#4C0519", themeBgBottom: "#090D1F", laserColor: "#FB7185" } },
  { label: "量子紫云", swatch: "#A855F7", skin: { themePrimary: "#A855F7", accentColor: "#22D3EE", themeBgTop: "#3B0764", themeBgBottom: "#020617", laserColor: "#C084FC" } },
];
const IDIOM_CHAIN_PRESETS: readonly SkinPreset[] = [
  { label: "水墨青瓷", swatch: "#0F766E", skin: { themePrimary: "#0F766E", accentColor: "#F59E0B", themeBgTop: "#134E4A", themeBgBottom: "#042F2E", tileBg: "#FEF3C7", inkColor: "#1E293B" } },
  { label: "朱砂金榜", swatch: "#B91C1C", skin: { themePrimary: "#B91C1C", accentColor: "#FACC15", themeBgTop: "#7F1D1D", themeBgBottom: "#2A0808", tileBg: "#FFFBEB", inkColor: "#451A03" } },
  { label: "靛蓝书院", swatch: "#1D4ED8", skin: { themePrimary: "#1D4ED8", accentColor: "#FDE047", themeBgTop: "#1E3A8A", themeBgBottom: "#0F172A", tileBg: "#EFF6FF", inkColor: "#0F172A" } },
];
const NUMBER_SPRINT_PRESETS: readonly SkinPreset[] = [
  { label: "荧光极客", swatch: "#0EA5E9", skin: { themePrimary: "#0EA5E9", accentColor: "#22C55E", themeBgTop: "#0F172A", themeBgBottom: "#020617", boardBg: "#0F172A", activeTileColor: "#38BDF8", doneTileColor: "#22C55E" } },
  { label: "赛博琥珀", swatch: "#F59E0B", skin: { themePrimary: "#F59E0B", accentColor: "#38BDF8", themeBgTop: "#1E1B4B", themeBgBottom: "#090D1F", boardBg: "#1E1B4B", activeTileColor: "#FBBF24", doneTileColor: "#10B981" } },
  { label: "翠绿雷达", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#022C22", boardBg: "#064E3B", activeTileColor: "#34D399", doneTileColor: "#FACC15" } },
];
const COLOR_STROOP_PRESETS: readonly SkinPreset[] = [
  { label: "多巴胺紫", swatch: "#EC4899", skin: { themePrimary: "#EC4899", accentColor: "#FACC15", themeBgTop: "#4C1D95", themeBgBottom: "#1E1B4B", cardBg: "#FFFFFF", promptAccent: "#EC4899" } },
  { label: "清爽晴蓝", swatch: "#2563EB", skin: { themePrimary: "#2563EB", accentColor: "#F59E0B", themeBgTop: "#1E3A8A", themeBgBottom: "#0F172A", cardBg: "#F8FAFC", promptAccent: "#2563EB" } },
  { label: "活力橙红", swatch: "#EA580C", skin: { themePrimary: "#EA580C", accentColor: "#FDE047", themeBgTop: "#7C2D12", themeBgBottom: "#2A0A0A", cardBg: "#FFF7ED", promptAccent: "#EA580C" } },
];
const MATH_BLITZ_PRESETS: readonly SkinPreset[] = [
  { label: "霓虹黑板", swatch: "#10B981", skin: { themePrimary: "#10B981", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#022C22", boardBg: "#064E3B", chalkAccent: "#FDE047" } },
  { label: "深蓝实验室", swatch: "#3B82F6", skin: { themePrimary: "#3B82F6", accentColor: "#38BDF8", themeBgTop: "#1E3A8A", themeBgBottom: "#0F172A", boardBg: "#0F172A", chalkAccent: "#38BDF8" } },
  { label: "暖木课堂", swatch: "#D97706", skin: { themePrimary: "#D97706", accentColor: "#FEF08A", themeBgTop: "#78350F", themeBgBottom: "#1C1917", boardBg: "#292524", chalkAccent: "#FDE68A" } },
];
const LUCKY_GUESS_PRESETS: readonly SkinPreset[] = [
  { label: "丝绒金卡", swatch: "#B45309", skin: { themePrimary: "#B45309", accentColor: "#FACC15", themeBgTop: "#78350F", themeBgBottom: "#1C1917", tableAccent: "#FACC15" } },
  { label: "皇家翡翠", swatch: "#059669", skin: { themePrimary: "#059669", accentColor: "#FDE047", themeBgTop: "#064E3B", themeBgBottom: "#022C22", tableAccent: "#FBBF24" } },
  { label: "午夜牌桌", swatch: "#6366F1", skin: { themePrimary: "#6366F1", accentColor: "#38BDF8", themeBgTop: "#1E1B4B", themeBgBottom: "#090D1F", tableAccent: "#818CF8" } },
];

const PRESETS_BY_ENGINE: Readonly<Record<string, readonly SkinPreset[]>> = {
  "wheel-lottery": WHEEL_PRESETS,
  "falling-catch": FALLING_CATCH_PRESETS,
  "quiz-standard": QUIZ_PRESETS,
  "grid-lottery": GRID_PRESETS,
  "scratch-card": SCRATCH_PRESETS,
  "golden-egg": GOLDEN_EGG_PRESETS,
  "flip-card": FLIP_CARD_PRESETS,
  gashapon: GASHAPON_PRESETS,
  "slot-machine": SLOT_MACHINE_PRESETS,
  "shake-gift": SHAKE_GIFT_PRESETS,
  "fortune-stick": FORTUNE_STICK_PRESETS,
  "dice-bobing": DICE_BOBING_PRESETS,
  "whack-mole": WHACK_MOLE_PRESETS,
  "money-count": MONEY_COUNT_PRESETS,
  "claw-crane": CLAW_CRANE_PRESETS,
  "piano-tiles": PIANO_TILES_PRESETS,
  "merge-2048": MERGE_2048_PRESETS,
  "match-three": MATCH_THREE_PRESETS,
  "pinball-drop": PINBALL_DROP_PRESETS,
  "ring-toss": RING_TOSS_PRESETS,
  "fruit-slice": FRUIT_SLICE_PRESETS,
  "basketball-shot": BASKETBALL_SHOT_PRESETS,
  "archery-target": ARCHERY_TARGET_PRESETS,
  "jump-hop": JUMP_HOP_PRESETS,
  "memory-match": MEMORY_MATCH_PRESETS,
  "sliding-puzzle": SLIDING_PUZZLE_PRESETS,
  "link-match": LINK_MATCH_PRESETS,
  "spot-odd": SPOT_ODD_PRESETS,
  "redpacket-grab": REDPACKET_GRAB_PRESETS,
  "treasure-chest": TREASURE_CHEST_PRESETS,
  "dart-wheel": DART_WHEEL_PRESETS,
  "gold-miner": GOLD_MINER_PRESETS,
  "fishing-joy": FISHING_JOY_PRESETS,
  "wish-tree": WISH_TREE_PRESETS,
  "lucky-card-pack": LUCKY_CARD_PACK_PRESETS,
  "penalty-kick": PENALTY_KICK_PRESETS,
  "balloon-pop": BALLOON_POP_PRESETS,
  "knife-hit": KNIFE_HIT_PRESETS,
  "lantern-riddle": LANTERN_RIDDLE_PRESETS,
  "brick-breaker": BRICK_BREAKER_PRESETS,
  "lane-racer": LANE_RACER_PRESETS,
  "tower-stack": TOWER_STACK_PRESETS,
  "space-shooter": SPACE_SHOOTER_PRESETS,
  "idiom-chain": IDIOM_CHAIN_PRESETS,
  "number-sprint": NUMBER_SPRINT_PRESETS,
  "color-stroop": COLOR_STROOP_PRESETS,
  "math-blitz": MATH_BLITZ_PRESETS,
  "lucky-guess": LUCKY_GUESS_PRESETS,
  ...BATCH5_ENGINE_PRESETS,
  ...BATCH6_ENGINE_PRESETS,
  ...BATCH7_ENGINE_PRESETS,
  ...BATCH8_ENGINE_PRESETS,
  ...BATCH9_ENGINE_PRESETS,
};

export function resolveSkinPresetsForEngine(
  engineId: string | undefined,
  activityId?: string,
): readonly SkinPreset[] {
  if (activityId) {
    const slug = activityId.replace(/^act-/, "");
    const byActivity = PRESETS_BY_ENGINE[slug];
    if (byActivity && byActivity.length > 0) {
      return byActivity;
    }
  }
  if (!engineId) {
    return [];
  }
  return PRESETS_BY_ENGINE[engineId] ?? [];
}

function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function readInitialSlotValue(
  skin: Readonly<Record<string, string>>,
  key: string,
  defaultValue: string,
): string {
  const direct = skin[key]?.trim();
  return direct && direct.length > 0 ? direct : defaultValue;
}

export function buildResetSkinValues(
  manifest: GameEngineManifest,
  initialSkin?: Readonly<Record<string, string>>,
): Record<string, string> {
  const defaults: Record<string, string> = {};
  for (const slot of manifest.skinSlots) {
    const activityDefault = initialSkin?.[slot.key]?.trim();
    defaults[slot.key] =
      activityDefault && activityDefault.length > 0
        ? activityDefault
        : slot.defaultValue;
  }
  return defaults;
}

export function SkinPreviewDrawer(props: SkinPreviewDrawerProps) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [sentCount, setSentCount] = useState(0);

  useEffect(() => {
    const next: Record<string, string> = {};
    if (props.manifest) {
      for (const slot of props.manifest.skinSlots) {
        next[slot.key] = readInitialSlotValue(
          props.currentSkin,
          slot.key,
          slot.defaultValue,
        );
      }
    }
    setDraft(next);
  }, [props.activityId, props.manifest, props.currentSkin]);

  if (!props.open) {
    return null;
  }

  const sendSkinPatch = (patch: Readonly<Record<string, string>>): void => {
    const message = EditorPreviewMessageSchema.parse({
      source: "h5-games-editor",
      type: "skin_patch",
      activityId: props.activityId,
      skin: patch,
    });
    window.postMessage(message, window.location.origin);
    setSentCount((count) => count + 1);
  };

  const handleSlotChange = (key: string, value: string): void => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    sendSkinPatch({ [key]: value });
  };

  const handleApplyPreset = (preset: SkinPreset): void => {
    setDraft((prev) => ({ ...prev, ...preset.skin }));
    sendSkinPatch(preset.skin);
  };

  const handleResetSkin = (): void => {
    if (!props.manifest) {
      return;
    }
    const defaults = buildResetSkinValues(props.manifest, props.initialSkin);
    setDraft(defaults);
    sendSkinPatch(defaults);
  };

  const handleResetGame = (): void => {
    const message = EditorPreviewMessageSchema.parse({
      source: "h5-games-editor",
      type: "reset_game",
    });
    window.postMessage(message, window.location.origin);
    setSentCount((count) => count + 1);
  };

  const presets = resolveSkinPresetsForEngine(
    props.manifest?.engineId,
    props.activityId,
  );

  return (
    <aside
      className="app-skin-drawer"
      aria-label="换皮实时预览"
      data-testid="skin-drawer"
    >
      <div className="app-drawer-body">
        <div className="app-drawer-header">
          <div>
            <h3 className="app-drawer-title">皮肤实时调试</h3>
            <p className="app-drawer-subtitle">
              通过 <code>postMessage(EditorPreviewMessage)</code> 零刷新热更新
            </p>
          </div>
          <button
            type="button"
            className="app-drawer-close"
            aria-label="收起皮肤调试"
            onClick={props.onClose}
          >
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>

        {presets.length > 0 ? (
          <div className="app-drawer-section">
            <div className="app-drawer-label">一键主题换皮预设</div>
            <div className="app-preset-grid">
              {presets.map((preset, idx) => (
                <button
                  type="button"
                  key={preset.label}
                  data-testid={`skin-preset-${idx}`}
                  className="app-preset-btn"
                  onClick={() => handleApplyPreset(preset)}
                >
                  <span
                    className="app-preset-dot"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="app-drawer-section">
          <div className="app-drawer-label">
            引擎皮肤槽位（{props.manifest?.name ?? "加载中"}）
          </div>
          {props.manifest?.skinSlots.map((slot) => {
            const val = draft[slot.key] ?? slot.defaultValue;
            return (
              <div className="app-slot-field" key={slot.key}>
                <div className="app-slot-head">
                  <label className="app-slot-name" htmlFor={`skin-${slot.key}`}>
                    {slot.label}
                  </label>
                  <code className="app-slot-key">{slot.key}</code>
                </div>

                {slot.type === "color" ? (
                  <div className="app-color-row">
                    <input
                      id={`skin-${slot.key}`}
                      type="color"
                      className="app-color-picker"
                      value={isHexColor(val) ? val : slot.defaultValue}
                      onChange={(e) => handleSlotChange(slot.key, e.target.value)}
                    />
                    <input
                      type="text"
                      className="app-text-input"
                      value={val}
                      aria-label={`${slot.label} 色值`}
                      onChange={(e) => handleSlotChange(slot.key, e.target.value)}
                    />
                  </div>
                ) : (
                  <input
                    id={`skin-${slot.key}`}
                    type="text"
                    className="app-text-input"
                    value={val}
                    onChange={(e) => handleSlotChange(slot.key, e.target.value)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="app-drawer-footer">
        <div className="app-postmessage-status">
          <span>已发送热更新消息</span>
          <span>
            <strong data-testid="skin-sent-count">{sentCount}</strong> 条 · 实时同步
          </span>
        </div>
        <div className="app-drawer-actions">
          <button
            type="button"
            className="app-btn app-btn-outline"
            onClick={handleResetSkin}
          >
            恢复默认皮肤
          </button>
          <button
            type="button"
            className="app-btn app-btn-secondary"
            onClick={handleResetGame}
          >
            重置游戏状态
          </button>
        </div>
      </div>
    </aside>
  );
}
