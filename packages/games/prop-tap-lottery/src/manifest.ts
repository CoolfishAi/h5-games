import {
  parseEngineId,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

function pickSkinToken(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const val = skin[key]?.trim();
  return val && val.length > 0 ? val : fallback;
}

export const propTapAnimPresetSchema = z.enum([
  "shake",
  "fuse",
  "magic",
  "bloom",
  "bash",
  "unlock",
  "pour",
  "crack",
  "oyster",
  "vinyl",
  "globe",
  "prism",
  "ribbon",
  "pot",
  "seal",
  "compass",
  "lantern",
  "musicbox",
  "bottle",
  "drum",
  "crane",
  "amber",
  "perfume",
  "kite",
  "river",
  "jade",
]);

export type PropTapAnimPreset = z.infer<typeof propTapAnimPresetSchema>;

export const propTapLotteryEngineParamsSchema = z
  .object({
    animPreset: propTapAnimPresetSchema.default("shake"),
    revealDurationMs: z.number().int().min(700).max(3200).optional(),
    propAlt: z.string().trim().min(1).max(64).optional(),
    idleHint: z.string().trim().min(1).max(80).optional(),
    animatingHint: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const engineParamsSchema = propTapLotteryEngineParamsSchema;

export type PropTapLotteryEngineParams = z.infer<
  typeof propTapLotteryEngineParamsSchema
>;

export interface PropTapLotterySkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly centerButtonText: string;
  readonly propImage: string;
  readonly bgImage: string;
}

export const DEFAULT_PROP_TAP_LOTTERY_SKIN: PropTapLotterySkinConfig = {
  themePrimary: "#EC4899",
  accentColor: "#FDE047",
  themeBgTop: "#9D174D",
  themeBgBottom: "#3B0726",
  centerButtonText: "立即开奖",
  propImage: "/assets/nano-banana/prop-candy-jar.png",
  bgImage: "/assets/nano-banana/candy-jar-stage-bg.jpg",
};

export function resolvePropTapLotterySkin(
  skin: Readonly<Record<string, string>>,
): PropTapLotterySkinConfig {
  return {
    themePrimary: pickSkinToken(
      skin,
      "themePrimary",
      DEFAULT_PROP_TAP_LOTTERY_SKIN.themePrimary,
    ),
    accentColor: pickSkinToken(
      skin,
      "accentColor",
      DEFAULT_PROP_TAP_LOTTERY_SKIN.accentColor,
    ),
    themeBgTop: pickSkinToken(
      skin,
      "themeBgTop",
      DEFAULT_PROP_TAP_LOTTERY_SKIN.themeBgTop,
    ),
    themeBgBottom: pickSkinToken(
      skin,
      "themeBgBottom",
      DEFAULT_PROP_TAP_LOTTERY_SKIN.themeBgBottom,
    ),
    centerButtonText: pickSkinToken(
      skin,
      "centerButtonText",
      DEFAULT_PROP_TAP_LOTTERY_SKIN.centerButtonText,
    ),
    propImage:
      skin["propImage"] !== undefined
        ? skin["propImage"]!.trim()
        : DEFAULT_PROP_TAP_LOTTERY_SKIN.propImage,
    bgImage:
      skin["bgImage"] !== undefined
        ? skin["bgImage"]!.trim()
        : DEFAULT_PROP_TAP_LOTTERY_SKIN.bgImage,
  };
}

export const propTapLotteryManifest: GameEngineManifest = {
  engineId: parseEngineId("prop-tap-lottery"),
  name: "单道具互动抽奖",
  version: "1.0.0",
  mode: "lottery",
  logicalWidth: 390,
  logicalHeight: 520,
  description:
    "参数化单道具抽奖原型引擎，通过 animPreset 与皮肤槽位驱动多款节日与促销开奖活动",
  display: { badgeLabel: "互动开奖" },
  skinSlots: [
    {
      key: "themePrimary",
      label: "主色调",
      type: "color",
      required: true,
      defaultValue: "#EC4899",
    },
    {
      key: "accentColor",
      label: "强调金",
      type: "color",
      required: true,
      defaultValue: "#FDE047",
    },
    {
      key: "themeBgTop",
      label: "顶部背景色",
      type: "color",
      required: true,
      defaultValue: "#9D174D",
    },
    {
      key: "themeBgBottom",
      label: "底部背景色",
      type: "color",
      required: true,
      defaultValue: "#3B0726",
    },
    {
      key: "centerButtonText",
      label: "按钮文案",
      type: "text",
      required: false,
      defaultValue: "立即开奖",
    },
    {
      key: "propImage",
      label: "核心道具图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/prop-candy-jar.png",
    },
    {
      key: "bgImage",
      label: "背景图",
      type: "image",
      required: false,
      defaultValue: "/assets/nano-banana/candy-jar-stage-bg.jpg",
    },
  ],
};
