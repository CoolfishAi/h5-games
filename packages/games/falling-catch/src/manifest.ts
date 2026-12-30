import {
  GameEngineManifestSchema,
  z,
  type GameEngineManifest,
} from "@h5-games/contract";

export const fallingCatchEngineParamsSchema = z
  .object({
    goodPoints: z.number().int().positive().max(500).optional(),
    bonusPoints: z.number().int().positive().max(1000).optional(),
    hazardPenalty: z.number().int().nonnegative().max(500).optional(),
    spawnIntervalMs: z.number().int().min(100).max(5000).optional(),
  })
  .strict();

export type FallingCatchEngineParams = z.infer<
  typeof fallingCatchEngineParamsSchema
>;
export const engineParamsSchema = fallingCatchEngineParamsSchema;

export interface FallingCatchSkinConfig {
  readonly themePrimary: string;
  readonly themeBgTop: string;
  readonly themeBgBottom: string;
  readonly catcherLabel: string;
  readonly goodItemLabel: string;
  readonly bonusItemLabel: string;
  readonly hazardItemLabel: string;
  readonly bgImage?: string;
  readonly catcherImage?: string;
  readonly goodItemImage?: string;
  readonly bonusItemImage?: string;
  readonly hazardItemImage?: string;
}

export const DEFAULT_FALLING_CATCH_SKIN: FallingCatchSkinConfig = {
  themePrimary: "#D62828",
  themeBgTop: "#780000",
  themeBgBottom: "#2B0707",
  catcherLabel: "聚宝盆",
  goodItemLabel: "福",
  bonusItemLabel: "大吉",
  hazardItemLabel: "雷",
};

export const fallingCatchManifest: GameEngineManifest =
  GameEngineManifestSchema.parse({
    engineId: "falling-catch",
    name: "天降好礼接接乐",
    version: "1.0.0",
    description:
      "60fps Canvas 2D 接物街机引擎，支持纯配置一键换皮（红包雨 / 中秋月饼雨等节日主题）",
    mode: "score",
    logicalWidth: 750,
    logicalHeight: 1120,
    display: {
      badgeLabel: "60fps 接物街机引擎",
      icon: "🧧",
      accent: "linear-gradient(135deg, #7C2D12 0%, #EA580C 100%)",
    },
    skinSlots: [
      {
        key: "themePrimary",
        label: "主题强调色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FALLING_CATCH_SKIN.themePrimary,
        description: "接物篮与掉落好礼的主视觉色",
      },
      {
        key: "themeBgTop",
        label: "背景顶部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FALLING_CATCH_SKIN.themeBgTop,
        description: "游戏舞台天空渐变起始色",
      },
      {
        key: "themeBgBottom",
        label: "背景底部色",
        type: "color",
        required: false,
        defaultValue: DEFAULT_FALLING_CATCH_SKIN.themeBgBottom,
        description: "游戏舞台地面渐变结束色",
      },
      {
        key: "catcherLabel",
        label: "接物篮文案",
        type: "text",
        required: false,
        defaultValue: DEFAULT_FALLING_CATCH_SKIN.catcherLabel,
        description: "底部接物容器显示的主题名称",
      },
      {
        key: "goodItemLabel",
        label: "普通好礼字样",
        type: "text",
        required: false,
        defaultValue: DEFAULT_FALLING_CATCH_SKIN.goodItemLabel,
        description: "普通加分掉落物（+10分）中心字样",
      },
      {
        key: "bonusItemLabel",
        label: "高分金礼字样",
        type: "text",
        required: false,
        defaultValue: DEFAULT_FALLING_CATCH_SKIN.bonusItemLabel,
        description: "稀有加分掉落物（+25分）中心字样",
      },
      {
        key: "hazardItemLabel",
        label: "障碍物字样",
        type: "text",
        required: false,
        defaultValue: DEFAULT_FALLING_CATCH_SKIN.hazardItemLabel,
        description: "扣分障碍物（-15分）中心字样",
      },
      {
        key: "bgImage",
        label: "舞台背景图",
        type: "image",
        required: false,
        defaultValue: "",
        description: "可选 9:16 沉浸式活动舞台背景图 URL",
      },
      {
        key: "catcherImage",
        label: "接物篮贴图",
        type: "image",
        required: false,
        defaultValue: "",
        description: "可选透明底接物容器精灵图 URL",
      },
      {
        key: "goodItemImage",
        label: "普通好礼贴图",
        type: "image",
        required: false,
        defaultValue: "",
        description: "可选透明底普通加分掉落物精灵图 URL",
      },
      {
        key: "bonusItemImage",
        label: "高分金礼贴图",
        type: "image",
        required: false,
        defaultValue: "",
        description: "可选透明底高分稀有掉落物精灵图 URL",
      },
      {
        key: "hazardItemImage",
        label: "障碍物贴图",
        type: "image",
        required: false,
        defaultValue: "",
        description: "可选透明底扣分障碍物精灵图 URL",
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

function pickOptionalUrl(
  skin: Readonly<Record<string, string>>,
  key: string,
): string | undefined {
  const value = skin[key]?.trim();
  return value && value.length > 0 ? value : undefined;
}

export function resolveFallingCatchSkin(
  skin: Readonly<Record<string, string>>,
): FallingCatchSkinConfig {
  return {
    themePrimary: pickNonEmpty(
      skin,
      "themePrimary",
      DEFAULT_FALLING_CATCH_SKIN.themePrimary,
    ),
    themeBgTop: pickNonEmpty(
      skin,
      "themeBgTop",
      DEFAULT_FALLING_CATCH_SKIN.themeBgTop,
    ),
    themeBgBottom: pickNonEmpty(
      skin,
      "themeBgBottom",
      DEFAULT_FALLING_CATCH_SKIN.themeBgBottom,
    ),
    catcherLabel: pickNonEmpty(
      skin,
      "catcherLabel",
      DEFAULT_FALLING_CATCH_SKIN.catcherLabel,
    ),
    goodItemLabel: pickNonEmpty(
      skin,
      "goodItemLabel",
      DEFAULT_FALLING_CATCH_SKIN.goodItemLabel,
    ),
    bonusItemLabel: pickNonEmpty(
      skin,
      "bonusItemLabel",
      DEFAULT_FALLING_CATCH_SKIN.bonusItemLabel,
    ),
    hazardItemLabel: pickNonEmpty(
      skin,
      "hazardItemLabel",
      DEFAULT_FALLING_CATCH_SKIN.hazardItemLabel,
    ),
    bgImage: pickOptionalUrl(skin, "bgImage"),
    catcherImage: pickOptionalUrl(skin, "catcherImage"),
    goodItemImage: pickOptionalUrl(skin, "goodItemImage"),
    bonusItemImage: pickOptionalUrl(skin, "bonusItemImage"),
    hazardItemImage: pickOptionalUrl(skin, "hazardItemImage"),
  };
}
