import {
  GameEngineManifestSchema,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const flipCardEngineParamsSchema = z
  .object({
    cardCount: z.union([z.literal(6), z.literal(9)]).optional(),
    flipDurationMs: z.number().int().min(400).max(3000).optional(),
  })
  .strict();

export type FlipCardEngineParams = z.infer<typeof flipCardEngineParamsSchema>;
export const engineParamsSchema = flipCardEngineParamsSchema;

export interface FlipCardSkinConfig {
  readonly themePrimary: string;
  readonly accentColor: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly cardFrontBg: string;
  readonly centerButtonText: string;
  readonly bgImage: string;
  readonly cardBackImage: string;
}

export const DEFAULT_FLIP_CARD_SKIN: FlipCardSkinConfig = {
  themePrimary: "#0D9488",
  accentColor: "#F59E0B",
  themeBgTop: "#0F3D3E",
  themeBgBottom: "#091A22",
  cardFrontBg: "#FFFBEB",
  centerButtonText: "随机翻一张",
  bgImage: "",
  cardBackImage: "",
};

export const flipCardManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "flip-card",
    name: "好运翻牌抽奖",
    version: "1.0.0",
    description: "国潮3D翻牌抽奖引擎，支持6格/9格卡面洗牌翻面揭晓，由服务端权威发奖",
    mode: "lottery",
    logicalWidth: 750,
    logicalHeight: 750,
    display: {
      badgeLabel: "3D 翻牌抽奖引擎",
      icon: "🃏",
      accent: "linear-gradient(135deg, #0F766E 0%, #D97706 100%)",
    },
    skinSlots: [
      {
        key: "themePrimary",
        label: "主视觉色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.themePrimary,
        description: "卡背默认底色与翻牌强调主色",
      },
      {
        key: "accentColor",
        label: "点缀金色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.accentColor,
        description: "金边描边、翻牌光晕与装饰色",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.themeBgTop,
        description: "无背景图时的顶部舞台渐变色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.themeBgBottom,
        description: "无背景图时的底部舞台渐变色",
      },
      {
        key: "cardFrontBg",
        label: "卡面底色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.cardFrontBg,
        description: "翻开后的奖品正面卡片背景色",
      },
      {
        key: "centerButtonText",
        label: "抽奖按钮文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.centerButtonText,
        description: "页面底部主翻牌按钮文案",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.bgImage,
        description: "可选 9:16 沉浸式牌桌背景图 URL",
      },
      {
        key: "cardBackImage",
        label: "卡牌背面图",
        type: "image",
        required: false,
        defaultValue: DEFAULT_FLIP_CARD_SKIN.cardBackImage,
        description: "3:4 卡牌背面纹理图 URL",
      },
    ],
  });

function pickNonEmpty(
  skin: Readonly<Record<string, string>>,
  key: string,
  fallback: string,
): string {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export function resolveFlipCardSkin(
  skin: Readonly<Record<string, string>>,
): FlipCardSkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      DEFAULT_FLIP_CARD_SKIN.themePrimary,
    ),
    accentColor: pickNonEmpty(
      skin,
      "accentColor",
      DEFAULT_FLIP_CARD_SKIN.accentColor,
    ),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_FLIP_CARD_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_FLIP_CARD_SKIN.themeBgBottom,
    ),
    cardFrontBg: pickNonEmpty(
      skin,
      "cardFrontBg",
      DEFAULT_FLIP_CARD_SKIN.cardFrontBg,
    ),
    centerButtonText: pickNonEmpty(
      skin,
      "centerButtonText",
      DEFAULT_FLIP_CARD_SKIN.centerButtonText,
    ),
    bgImage: pickNonEmpty(skin, "bgImage", DEFAULT_FLIP_CARD_SKIN.bgImage),
    cardBackImage: pickNonEmpty(
      skin,
      "cardBackImage",
      DEFAULT_FLIP_CARD_SKIN.cardBackImage,
    ),
  };
}
